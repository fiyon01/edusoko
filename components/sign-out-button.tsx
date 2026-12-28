"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton({ redirectTo = "/login" }: { redirectTo?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    await supabase.auth.signOut();
    router.replace(redirectTo);
    router.refresh();
  }

  return <button className="account-signout" onClick={signOut} disabled={busy}><LogOut size={16}/>{busy ? "Signing out…" : "Sign out"}</button>;
}
