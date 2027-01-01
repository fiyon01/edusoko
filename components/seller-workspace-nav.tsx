"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, Bookmark, Gift, LayoutDashboard, ListChecks, Menu, MessageCircle, ReceiptText, Truck,
  PackagePlus, Settings2, Store, UserRound, WalletCards, X
} from "lucide-react";
import NotificationCenter from "@/components/notification-center";
import SignOutButton from "@/components/sign-out-button";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Props={userId:string;isSeller?:boolean;active:"overview"|"products"|"giveaways"|"messages"|"notifications"|"transactions"|"deliveries"|"wallet";};
export default function SellerWorkspaceNav({userId,isSeller=true,active}:Props){
 const pathname=usePathname();
 const [moreOpen,setMoreOpen]=useState(false);
 const [unreadMessages,setUnreadMessages]=useState(0);\n const [walletBalance,setWalletBalance]=useState<number|null>(null);
 useEffect(()=>{const supabase=createClient();if(!supabase)return;let alive=true;const refresh=async()=>{const {data}=await supabase.from("conversations").select("buyer_id,seller_id,buyer_last_read_at,seller_last_read_at,last_message_at,last_message_sender_id").or("buyer_id.eq."+userId+",seller_id.eq."+userId).limit(100);if(!alive||!data)return;setUnreadMessages(data.filter(c=>{const readAt=c.buyer_id===userId?c.buyer_last_read_at:c.seller_last_read_at;return Boolean(c.last_message_at&&c.last_message_sender_id!==userId&&(!readAt||new Date(c.last_message_at)>new Date(readAt)));}).length);};void refresh();const channel=supabase.channel("message-badges-"+userId).on("postgres_changes",{event:"UPDATE",schema:"public",table:"conversations",filter:"buyer_id=eq."+userId},()=>void refresh()).on("postgres_changes",{event:"UPDATE",schema:"public",table:"conversations",filter:"seller_id=eq."+userId},()=>void refresh()).subscribe();return()=>{alive=false;void supabase.removeChannel(channel);};},[userId]);
 useEffect(()=>{const supabase=createClient();if(!supabase)return;let alive=true;const refresh=async()=>{const {data}=await supabase.rpc("edu_wallet_balance");if(alive)setWalletBalance(Number(data||0));};void refresh();const channel=supabase.channel("wallet-balance-"+userId).on("postgres_changes",{event:"*",schema:"public",table:"wallet_accounts",filter:"user_id=eq."+userId},()=>void refresh()).subscribe();return()=>{alive=false;void supabase.removeChannel(channel);};},[userId]);
 const links=[
  {key:"overview",label:isSeller?"Overview":"Home",href:"/account",icon:LayoutDashboard},
  ...(isSeller?[{key:"products" as const,label:"Products",href:"/sell/listings",icon:ListChecks}]:[]),
  ...(isSeller?[{key:"giveaways" as const,label:"Giveaways",href:"/sell/giveaways",icon:Gift}]:[]),
  {key:"messages",label:"Messages",href:"/account/messages",icon:MessageCircle},
  {key:"transactions",label:"Transactions",href:"/account/transactions",icon:ReceiptText},
  {key:"deliveries",label:"My deliveries",href:"/account/deliveries",icon:Truck},
 ];
 const moreLinks=[
  ...(!isSeller?[{label:"Explore marketplace",href:"/search",icon:PackagePlus},{label:"Saved items",href:"/account/saved",icon:Bookmark}]:[]),
  {label:"EduSoko Wallet",href:"/account/wallet",icon:WalletCards},\n  {label:"Transactions",href:"/account/transactions",icon:ReceiptText},
  {label:"My deliveries",href:"/account/deliveries",icon:Truck},
  {label:"Notifications",href:"/account/notifications",icon:Bell},
  {label:"My giveaway requests",href:"/account/giveaways",icon:Gift},
  {label:"Seller profile",href:"/sell/onboarding",icon:Store},
  {label:"Settings",href:"/account/settings",icon:Settings2},
  ...(isSeller?[{label:"Marketplace",href:"/search",icon:PackagePlus}]:[]),
 ];
 return <>
  <header className="seller-workspace-header">
   <BrandLogo className="seller-brand-lockup"/>
   <nav className="seller-desktop-nav" aria-label="Seller workspace">
    {links.filter(link=>isSeller||link.key==="overview"||link.key==="messages"||link.key==="transactions"||link.key==="deliveries").map(link=>{const Icon=link.icon;return <Link key={link.key} href={link.href} className={active===link.key?"is-active":""}><Icon size={16}/>{link.label}{link.key==="messages"&&unreadMessages>0&&<span className="seller-nav-unread">{unreadMessages>99?"99+":unreadMessages}</span>}</Link>;})}
   </nav>
   <div className="seller-header-tools">
    <Link href="/account/wallet" className={active==="wallet"?"seller-header-wallet is-active":"seller-header-wallet"} aria-label="EduSoko Wallet"><WalletCards size={17}/><span>{walletBalance===null?"Wallet":"KSh "+walletBalance.toLocaleString("en-KE")}</span></Link>\n    <NotificationCenter userId={userId}/>
    <Link href="/account/settings" className={pathname.startsWith("/account/settings")?"seller-header-profile is-active":"seller-header-profile"} aria-label="Settings"><UserRound size={17}/></Link><SignOutButton/>
   </div>
  </header>
  <nav className="seller-mobile-nav" aria-label="Seller navigation">
   <Link href="/account" className={active==="overview"?"is-active":""}><LayoutDashboard/><span>Home</span></Link>
   {isSeller?<Link href="/sell/listings" className={active==="products"?"is-active":""}><ListChecks/><span>Products</span></Link>:<Link href="/search" className={pathname.startsWith("/search")?"is-active":""}><PackagePlus/><span>Explore</span></Link>}
   {isSeller?<Link href="/sell/new" className="seller-mobile-add"><span><PackagePlus/></span><small>Add</small></Link>:<Link href="/account/giveaways" className={pathname==="/account/giveaways"?"is-active":""}><Gift/><span>Requests</span></Link>}
   <Link href="/account/messages" className={active==="messages"?"is-active":""}><MessageCircle/><span>Messages</span>{unreadMessages>0&&<i className="seller-mobile-unread">{unreadMessages>9?"9+":unreadMessages}</i>}</Link>
   <button type="button" className={moreOpen||moreLinks.some(item=>pathname===item.href)?"is-active":""} aria-expanded={moreOpen} onClick={()=>setMoreOpen(value=>!value)}><span className="seller-mobile-more-icon">{moreOpen?<X/>:<Menu/>}</span><span>More</span></button>
  </nav>
  {moreOpen&&<><button className="seller-mobile-more-backdrop" aria-label="Close more navigation" onClick={()=>setMoreOpen(false)}/><section className="seller-mobile-more-sheet" aria-label="More seller navigation"><div className="seller-mobile-more-heading"><div><b>More</b><small>{isSeller?"Account, giving and support":"Purchases, requests and account"}</small></div><button type="button" onClick={()=>setMoreOpen(false)} aria-label="Close menu"><X size={18}/></button></div><div className="seller-mobile-more-links">{moreLinks.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} onClick={()=>setMoreOpen(false)} className={(pathname===item.href||(item.href==="/account/transactions"&&pathname.startsWith("/account/transactions/")))?"is-active":""}><Icon size={18}/><span>{item.label}</span></Link>;})}</div><div className="seller-mobile-more-signout"><SignOutButton/></div></section></>}
 </>;
}