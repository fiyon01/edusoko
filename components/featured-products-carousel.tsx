"use client";
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ArrowRight, MapPin, Package } from 'lucide-react';

type Product = {id:string;title:string;category:string;condition:string;listing_type:string;price_kes:number|null;item_location:string;image_urls:string[]|null;item_variant?:string|null;description?:string|null;created_at?:string;seller_id?:string};
const label=(value:string)=>value.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
function ProductCard({item}:{item:Product}) {
  return <Link href={'/listings/'+item.id} className='featured-product-card'><div className='featured-product-image'>{item.image_urls?.[0]?<img src={item.image_urls[0]} alt={item.title} loading='lazy'/>:<Package size={28}/>}<span>{item.listing_type==='sale'?'For sale':item.listing_type==='exchange'?'Exchange':'Giveaway'}</span></div><div className='featured-product-copy'><small>{label(item.category)}{item.item_variant?' · '+label(item.item_variant):''}</small><b>{item.title}</b><strong>{item.listing_type==='sale'?'KSh '+Number(item.price_kes).toLocaleString('en-KE'):item.listing_type==='exchange'?'Open to exchange':'Free'}</strong><span><MapPin size={12}/>{item.item_location}</span></div></Link>;
}
export default function FeaturedProductsCarousel({products}:{products:Product[]}) {
  const track=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=track.current;if(!node||products.length<2)return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    let frame=0;let paused=false;let previous=0;
    const tick=(time:number)=>{if(previous&&!paused){const delta=Math.min(time-previous,40);node.scrollLeft+=delta*0.035;if(node.scrollLeft>=node.scrollWidth/2)node.scrollLeft=0;}previous=time;frame=window.requestAnimationFrame(tick);};
    frame=window.requestAnimationFrame(tick);
    const stop=()=>{paused=true;};const start=()=>{paused=false;previous=0;};
    node.addEventListener('mouseenter',stop);node.addEventListener('mouseleave',start);node.addEventListener('focusin',stop);node.addEventListener('focusout',start);
    return()=>{window.cancelAnimationFrame(frame);node.removeEventListener('mouseenter',stop);node.removeEventListener('mouseleave',start);node.removeEventListener('focusin',stop);node.removeEventListener('focusout',start);};
  },[products.length]);
  if(!products.length)return null;
  const loop=[...products,...products];
  return <section className='featured-products-section'><div className='page-wrap'><div className='featured-products-heading'><div><span className='section-kicker'>A ROTATING COMMUNITY SELECTION</span><h2>Featured products</h2><p>A rotating mix of complete, recent listings from across categories and sellers.</p></div><Link href='/search'>Explore all items <ArrowRight size={16}/></Link></div><div className='featured-products-viewport' ref={track} aria-label='Featured products carousel'>{loop.map((item,index)=><ProductCard key={item.id+'-'+index} item={item}/>)}</div></div></section>;
}
