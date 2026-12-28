import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
import AdminSellerDirectory, { type AdminSeller } from "@/components/admin-seller-directory";

export const metadata = { title: "Seller directory | EduSoko Admin" };

export default async function AdminSellersPage() {
  const db = await createClient();
  if (!db) redirect("/login");
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: isAdmin, error: adminError } = await db.rpc("is_app_admin");
  if (adminError || !isAdmin) redirect("/account");

  const sellers: {
    user_id: string;
    display_name: string | null;
    seller_type: string | null;
    public_location: string | null;
    status: string | null;
    created_at: string;
    store_enabled: boolean | null;
    store_name: string | null;
    public_slug: string | null;
  }[] = [];
  let start = 0;
  let loadError: string | null = null;
  while (true) {
    const { data, error } = await db
      .from("seller_profiles")
      .select("user_id,display_name,seller_type,public_location,status,created_at,store_enabled,store_name,public_slug")
      .order("created_at", { ascending: false })
      .range(start, start + 499);
    if (error) {
      loadError = error.message;
      break;
    }
    sellers.push(...(data ?? []));
    if (!data || data.length < 500) break;
    start += 500;
  }

  if (loadError) {
    return <main className="admin-review-page"><AdminWorkspaceNav active="sellers" /><div className="admin-review-wrap"><h1>Seller directory unavailable</h1><p>We could not load seller profiles. Please refresh or check the database connection.</p><small>{loadError}</small></div></main>;
  }

  const ids = sellers.map((seller) => seller.user_id);
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id,full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name || "EduSoko member"]));

  const rows: AdminSeller[] = sellers.map((seller) => ({
    user_id: seller.user_id,
    display_name: seller.display_name || names.get(seller.user_id) || "Unnamed seller",
    account_name: names.get(seller.user_id) || "EduSoko member",
    seller_type: seller.seller_type || "individual",
    public_location: seller.public_location || "",
    status: seller.status || "draft",
    created_at: seller.created_at,
    store_enabled: Boolean(seller.store_enabled),
    store_name: seller.store_name || "",
    public_slug: seller.public_slug || "",
  }));

  return <main className="admin-review-page"><AdminWorkspaceNav active="sellers" /><div className="admin-sellers-page-wrap">
    <div className="admin-sellers-heading"><span>MARKETPLACE MEMBERS</span><h1>Seller directory</h1><p>Every account that has started seller setup, whether they have opened a store, completed their profile or are still getting started.</p></div>
    <AdminSellerDirectory initialSellers={rows} />
  </div></main>;
}
