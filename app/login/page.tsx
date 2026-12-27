import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth-form";

export const metadata: Metadata = { title: "Log in", description: "Log in to your EduSoko account." };

export default function LoginPage() {
  return <Suspense fallback={<main className="auth-loading">Loading sign in…</main>}><AuthForm mode="login"/></Suspense>;
}
