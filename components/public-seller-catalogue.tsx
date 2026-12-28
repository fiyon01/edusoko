"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, X, Package, ArrowUpDown, LoaderCircle, ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type PublicListing = {
 id:string; title:string; description?:string|null; category:string; condition:string;
 listing_type:string; price_kes:number|null; item_variant?:string|null; brand?:string|null;
 image_urls:string[]|null; created_at:string;
};
type Props={sellerId:string;initialItems:PublicListing[];initialCount:number;isStore:boolean};
const categories=[["all","All items"],["textbooks","Textbooks"],["calculators","Calculators"],["uniforms","Uniforms"],["bags","Bags & accessories"],["maths_science","Maths & science"],["stationery","Stationery"],["technology","Technology"],["school_equipment","School equipment"],["other","Other"]];
const types=[["all","All types"],["sale","For sale"],["exchange","Exchange"],["giveaway","Free giveaways"]];
const conditions=[["all","Any condition"],["new","New"],["like_new","Like new"],["good","Good"],["fair","Fair"]];
const sorts=[["newest","Recently added"],["price_low","Price: low to high"],["price_high","Price: high to low"]];
const label=(value:string)=>value.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
export default function PublicSellerCatalogue({sellerId,initialItems,initialCount,isStore}:Props){
 const [items,setItems]=useState(initialItems);const [count,setCount]=useState(initialCount);
 const [search,setSearch]=useState("");const [debouncedSearch,setDebouncedSearch]=useState("");
 const [category,setCategory]=useState("all");const [type,setType]=useState("all");const [condition,setCondition]=useState("all");const [sort,setSort]=useState("newest");
 const [loading,setLoading]=useState(false);const [loadingMore,setLoadingMore]=useState(false);const [error,setError]=useState("");
 const first=useRef(true);const pageSize=12;
 useEffect(()=>{const timer=window.setTimeout(()=>setDebouncedSearch(search.trim()),280);return()=>window.clearTimeout(timer);},[search]);
 const load=useCallback(async(reset:boolean,fromOverride=0)=>{
  const supabase=createClient();if(!supabase){setError("Catalogue search is temporarily unavailable.");return;}
  if(reset)setLoading(true);else setLoadingMore(true);setError("");
  const from=reset?0:fromOverride;const to=from+pageSize-1;
  let query=supabase.from("listings").select("id,title,description,category,condition,listing_type,price_kes,item_variant,brand,image_urls,created_at",{count:"exact"}).eq("seller_id",sellerId).eq("status","active");
  if(category!=="all")query=query.eq("category",category);
  if(type!=="all")query=query.eq("listing_type",type);
  if(condition!=="all")query=query.eq("condition",condition);
  if(debouncedSearch){
   const term=debouncedSearch.replace(/[,%()]/g," ").replace(/\s+/g," ").trim();
   if(term)query=query.or("title.ilike.%"+term+"%,description.ilike.%"+term+"%,subject.ilike.%"+term+"%,brand.ilike.%"+term+"%,item_variant.ilike.%"+term+"%");
  }
  if(sort==="price_low")query=query.order("price_kes",{ascending:true,nullsFirst:false});
  else if(sort==="price_high")query=query.order("price_kes",{ascending:false,nullsFirst:false});
  else query=query.order("created_at",{ascending:false});
  const {data,error:queryError,count:total}=await query.range(from,to);
  if(queryError){setError("We couldn't load these products. Please try again.");}
  else{setItems(old=>reset?(data as PublicListing[]||[]):[...old,...(data as PublicListing[]||[])]);setCount(total||0);}
  setLoading(false);setLoadingMore(false);
 },[sellerId,category,type,condition,debouncedSearch,sort]);
 useEffect(()=>{if(first.current){first.current=false;return;}void load(true,0);},[load]);
 const activeFilters=category!=="all"||type!=="all"||condition!=="all"||sort!=="newest"||Boolean(search);
 function clearFilters(){setSearch("");setCategory("all");setType("all");setCondition("all");setSort("newest");}
 return <section className="seller-catalogue" aria-label="Seller product catalogue">
  <div className="seller-catalogue-heading"><div><span className="seller-step-label">{isStore?"SHOP THE STORE":"SELLER CATALOGUE"}</span><h2>{isStore?"Find what you need":"Browse available products"}</h2><p>Search this catalogue, narrow by category or compare available items.</p></div><span className="seller-catalogue-total">{count.toLocaleString("en-KE")} {count===1?"item":"items"}</span></div>
  <div className="seller-catalogue-toolbar">
   <label className="seller-catalogue-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search books, subjects, brands, calculators…" aria-label="Search this seller's products"/>{search&&<button type="button" onClick={()=>setSearch("")} aria-label="Clear search"><X size={16}/></button>}</label>
   <label className="seller-catalogue-sort"><ArrowUpDown size={15}/><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort products">{sorts.map(([v,t])=><option value={v} key={v}>{t}</option>)}</select><ChevronDown size={14}/></label>
  </div>
  <div className="seller-catalogue-categories" aria-label="Browse categories">{categories.map(([v,t])=><button type="button" key={v} className={category===v?"is-active":""} onClick={()=>setCategory(v)}>{t}</button>)}</div>
  <div className="seller-catalogue-filters"><span><SlidersHorizontal size={14}/> Filter by</span><select value={type} onChange={e=>setType(e.target.value)} aria-label="Listing type">{types.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select><select value={condition} onChange={e=>setCondition(e.target.value)} aria-label="Product condition">{conditions.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>{activeFilters&&<button type="button" onClick={clearFilters}>Clear filters <X size={13}/></button>}</div>
  <div className="seller-catalogue-resultline"><span>{loading?"Updating catalogue…":count?"Showing "+items.length.toLocaleString("en-KE")+" of "+count.toLocaleString("en-KE")+" products":"No matching products"}</span>{debouncedSearch&&<span>Results for “{debouncedSearch}”</span>}</div>
  {error&&<p className="seller-catalogue-error" role="alert">{error}</p>}
  {loading?<div className="seller-catalogue-loading"><LoaderCircle size={22}/> Updating products…</div>:!items.length?<div className="public-seller-empty"><Package size={26}/><h3>{activeFilters?"No products match those filters":"No available products right now"}</h3><p>{activeFilters?"Try another search or clear some filters.":"Check back later for new listings."}{activeFilters&&<button type="button" onClick={clearFilters}>Clear all filters</button>}</p></div>:<>
   <div className="public-seller-products">{items.map(item=><Link href={"/listings/"+item.id} className="public-seller-product" key={item.id}><div className="public-seller-product-image">{item.image_urls?.[0]?<img src={item.image_urls[0]} alt={item.title} loading="lazy"/>:<Package size={24}/>}<span className={"seller-product-type type-"+item.listing_type}>{item.listing_type==="sale"?"For sale":item.listing_type==="exchange"?"Exchange":"Giveaway"}</span></div><div className="public-seller-product-copy"><small>{label(item.category)}{item.item_variant?" · "+label(item.item_variant):""}</small><b>{item.title}</b><span className="seller-product-condition">{label(item.condition)}{item.brand?" · "+item.brand:""}</span><strong>{item.listing_type==="sale"?"KSh "+Number(item.price_kes).toLocaleString("en-KE"):item.listing_type==="exchange"?"Open to exchange":"Free"}</strong></div></Link>)}</div>
   {items.length<count&&<div className="seller-catalogue-loadmore"><button type="button" onClick={()=>void load(false,items.length)} disabled={loadingMore}>{loadingMore?<><LoaderCircle size={16}/> Loading…</>:"Load more products"}</button><small>{count-items.length} more {count-items.length===1?"item":"items"}</small></div>}
  </>}
 </section>;
}
