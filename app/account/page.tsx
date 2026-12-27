import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bookmark, Package, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/sign-out-button";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const supabase = await createClient();
  if (!supabase) {
    return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const displayName = user.user_metadata?.full_name || user.email?.split("@")[0] || "Member";

  return <main className="account-page"><header className="account-header"><Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link><SignOutButton/></header><section className="account-content"><span className="account-kicker">YOUR EDU SOKO SPACE</span><div className="account-welcome"><div><h1>Hello, {displayName}.</h1><p>Your account is ready. Choose what you would like to do next.</p></div><span className="account-avatar"><UserRound size={25}/></span></div><div className="account-actions"><Link href="/search" className="account-action"><span><Bookmark size={20}/></span><div><b>Explore the marketplace</b><small>Find school essentials listed by the community.</small></div><ArrowRight size={17}/></Link><Link href="/sell" className="account-action"><span><Package size={20}/></span><div><b>Start selling</b><small>Prepare to list items you no longer need.</small></div><ArrowRight size={17}/></Link></div><p className="account-email">Signed in as <strong>{user.email}</strong></p></section></main>;
}
