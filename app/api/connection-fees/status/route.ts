import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
export async function GET(request:Request){const supabase=await createClient();if(!supabase)return NextResponse.json({error:"Unavailable"},{status:503});const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});const id=new URL(request.url).searchParams.get("conversationId");if(!id)return NextResponse.json({error:"Conversation required"},{status:400});const {data,error}=await supabase.rpc("connection_fee_status",{p_conversation_id:id});if(error)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({state:data?.[0]||null});}
