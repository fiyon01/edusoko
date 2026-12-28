import type { Metadata } from "next";
import { Suspense } from "react";
import ResetPasswordForm from "@/components/reset-password-form";
export const metadata:Metadata={title:"Reset password",description:"Set a new password for your EduSoko account."};
export default function ResetPasswordPage(){return <Suspense fallback={<main className="auth-loading">Loading password reset…</main>}><ResetPasswordForm/></Suspense>}
