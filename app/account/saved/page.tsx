import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, ArrowLeft } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import { createClient } from "@/lib/supabase/server";

type SavedListing = { id:string; title:string; category:string; listing_type:string; price_kes:number|null; item_location:string|null; image_urls:string[]|null; status:string };

export const metadata = { title: "Saved items | EduSoko" };
export default async function SavedItemsPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?next=/account/saved");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account/saved");
  const { data: saved } = await supabase.from("saved_listings").select("created_at,listing:listings(id,title,category,listing_type,price_kes,item_location,image_urls,status)").eq("user_id", user.id).order("created_at", { ascending: false });
  const items = ((saved || []) as unknown as Array<{listing:SavedListing|null}>).map(row => row.listing).filter((item): item is SavedListing => Boolean(item && item.status === "active"));
  return <main className="seller-dashboard">
    <SellerWorkspaceNav userId={user.id} isSeller={false} active="overview"/>
    <div className="seller-dashboard-main">
      <div className="saved-items-heading"><div><span className="seller-dashboard-eyebrow">YOUR SHORTLIST</span><h1>Saved items</h1><p>Keep useful school essentials together while you decide.</p></div><Link href="/search"><ArrowLeft size={15}/> Continue browsing</Link></div>
      {items.length ? <div className="saved-items-grid">{items.map((item) => <article className="saved-item-card" key={item.id}>
        <Link href={"/listings/"+item.id} className="saved-item-image">{item.image_urls?.[0]?<img src={item.image_urls[0]} alt={item.title}/>:<Bookmark size={28}/>}</Link>
        <div><small>{String(item.category).replaceAll("_"," ")}</small><Link href={"/listings/"+item.id}><b>{item.title}</b></Link><strong>{item.listing_type==="sale"?"KSh "+Number(item.price_kes||0).toLocaleString("en-KE"):item.listing_type==="exchange"?"Open to swap":"Free"}</strong><span>{item.item_location||"Location shared by seller"}</span></div>
      </article>)}</div> : <section className="saved-items-empty"><span><Bookmark size={24}/></span><h2>Your shortlist is empty</h2><p>Tap the bookmark on any product to keep it here for later.</p><Link href="/search">Explore school essentials</Link></section>}
    </div>
  </main>;
}
