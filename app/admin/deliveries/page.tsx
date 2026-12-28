import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminDeliveryQueue from "@/components/admin-delivery-queue";

export const metadata = { title: "Delivery coordination | EduSoko Admin" };

export default async function AdminDeliveryPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_app_admin");
  if (adminError || !isAdmin) redirect("/account");
  const { data: requests, error } = await supabase.from("delivery_requests")
    .select("id,transaction_id,buyer_id,seller_id,status,quote_kes,quote_payer,quote_note,created_at,quoted_at,buyer_quote_accepted_at,seller_quote_accepted_at")
    .not("status", "in", '("cancelled","quote_declined")')
    .order("created_at", { ascending: false }).limit(100);
  if (error) return <main className="admin-review-page"><div className="admin-review-wrap"><h1>Delivery queue unavailable</h1><p>Apply the optional delivery migration, then refresh.</p></div></main>;
  const ids = (requests || []).map(row => row.id);
  const userIds = [...new Set((requests || []).flatMap(row => [row.buyer_id, row.seller_id]))];
  const [{ data: locations }, { data: profiles }] = await Promise.all([
    ids.length ? supabase.from("delivery_locations").select("delivery_request_id,location_type,address_label,landmark,latitude,longitude").in("delivery_request_id", ids) : Promise.resolve({ data: [] }),
    userIds.length ? supabase.from("profiles").select("id,full_name").in("id", userIds) : Promise.resolve({ data: [] }),
  ]);
  const names = new Map((profiles || []).map(row => [row.id, row.full_name || "EduSoko member"]));
  return <main className="admin-review-page"><div className="admin-review-wrap">
    <div className="admin-review-heading"><span>MARKETPLACE OPERATIONS · NAIROBI PILOT</span><h1>Delivery coordination</h1><p>Review optional delivery requests, inspect private pickup and destination details, and enter manual quotes. No rider is assigned in this phase.</p></div>
    <AdminDeliveryQueue initialRows={(requests || []).map(row => ({ ...row, buyer_name: names.get(row.buyer_id) || "EduSoko member", seller_name: names.get(row.seller_id) || "EduSoko member", locations: (locations || []).filter(location => location.delivery_request_id === row.id) }))}/>
  </div></main>;
}
