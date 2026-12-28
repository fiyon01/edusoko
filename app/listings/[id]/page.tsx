import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import GiveawayRequestForm from "@/components/giveaway-request-form";
import NotificationCenter from "@/components/notification-center";
import BrandLogo from "@/components/brand-logo";
import StartConversationButton from "@/components/start-conversation-button";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import SellerListingActions from "@/components/seller-listing-actions";
import ListingInteractionTracker from "@/components/listing-interaction-tracker";
import SaveListingButton from "@/components/save-listing-button";
export default async function ListingDetailPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)notFound();
 const {data:{user}}=await supabase.auth.getUser();
 const {data:item,error}=await supabase.from("listings").select("id,seller_id,title,description,category,condition,listing_type,price_kes,negotiable,curriculum,grade_level,subject,brand,item_variant,item_location,image_urls,status,created_at").eq("id",id).maybeSingle();
 if(error||!item)notFound();
 let participantConversation:{id:string;buyer_id:string;seller_id:string}|null=null;
 if(item.status!=="active"&&item.seller_id!==user?.id){
  const {data}=user?await supabase.from("conversations").select("id,buyer_id,seller_id").eq("listing_id",item.id).or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).limit(1).maybeSingle():{data:null};
  participantConversation=data;
  if(!participantConversation)notFound();
 }
 const {data:seller}=await supabase.from("seller_profiles").select("display_name,public_location,bio,public_slug,store_enabled,store_name").eq("user_id",item.seller_id).maybeSingle();
 const isReservedForBuyer=item.status==="reserved"&&Boolean(user&&participantConversation?.buyer_id===user.id);
 const typeLabel=item.listing_type==="sale"?"For sale":item.listing_type==="exchange"?"Exchange":"Giveaway";
 return <main className="listing-detail-page"><ListingInteractionTracker listingId={item.id}/>{user && user.id===item.seller_id?<SellerWorkspaceNav userId={user.id} active="products"/>:<header className="listing-editor-header"><BrandLogo/><div className="listing-detail-header-actions">{user&&<NotificationCenter userId={user.id}/>}<Link href="/search" className="seller-back-link"><ArrowLeft size={16}/> Marketplace</Link></div></header>}<div className="listing-detail-wrap">
  <div className="listing-detail-gallery">{item.image_urls?.length?item.image_urls.map((url:string,i:number)=><img src={url} alt={item.title+" photo "+(i+1)} key={url}/>):<div className="listing-detail-no-image">No photos available</div>}</div>
  <div className="listing-detail-content"><section className="listing-detail-main"><span className="seller-step-label">{typeLabel.toUpperCase()}</span><h1>{item.title}</h1><div className="listing-detail-save"><SaveListingButton listingId={item.id}/></div><div className="listing-detail-price">{item.listing_type==="sale"?"KSh "+Number(item.price_kes).toLocaleString("en-KE"):item.listing_type==="exchange"?"Open to exchange":"Free"}</div>{item.negotiable&&<span className="listing-negotiable">Price negotiable</span>}{isReservedForBuyer&&<div className="listing-reserved-for-you"><strong>Reserved for you</strong><span>The seller has set this item aside for you. Continue your conversation to arrange the next step.</span><Link href={"/account/messages/"+participantConversation!.id}>Open your conversation</Link></div>}
   <div className="listing-detail-facts"><span>{item.condition.replace("_"," ")}</span>{item.curriculum&&<span>{item.curriculum}</span>}{item.grade_level&&<span>{item.grade_level}</span>}{item.subject&&<span>{item.subject}</span>}</div><h2>About this item</h2><p>{item.description||"The seller has not added a description."}</p><div className="listing-detail-facts"><span>{item.category.replace("_"," ")}</span>{item.item_variant&&<span>{String(item.item_variant).replaceAll("_"," ")}</span>}{item.brand&&<span>{item.brand}</span>}</div>
  </section><aside className="listing-seller-card"><h2>Seller</h2><div className="listing-seller-avatar">{(seller?.display_name||"E").slice(0,1).toUpperCase()}</div><b>{seller?.public_slug?<Link className="listing-seller-public-link" href={`${seller.store_enabled?"/store/":"/seller/"}${seller.public_slug}`}>{seller.store_enabled&&seller.store_name?seller.store_name:seller.display_name}</Link>:seller?.display_name||"EduSoko seller"}</b><p><MapPin size={14}/>{item.item_location}</p><div className="listing-seller-safety"><ShieldCheck size={16}/> Email-confirmed account. Confirm payments independently before handover.</div>
   {user?.id===item.seller_id?<><p className="listing-detail-contact-note">This is your product. Manage its availability and details from here.</p><SellerListingActions id={item.id} status={item.status} listingType={item.listing_type} detail/></>:item.status!=="active"?<p className="listing-detail-contact-note">This product is no longer available for new enquiries. You can continue your existing conversation from your inbox.</p>:<><StartConversationButton listingId={item.id} signedIn={Boolean(user)} emailConfirmed={Boolean(user?.email_confirmed_at)}/>{item.listing_type==="giveaway"&&<GiveawayRequestForm listingId={item.id} userId={user?.id||null} isOwner={false} emailConfirmed={Boolean(user?.email_confirmed_at)}/>}</>}
  </aside></div>
 </div></main>;
}