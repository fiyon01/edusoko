import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Administrator sign in | EduSoko",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<main className="auth-loading">Loading administrator sign in…</main>}>
      <AuthForm mode="login" adminMode />
    </Suspense>
  );
}
