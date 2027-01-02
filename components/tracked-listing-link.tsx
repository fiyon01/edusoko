"use client";
import Link from "next/link";
import type {ReactNode} from "react";
import {createClient} from "@/lib/supabase/client";
export default function TrackedListingLink({href,listingId,className,children, ...props}:{href:string;listingId:string;className?:string;children:ReactNode;onClick?:()=>void; "aria-label"?:string; id?:string; role?:string; "aria-selected"?:boolean; onMouseEnter?:()=>void; target?:"_blank"|"_self"; rel?:string}){
 function track(){const db=createClient();if(db)void db.rpc("record_listing_interaction",{p_listing_id:listingId,p_event_type:"click"});}
 return <Link href={href} className={className} onClick={track} {...props}>{children}</Link>;
}