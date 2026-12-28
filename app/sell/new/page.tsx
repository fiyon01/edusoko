import { redirect } from "next/navigation";
import Link from "next/link";
import SellerListingForm from "@/components/seller-listing-form";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Add a product | EduSoko" };

export default async function NewListingPage({searchParams}:{searchParams:Promise<{type?:string}>}){
 const params=await searchParams;
 const defaultType=params.type==="giveaway"?"giveaway":params.type==="exchange"?"exchange":"sale";
 const supabase=await createClient();
 if(!supabase) return <main className="account-page"><div className="account-card"><h1>Products are almost ready</h1><p>Connect Supabase to publish products.</p><Link href="/account">Back to account</Link></div></main>;
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login?next=/sell/new");
 if(!user.email_confirmed_at) redirect("/sell/onboarding");
 const {data:seller}=await supabase.from("seller_profiles").select("public_location,status").eq("user_id",user.id).maybeSingle();
 if(!seller||seller.status!=="approved") redirect("/sell/onboarding");
 return <SellerListingForm sellerId={user.id} defaultLocation={seller.public_location} defaultType={defaultType}/>;
}
