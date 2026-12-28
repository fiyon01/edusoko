import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SellerOnboardingForm from "@/components/seller-onboarding-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Start selling on EduSoko",
  description: "Create a simple seller profile and list an item on EduSoko.",
};

export default async function SellOnboardingPage() {
  const supabase = await createClient();
  if (!supabase) {
    return <main className="account-page"><div className="account-card"><h1>Seller setup is almost ready</h1><p>Connect the Supabase project to activate seller profiles.</p></div></main>;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/sell/onboarding");

  const [{ data: profile }, { data: seller }, { data: requests }, { data: identityRows }] = await Promise.all([
    supabase.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle(),
    supabase.from("seller_profiles").select("display_name,seller_type,public_location,bio,pickup_available,delivery_available,store_enabled,store_name,store_description,status").eq("user_id", user.id).maybeSingle(),
    supabase.from("verification_requests").select("verification_type,status").eq("user_id", user.id).order("submitted_at", { ascending: false }).limit(5),
    supabase.rpc("get_my_seller_identity_status"),
  ]);

  return <SellerOnboardingForm
    userId={user.id}
    email={user.email ?? ""}
    emailVerified={Boolean(user.email_confirmed_at)}
    initialData={{
      fullName: profile?.full_name || user.user_metadata?.full_name || "",
      phone: profile?.phone || "",
      displayName: seller?.display_name || "",
      sellerType: seller?.seller_type || "individual",
      location: seller?.public_location || "",
      bio: seller?.bio || "",
      pickup: seller?.pickup_available ?? true,
      delivery: seller?.delivery_available ?? false,
      storeEnabled: seller?.store_enabled ?? false,
      storeName: seller?.store_name || "",
      storeDescription: seller?.store_description || "",
      status: seller?.status || "draft",
      verificationStatus: requests?.[0]?.status || "not_requested",
      identityStatus: identityRows?.[0]?.status || "not_submitted",
      identityLastFour: identityRows?.[0]?.last_four || "",
    }}
  />;
}
