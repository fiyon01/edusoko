import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
export const runtime="nodejs";
async function token(){const key=process.env.MPESA_CONSUMER_KEY,secret=process.env.MPESA_CONSUMER_SECRET;if(!key||!secret)throw new Error("Missing Daraja credentials");const host=process.env.MPESA_ENVIRONMENT==="production"?"https://api.safaricom.co.ke":"https://sandbox.safaricom.co.ke";const response=await fetch(host+"/oauth/v1/generate?grant_type=client_credentials",{headers:{Authorization:"Basic "+Buffer.from(key+":"+secret).toString("base64")},cache:"no-store"});const data=await response.json();if(!response.ok||!data.access_token)throw new Error("Daraja authentication failed");return {accessToken:data.access_token,host};}
export async function POST(request:Request){
 try{
  const payload=await request.json();const callback=payload?.Body?.stkCallback;if(!callback?.CheckoutRequestID)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!serviceKey)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  const admin=createAdminClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:payment}=await admin.from("connection_fee_payments").select("id,amount_kes,mpesa_timestamp").eq("checkout_request_id",callback.CheckoutRequestID).maybeSingle();if(!payment)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  if(Number(callback.ResultCode)!==0){await admin.from("connection_fee_payments").update({status:"failed",result_code:String(callback.ResultCode),result_description:String(callback.ResultDesc||"Payment not completed")}).eq("id",payment.id);return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});}
  // Do not unlock from the callback payload alone: independently query the STK request.
  const {accessToken,host}=await token();const shortcode=process.env.MPESA_SHORTCODE,passkey=process.env.MPESA_PASSKEY;if(!shortcode||!passkey)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  const timestamp=payment.mpesa_timestamp;if(!timestamp)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});const password=Buffer.from(shortcode+passkey+timestamp).toString("base64");
  const verify=await fetch(host+"/mpesa/stkpushquery/v1/query",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify({BusinessShortCode:shortcode,Password:password,Timestamp:timestamp,CheckoutRequestID:callback.CheckoutRequestID})});
  const verified=await verify.json();if(!verify.ok||String(verified.ResultCode)!=="0")return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  const metadata=callback.CallbackMetadata?.Item||[];const receipt=metadata.find((item:{Name:string})=>item.Name==="MpesaReceiptNumber")?.Value;const paidAmount=Number(metadata.find((item:{Name:string})=>item.Name==="Amount")?.Value);
  if(!receipt||paidAmount!==50)return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
  await admin.from("connection_fee_payments").update({status:"paid",mpesa_receipt_number:String(receipt),result_code:"0",result_description:"Payment independently verified with Daraja STK query",paid_at:new Date().toISOString()}).eq("id",payment.id).eq("status","initiated");
  return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});
 }catch{return NextResponse.json({ResultCode:0,ResultDesc:"Accepted"});}
}
