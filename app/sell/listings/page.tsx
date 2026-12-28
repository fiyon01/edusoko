import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ExternalLink, PackagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SellerListingActions from "@/components/seller-listing-actions";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";

export const metadata:Metadata={title:"My products | EduSoko"};
const statusText:Record<string,string>={active:"Live",reserved:"Reserved",sold:"Sold",given_away:"Given away",unavailable:"Paused",removed:"Removed",expired:"Expired"};
const categoryText:Record<string,string>={textbooks:"Textbooks & revision",uniforms:"Uniforms & shoes",bags:"Bags & accessories",maths_science:"Maths & science",stationery:"Stationery",technology:"Learning technology",school_equipment:"School equipment",other:"Other essentials"};
export default async function SellerListingsPage({searchParams}:{searchParams:Promise<{created?:string;status?:string}>}){
 const params=await searchParams;const supabase=await createClient();
 if(!supabase)return <main className="account-page"><div className="account-card"><h1>My products</h1><p>Connect Supabase to manage products.</p></div></main>;
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/sell/listings");
 let productsQuery=supabase.from("listings").select("id,title,category,condition,listing_type,price_kes,status,image_urls,created_at").eq("seller_id",user.id).order("created_at",{ascending:false});
 if(params.status==="reserved")productsQuery=productsQuery.eq("status","reserved");
 if(params.status==="completed")productsQuery=productsQuery.in("status",["sold","given_away"]);
 const {data:items,error}=await productsQuery;
 const filterTitle=params.status==="reserved"?"Awaiting handover":params.status==="completed"?"Completed handovers":"My products";
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} active="products"/><div className="seller-dashboard-main seller-workspace-page-main">
  <div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR SELLER WORKSPACE</span><h1>{filterTitle}</h1><p>Manage your products, availability and handovers.</p></div><Link href="/sell/new" className="seller-dashboard-primary"><PackagePlus size={17}/> Add a product <ArrowRight size={16}/></Link></div>
  {params.created&&<div className="listing-published-message">Your product has been published. Buyers can now discover it.</div>}
  <nav className="seller-product-filters" aria-label="Filter products"><Link href="/sell/listings" className={!params.status?"is-active":""}>All products</Link><Link href="/sell/listings?status=reserved" className={params.status==="reserved"?"is-active":""}>Awaiting handover</Link><Link href="/sell/listings?status=completed" className={params.status==="completed"?"is-active":""}>Completed</Link></nav>
  {error?<div className="seller-dashboard-card"><p>We couldn’t load your products. Refresh the page to try again.</p></div>:!items?.length?<div className="seller-dashboard-card"><div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><PackagePlus size={23}/></div><h3>Your first product starts here</h3><p>Pass on books, uniforms, stationery and other useful school essentials. Add a clear photo and a few details.</p><Link href="/sell/new" className="seller-dashboard-secondary">Add your first product <ArrowRight size={15}/></Link></div></div>:<div className="seller-listing-grid">{items.map(item=><article className="seller-listing-card" key={item.id}><div className="seller-listing-thumb">{item.image_urls?.[0]?<img src={item.image_urls[0]} alt="" loading="lazy"/>:<PackagePlus size={26}/>}<span className={`seller-listing-status status-${item.status}`}>{statusText[item.status]||item.status}</span></div><div className="seller-listing-card-body"><small>{categoryText[item.category]||item.category} · {item.condition.replace("_"," ")}</small><h2>{item.title}</h2><b>{item.listing_type==="sale"?`KSh ${Number(item.price_kes).toLocaleString("en-KE")}`:item.listing_type==="exchange"?"Exchange":"Free"}</b><div className="seller-listing-card-actions"><Link href={`/listings/${item.id}`}>View listing <ExternalLink size={13}/></Link>{["active","reserved","unavailable"].includes(item.status)&&<Link href={`/sell/listings/${item.id}/edit`}>Edit</Link>}<span>{new Date(item.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</span></div><SellerListingActions id={item.id} status={item.status} listingType={item.listing_type}/></div></article>)}</div>}
 </div></main>;
}
