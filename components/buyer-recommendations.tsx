"use client";
import Link from "next/link";
import { ArrowRight, MapPin, Package } from "lucide-react";
import type { RecommendationCandidate } from "@/lib/recommendations";
export default function BuyerRecommendations({products,personalised}:{products:RecommendationCandidate[];personalised:boolean}) {
 return <section className="buyer-recommendations" aria-labelledby="buyer-recommendations-title">
  <div className="buyer-recommendations-heading"><div><span className="seller-dashboard-eyebrow">{personalised?"BASED ON WHAT YOU EXPLORE":"FRESH FROM THE MARKETPLACE"}</span><h2 id="buyer-recommendations-title">{personalised?"Picked around your interests":"Fresh finds for learners"}</h2><p>{personalised?"Recommendations improve as you view and explore more listings.":"A mix of recently listed items to help you get started."}</p></div><Link href="/search">Explore all <ArrowRight size={14}/></Link></div>
  {products.length ? <div className="buyer-recommendations-grid">{products.map(item=><Link href={"/listings/"+item.id} className="buyer-recommendation-card" key={item.id}><div className="buyer-recommendation-image">{item.image_urls?.[0]?<img src={item.image_urls[0]} alt={item.title} loading="lazy"/>:<Package size={27}/>}<span>{item.listing_type==="sale"?"For sale":item.listing_type==="exchange"?"Exchange":"Giveaway"}</span></div><div className="buyer-recommendation-copy"><small>{item.category.replaceAll("_"," ")}{item.item_variant?" · "+item.item_variant.replaceAll("_"," "):""}</small><b>{item.title}</b><strong>{item.listing_type==="sale"?"KSh "+Number(item.price_kes||0).toLocaleString("en-KE"):item.listing_type==="exchange"?"Open to exchange":"Free"}</strong><span><MapPin size={12}/>{item.item_location}</span></div></Link>)}</div> : <div className="buyer-recommendations-empty">No active listings to recommend just yet. Check back as new items are added.</div>}
 </section>;
}
