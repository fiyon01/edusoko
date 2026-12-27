import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth-form";

export const metadata: Metadata = { title: "Create an account", description: "Join the EduSoko learning essentials marketplace." };

export default function SignupPage() {
  return <Suspense fallback={<main className="auth-loading">Loading sign up…</main>}><AuthForm mode="signup"/></Suspense>;
}
