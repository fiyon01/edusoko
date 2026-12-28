import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, BookOpen, CheckCircle2, MapPin, ShieldCheck, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import GiveawayRequestForm from "@/components/giveaway-request-form";
import NotificationCenter from "@/components/notification-center";
import BrandLogo from "@/components/brand-logo";
import StartConversationButton from "@/components/start-conversation-button";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import SellerListingActions from "@/components/seller-listing-actions";
import ListingInteractionTracker from "@/components/listing-interaction-tracker";
import SaveListingButton from "@/components/save-listing-button";

type Props={params:Promise<{id:string}>;searchParams:Promise<{from?:string}>};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
 const { id } = await params;
 const supabase = await createClient();
 if (!supabase) return { title: "School item | EduSoko", robots: { index: false, follow: true } };
 const { data: item } = await supabase.from("listings")
  .select("id,title,description,category,listing_type,price_kes,item_location,image_urls,status")
  .eq("id", id).maybeSingle();
 if (!item) return { title: "Item not found | EduSoko", robots: { index: false, follow: false } };
 const title = String(item.title || "School item").slice(0, 90);
 const category = String(item.category || "school essentials").replaceAll("_", " ");
 const priceText = item.listing_type === "sale" && item.price_kes != null
  ? " Listed for KSh " + Number(item.price_kes).toLocaleString("en-KE") + "."
  : item.listing_type === "exchange" ? " Available for exchange." : " Listed as a free giveaway.";
 const description = ((item.description || "Explore this school and learning essential on EduSoko.") + priceText).replace(/\s+/g, " ").slice(0, 300);
 const canonical = "/listings/" + item.id;
 const images = Array.isArray(item.image_urls) ? item.image_urls.filter(Boolean).slice(0, 4) : [];
 return {
  title: title + " — " + category,
  description,
  alternates: { canonical },
  robots: item.status === "active" ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } } : { index: false, follow: true },
  openGraph: { type: "website", title: title + " | EduSoko", description, url: canonical, images: images.length ? images : ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: title + " | EduSoko", description, images: images.length ? images : ["/opengraph-image"] },
 };
}
export default async function ListingDetailPage({params,searchParams}:Props){
 const [{id},{from}]=await Promise.all([params,searchParams]);
 const supabase=await createClient();if(!supabase)notFound();
 const {data:{user}}=await supabase.auth.getUser();
 const {data:item,error}=await supabase.from("listings").select("id,seller_id,title,description,category,condition,listing_type,price_kes,negotiable,curriculum,grade_level,subject,brand,item_variant,item_location,image_urls,status,created_at").eq("id",id).maybeSingle();
 if(error||!item)notFound();
 let participantConversation:{id:string;buyer_id:string;seller_id:string}|null=null;
 if(item.status!=="active"&&item.seller_id!==user?.id){
  const {data}=user?await supabase.from("conversations").select("id,buyer_id,seller_id").eq("listing_id",item.id).or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).limit(1).maybeSingle():{data:null};
  participantConversation=data;
  if(!participantConversation)notFound();
 }
 const [{data:seller},{data:sellerIdentity}]=await Promise.all([
  supabase.from("seller_profiles").select("display_name,public_location,bio,public_slug,store_enabled,store_name,status").eq("user_id",item.seller_id).maybeSingle(),
  supabase.from("profiles").select("email_verified").eq("id",item.seller_id).maybeSingle()
 ]);
 const isOwner=user?.id===item.seller_id;
 const isReservedForBuyer=item.status==="reserved"&&Boolean(user&&participantConversation?.buyer_id===user.id);
 const images=(item.image_urls||[]).filter(Boolean) as string[];
 const typeLabel=item.listing_type==="sale"?"For sale":item.listing_type==="exchange"?"Open to exchange":"Free giveaway";
 const price=item.listing_type==="sale"?"KSh "+Number(item.price_kes).toLocaleString("en-KE"):item.listing_type==="exchange"?"Open to exchange":"Free";
 const sellerName=seller?.store_enabled&&seller.store_name?seller.store_name:seller?.display_name||"EduSoko seller";
 const backHref=isOwner?"/sell/listings":from==="search"?"/search":user?"/account":"/search";
 const backLabel=isOwner?"My listings":from==="search"?"Back to search":user?"Back to your home":"Explore marketplace";
 const categoryLabel=item.category.replaceAll("_"," ");
 const canonicalUrl = "https://edusoko.vercel.app/listings/" + item.id;
 const productStructuredData = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: item.title,
  description: item.description || "School and learning essential listed on EduSoko.",
  category: categoryLabel,
  image: images,
  url: canonicalUrl,
  offers: item.listing_type === "sale" && item.price_kes != null ? {
   "@type": "Offer",
   priceCurrency: "KES",
   price: Number(item.price_kes),
   availability: item.status === "active" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
   url: canonicalUrl,
  } : undefined,
 };
 return <main className="listing-detail-page">
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productStructuredData).replace(/</g, "\\u003c") }} />
  <ListingInteractionTracker listingId={item.id}/>
  {isOwner?<SellerWorkspaceNav userId={user!.id} active="products"/>:<header className="listing-editor-header listing-detail-topbar"><Link href={backHref} className="listing-detail-back"><ArrowLeft size={17}/><span>{backLabel}</span></Link><Link href="/" aria-label="EduSoko home"><BrandLogo/></Link><div className="listing-detail-header-actions">{user&&<NotificationCenter userId={user.id}/>}<Link href="/account/saved" className="listing-detail-top-save">Saved items</Link></div></header>}
  <div className="listing-detail-wrap">
   <div className="listing-detail-breadcrumb"><Link href={backHref}>{backLabel}</Link><span>/</span><span>{categoryLabel}</span></div>
   <div className="listing-detail-layout">
    <section className="listing-detail-left">
     <div className="listing-detail-gallery">
      {images.length? <><div className="listing-detail-gallery-main"><img src={images[0]} alt={item.title+" main photo"} fetchPriority="high"/><span className={"listing-detail-type-pill listing-detail-type-"+item.listing_type}>{typeLabel}</span></div>{images.slice(1,5).map((url,i)=><div className="listing-detail-gallery-thumb" key={url}><img src={url} alt={item.title+" photo "+(i+2)} loading="lazy"/></div>)}</>:<div className="listing-detail-no-image"><BookOpen size={44}/><span>Seller has not added product photos</span></div>}
     </div>
     <section className="listing-detail-main">
      <div className="listing-detail-title-row"><div><span className="listing-detail-eyebrow">{categoryLabel}{item.item_variant?" · "+String(item.item_variant).replaceAll("_"," "):""}</span><h1>{item.title}</h1></div><SaveListingButton listingId={item.id}/></div>
      <div className="listing-detail-price-row"><strong>{price}</strong>{item.negotiable&&<span className="listing-negotiable">Price negotiable</span>}{item.listing_type==="sale"&&<span className="listing-detail-price-note">Direct payment to seller</span>}</div>
      {isReservedForBuyer&&<div className="listing-reserved-for-you"><strong>Reserved for you</strong><span>The seller has set this item aside for you. Continue your conversation to arrange the next step.</span><Link href={"/account/messages/"+participantConversation!.id}>Open your conversation</Link></div>}
      <div className="listing-detail-specs" aria-label="Product details">{item.condition&&<span><b>Condition</b>{item.condition.replaceAll("_"," ")}</span>}{item.curriculum&&<span><b>Curriculum</b>{item.curriculum}</span>}{item.grade_level&&<span><b>Level</b>{item.grade_level}</span>}{item.subject&&<span><b>Subject</b>{item.subject}</span>}{item.brand&&<span><b>Brand</b>{item.brand}</span>}</div>
      <div className="listing-detail-description"><h2>About this item</h2><p>{item.description||"The seller has not added a description yet."}</p></div>
     </section>
    </section>
    <aside className="listing-detail-right">
     <section className="listing-seller-card">
      <span className="listing-detail-eyebrow">SELLER INFORMATION</span><h2>Arrange directly with the seller</h2>
      <div className="listing-seller-identity"><span className="listing-seller-avatar">{sellerName.trim().slice(0,1).toUpperCase()}</span><div><b>{seller?.public_slug?<Link className="listing-seller-public-link" href={`${seller.store_enabled?"/store/":"/seller/"}${seller.public_slug}`}>{sellerName}</Link>:sellerName}</b><small>{seller?.store_enabled?"EduSoko business store":"EduSoko member"}</small></div></div>
      {item.item_location&&<p className="listing-seller-location"><MapPin size={15}/>{item.item_location}</p>}
      {sellerIdentity?.email_verified&&<div className="listing-seller-verified"><BadgeCheck size={15}/> Email confirmed</div>}
      {seller?.bio&&<p className="listing-seller-bio">{seller.bio}</p>}
      <div className="listing-seller-safety"><ShieldCheck size={17}/><span>Meet safely and inspect the item before completing the handover. Confirm M-Pesa payments independently with your provider.</span></div>
      {isOwner?<><p className="listing-detail-contact-note">This is your product. Manage its availability and details here.</p><SellerListingActions id={item.id} status={item.status} listingType={item.listing_type} detail/></>:item.status!=="active"?<p className="listing-detail-contact-note">This item is no longer available for new enquiries. You can continue an existing conversation from your inbox.</p>:<div className="listing-seller-actions"><StartConversationButton listingId={item.id} signedIn={Boolean(user)} emailConfirmed={Boolean(user?.email_confirmed_at)}/>{item.listing_type==="giveaway"&&<GiveawayRequestForm listingId={item.id} userId={user?.id||null} isOwner={false} emailConfirmed={Boolean(user?.email_confirmed_at)}/>}</div>}
      <p className="listing-detail-payment-note"><CheckCircle2 size={14}/> EduSoko does not collect or hold payment for this item.</p>
     </section>
     <div className="listing-detail-help"><Tag size={16}/><div><b>Good to know</b><p>Ask questions in EduSoko messages and agree on a safe collection or delivery arrangement.</p></div></div>
    </aside>
   </div>
  </div>
 </main>;
}
