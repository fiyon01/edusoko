import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminVerificationWorkspace from "@/components/admin-verification-workspace";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Trust & verification · Admin" };

export default async function AdminVerificationsPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_app_admin");
  if (adminError || !isAdmin) redirect("/account");

  const [{ data: requests, error: requestsError }, { data: sellers, error: sellersError }, { data: identityRecords, error: identityError }] = await Promise.all([
    supabase.from("verification_requests")
      .select("id,user_id,verification_type,status,applicant_note,submitted_at")
      .eq("status", "pending")
      .order("submitted_at", { ascending: true }),
    supabase.from("seller_profiles")
      .select("user_id,display_name,seller_type,public_location,bio,created_at")
      .eq("status", "pending_review")
      .order("created_at", { ascending: true }),
    supabase.from("seller_identity_records")
      .select("user_id,last_four,status,submitted_at")
      .eq("status", "pending")
      .order("submitted_at", { ascending: true }),
  ]);

  if (requestsError || sellersError || identityError) {
    return <main className="admin-review-page"><AdminWorkspaceNav active="verification"/><div className="admin-review-wrap"><h1>Review workspace unavailable</h1><p>Could not load the review queue. Check the Supabase migration and admin permissions.</p></div></main>;
  }

  const userIds = [...new Set([...(requests ?? []).map((request) => request.user_id), ...(identityRecords ?? []).map((record) => record.user_id)])];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id,full_name,phone").in("id", userIds)
    : { data: [] as { id: string; full_name: string; phone: string | null }[] };
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

  const requestItems = (requests ?? []).map((request) => {
    const profile = profileById.get(request.user_id);
    return {
      ...request,
      applicant_name: profile?.full_name || "EduSoko member",
      phone: profile?.phone || "",
    };
  });

  return <main className="admin-review-page"><AdminWorkspaceNav active="verification"/><AdminVerificationWorkspace
    adminId={user.id}
    initialRequests={requestItems}
    initialSellers={sellers ?? []}
    initialIdentityRecords={(identityRecords ?? []).map((record) => ({ ...record, applicant_name: profileById.get(record.user_id)?.full_name || "EduSoko member" }))}
  /></main>;
}
