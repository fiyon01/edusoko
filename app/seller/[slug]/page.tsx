import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, ShieldCheck, Store } from "lucide-react";
import PublicSellerCatalogue from "@/components/public-seller-catalogue";
import { createClient } from "@/lib/supabase/server";
import MemberBadges, { type MemberBadge } from "@/components/member-badges";

export async function generateMetadata({params}:{params:Promise<{slug:string}>}): Promise<Metadata> {
 const {slug}=await params;const supabase=await createClient();if(!supabase)return {title:"Seller | EduSoko"};
 const {data:seller}=await supabase.from("seller_profiles").select("display_name,store_name,store_enabled,store_description").eq("public_slug",slug).eq("status","approved").maybeSingle();
 const name=seller?.store_enabled&&seller.store_name?seller.store_name:seller?.display_name;
 const description=seller?.store_description||"Explore learning essentials from this EduSoko seller.";
 return {title:name?name+" | EduSoko":"Seller | EduSoko",description,alternates:{canonical:"/seller/"+slug},openGraph:{type:"website",title:name?name+" | EduSoko":"Seller | EduSoko",description,url:"/seller/"+slug},twitter:{card:"summary",title:name?name+" | EduSoko":"Seller | EduSoko",description}};
}
export default async function PublicSellerPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;const supabase=await createClient();if(!supabase)notFound();
 const {data:seller}=await supabase.from("seller_profiles").select("user_id,display_name,seller_type,public_location,bio,store_enabled,store_name,store_description").eq("public_slug",slug).eq("status","approved").maybeSingle();
 if(!seller)notFound();
 const {data:items,count:total}=await supabase.from("listings").select("id,title,description,category,condition,listing_type,price_kes,item_variant,brand,image_urls,created_at",{count:"exact"}).eq("seller_id",seller.user_id).eq("status","active").order("created_at",{ascending:false}).range(0,11);
 const {data:badgeRows}=await supabase.rpc("get_member_activity_badges",{p_user_id:seller.user_id});
 const isStore=Boolean(seller.store_enabled);
 const name=isStore&&seller.store_name?seller.store_name:seller.display_name;
 return <main className="public-seller-page">
  <header className="public-seller-header"><Link href="/" className="public-seller-brand"><span>Edu<strong>Soko</strong></span></Link><Link href="/" className="public-seller-market-link"><ArrowLeft size={15}/> Explore EduSoko</Link></header>
  <div className="public-seller-wrap">
   <section className="public-seller-hero">
    <div className="public-seller-mark">{isStore?<Store size={27}/>:<span>{name.slice(0,1).toUpperCase()}</span>}</div>
    <div className="public-seller-intro"><span className="seller-step-label">{isStore?"EDUSOKO BUSINESS STORE":"EDUSOKO SELLER PAGE"}</span><h1>{name}</h1><p className="public-seller-location"><MapPin size={15}/>{seller.public_location}</p><p>{isStore?seller.store_description||seller.bio||"Browse available products from this business.":seller.bio||"Browse this seller’s available school and learning essentials."}</p><span className="public-seller-confirmed"><ShieldCheck size={14}/> Email confirmed</span></div>
    <div className="public-seller-hero-meta"><b>{(total||0).toLocaleString("en-KE")}</b><span>available items</span></div>
   </section>
   <MemberBadges badges={(badgeRows||[]) as MemberBadge[]} title="Seller achievements"/>
   <PublicSellerCatalogue sellerId={seller.user_id} initialItems={items||[]} initialCount={total||0} isStore={isStore}/>
   <footer className="public-seller-footer">Listings and arrangements are handled directly between buyers and sellers. EduSoko does not hold buyer payments.</footer>
  </div>
 </main>;
}
