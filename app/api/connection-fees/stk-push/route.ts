import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const json=(message:string,status=400)=>NextResponse.json({error:message},{status});
function normalizePhone(value:string){const digits=value.replace(/\D/g,"");if(/^0[17][0-9]{8}$/.test(digits))return "254"+digits.slice(1);if(/^(254)[17][0-9]{8}$/.test(digits))return digits;if(/^[17][0-9]{8}$/.test(digits))return "254"+digits;return null;}
async function darajaToken(){const key=process.env.MPESA_CONSUMER_KEY,secret=process.env.MPESA_CONSUMER_SECRET;if(!key||!secret)throw new Error("M-Pesa is not configured yet.");const host=process.env.MPESA_ENVIRONMENT==="production"?"https://api.safaricom.co.ke":"https://sandbox.safaricom.co.ke";const auth=Buffer.from(key+":"+secret).toString("base64");const response=await fetch(host+"/oauth/v1/generate?grant_type=client_credentials",{headers:{Authorization:"Basic "+auth},cache:"no-store"});const data=await response.json();if(!response.ok||!data.access_token)throw new Error("Could not authenticate with M-Pesa.");return {token:data.access_token,host};}
export async function POST(request:Request){
 try{
  const supabase=await createServerClient();if(!supabase)return json("Account services are unavailable.",503);
  const {data:{user}}=await supabase.auth.getUser();if(!user)return json("Sign in to continue.",401);
  const body=await request.json();const phone=normalizePhone(String(body.phone||""));if(!phone)return json("Enter a valid Kenyan Safaricom number, e.g. 0712345678.");
  const conversationId=String(body.conversationId||"");if(!/^[0-9a-f-]{36}$/i.test(conversationId))return json("Invalid conversation.");
  const {data:conversation}=await supabase.from("conversations").select("id,listing_id,buyer_id,seller_id").eq("id",conversationId).maybeSingle();
  if(!conversation||conversation.buyer_id!==user.id)return json("Only the buyer can pay the connection fee.",403);
  const {data:listing}=await supabase.from("listings").select("listing_type,status").eq("id",conversation.listing_id).maybeSingle();
  if(!listing||!["sale","exchange"].includes(listing.listing_type))return json("This conversation does not require a connection fee.");
  const {data:existing}=await supabase.rpc("connection_fee_status",{p_conversation_id:conversationId});
  if(existing?.[0]?.is_unlocked)return NextResponse.json({unlocked:true});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!serviceKey)return json("Payment service is not configured. Please try again later.",503);
  const admin=createAdminClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:openAttempt}=await admin.from("connection_fee_payments").select("id,checkout_request_id,status").eq("conversation_id",conversationId).eq("buyer_id",user.id).in("status",["pending","initiated"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(openAttempt){return NextResponse.json({success:true,message:"An M-Pesa request is already pending. Complete it on your phone or wait for its status.",checkoutRequestId:openAttempt.checkout_request_id,waiting:true});}
  const {data:pending,error:insertError}=await admin.from("connection_fee_payments").insert({conversation_id:conversationId,listing_id:conversation.listing_id,buyer_id:user.id,seller_id:conversation.seller_id,phone_number:phone,amount_kes:50,status:"pending"}).select("id").single();
  if(insertError||!pending)return json("Could not prepare your connection payment. Please try again.",500);
  const shortcode=process.env.MPESA_SHORTCODE,passkey=process.env.MPESA_PASSKEY,callback=process.env.MPESA_CALLBACK_URL;
  if(!shortcode||!passkey||!callback){await admin.from("connection_fee_payments").update({status:"failed",result_description:"Payment configuration incomplete"}).eq("id",pending.id);return json("M-Pesa payment is not configured yet.",503);}
  const {token,host}=await darajaToken();const timestamp=new Date().toISOString().replace(/[-T:.Z]/g,"").slice(0,14);const password=Buffer.from(shortcode+passkey+timestamp).toString("base64");
  const response=await fetch(host+"/mpesa/stkpush/v1/processrequest",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({BusinessShortCode:shortcode,Password:password,Timestamp:timestamp,TransactionType:process.env.MPESA_TRANSACTION_TYPE||"CustomerPayBillOnline",Amount:50,PartyA:phone,PartyB:shortcode,PhoneNumber:phone,CallBackURL:callback,AccountReference:"EDUSOKO-"+pending.id.slice(0,8),TransactionDesc:"EduSoko connection fee"})});
  const result=await response.json();if(!response.ok||result.ResponseCode!=="0"||!result.CheckoutRequestID){await admin.from("connection_fee_payments").update({status:"failed",result_code:String(result.errorCode||result.ResponseCode||"STK_ERROR"),result_description:String(result.errorMessage||result.ResponseDescription||"STK push failed")}).eq("id",pending.id);return json(result.errorMessage||result.ResponseDescription||"M-Pesa could not start the payment.");}
  await admin.from("connection_fee_payments").update({status:"initiated",merchant_request_id:result.MerchantRequestID,checkout_request_id:result.CheckoutRequestID,mpesa_timestamp:timestamp,initiated_at:new Date().toISOString()}).eq("id",pending.id);
  return NextResponse.json({success:true,message:"Check your phone and enter your M-Pesa PIN to pay KSh 50.",checkoutRequestId:result.CheckoutRequestID});
 }catch(error){return json(error instanceof Error?error.message:"Could not start M-Pesa payment.",500);}
}
