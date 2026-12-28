import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Start selling | EduSoko" };

export default async function SellPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?next=/sell");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/sell");
  if (!user.email_confirmed_at) redirect("/sell/onboarding");

  const { data: seller } = await supabase
    .from("seller_profiles")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (seller?.status === "approved") redirect("/sell/new");
  redirect("/sell/onboarding");
}
