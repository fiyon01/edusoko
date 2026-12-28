import { notFound,redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SellerListingEditForm from "@/components/seller-listing-edit-form";
export const metadata={title:"Edit product | EduSoko"};
export default async function EditSellerListingPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)notFound();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/sell/listings");
 const {data:item}=await supabase.from("listings").select("id,seller_id,title,description,category,item_variant,condition,listing_type,price_kes,negotiable,item_location,status").eq("id",id).eq("seller_id",user.id).maybeSingle();
 if(!item||!["active","reserved","unavailable"].includes(item.status||"active"))notFound();
 return <SellerListingEditForm item={{id:item.id,title:item.title,description:item.description,category:item.category,itemVariant:item.item_variant||"",condition:item.condition,listingType:item.listing_type,price:item.price_kes,negotiable:item.negotiable,location:item.item_location}}/>;
}
