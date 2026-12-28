"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Gift, LayoutDashboard, ListChecks, Menu, MessageCircle,
  PackagePlus, Settings2, Store, UserRound, X
} from "lucide-react";
import NotificationCenter from "@/components/notification-center";
import SignOutButton from "@/components/sign-out-button";
import BrandLogo from "@/components/brand-logo";

type Props={userId:string;isSeller?:boolean;active:"overview"|"products"|"giveaways"|"messages"|"notifications";};
export default function SellerWorkspaceNav({userId,isSeller=true,active}:Props){
 const pathname=usePathname();
 const [moreOpen,setMoreOpen]=useState(false);
 const links=[
  {key:"overview",label:"Overview",href:"/account",icon:LayoutDashboard},
  {key:"products",label:"Products",href:"/sell/listings",icon:ListChecks},
  {key:"giveaways",label:"Giveaways",href:"/sell/giveaways",icon:Gift},
  {key:"messages",label:"Messages",href:"/account/messages",icon:MessageCircle},
 ];
 const moreLinks=[
  {label:"My giveaway requests",href:"/account/giveaways",icon:Gift},
  {label:"Seller profile",href:"/sell/onboarding",icon:Store},
  {label:"Settings",href:"/account/settings",icon:Settings2},
  {label:"Marketplace",href:"/search",icon:PackagePlus},
 ];
 return <>
  <header className="seller-workspace-header">
   <BrandLogo className="seller-brand-lockup"/>
   <nav className="seller-desktop-nav" aria-label="Seller workspace">
    {links.filter(link=>isSeller||link.key==="overview").map(link=>{const Icon=link.icon;return <Link key={link.key} href={link.href} className={active===link.key?"is-active":""}><Icon size={16}/>{link.label}</Link>;})}
   </nav>
   <div className="seller-header-tools">
    <NotificationCenter userId={userId}/>
    <Link href="/account/settings" className={pathname.startsWith("/account/settings")?"seller-header-profile is-active":"seller-header-profile"} aria-label="Settings"><UserRound size={17}/></Link><SignOutButton/>
   </div>
  </header>
  <nav className="seller-mobile-nav" aria-label="Seller navigation">
   <Link href="/account" className={active==="overview"?"is-active":""}><LayoutDashboard/><span>Home</span></Link>
   <Link href="/sell/listings" className={active==="products"?"is-active":""}><ListChecks/><span>Products</span></Link>
   <Link href={isSeller?"/sell/new":"/sell/onboarding"} className="seller-mobile-add"><span><PackagePlus/></span><small>Add</small></Link>
   <Link href="/account/messages" className={active==="messages"?"is-active":""}><MessageCircle/><span>Messages</span></Link>
   <div className="seller-mobile-notification-slot" aria-hidden="true"><span>Alerts</span></div>
   <button type="button" className={moreOpen||moreLinks.some(item=>pathname===item.href)?"is-active":""} aria-expanded={moreOpen} onClick={()=>setMoreOpen(value=>!value)}><span className="seller-mobile-more-icon">{moreOpen?<X/>:<Menu/>}</span><span>More</span></button>
  </nav>
  {moreOpen&&<><button className="seller-mobile-more-backdrop" aria-label="Close more navigation" onClick={()=>setMoreOpen(false)}/><section className="seller-mobile-more-sheet" aria-label="More seller navigation"><div className="seller-mobile-more-heading"><div><b>More</b><small>Account, giving and support</small></div><button type="button" onClick={()=>setMoreOpen(false)} aria-label="Close menu"><X size={18}/></button></div><div className="seller-mobile-more-links">{moreLinks.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} onClick={()=>setMoreOpen(false)} className={pathname===item.href?"is-active":""}><Icon size={18}/><span>{item.label}</span></Link>;})}</div><div className="seller-mobile-more-signout"><SignOutButton/></div></section></>}
 </>;
}