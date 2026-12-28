"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";

export default function ShareSellerPageButton({slug,storeEnabled}:{slug:string;storeEnabled:boolean}){
 const [copied,setCopied]=useState(false);
 const path=storeEnabled?`/store/${slug}`:`/seller/${slug}`;
 async function share(){
  const url=window.location.origin+path;
  const title=storeEnabled?"My EduSoko store":"My EduSoko seller page";
  try{
   if(navigator.share){await navigator.share({title,text:storeEnabled?"Browse my learning essentials on EduSoko.":"Browse my products on EduSoko.",url});return;}
   await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),2200);
  }catch(error){if(error instanceof Error&&error.name==="AbortError")return;try{await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),2200);}catch{setCopied(false);}}
 }
 return <button type="button" className="seller-share-page-button" onClick={share}>{copied?<Check size={15}/>:<Share2 size={15}/>} {copied?"Link copied":storeEnabled?"Share my store":"Share my seller page"} {!copied&&<ExternalLink size={13}/>}</button>;
}
