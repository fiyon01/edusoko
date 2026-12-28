import type { Metadata } from "next";
import { Suspense } from "react";
import ForgotPasswordForm from "@/components/forgot-password-form";
export const metadata:Metadata={title:"Forgot password",description:"Recover access to your EduSoko account."};
export default function ForgotPasswordPage(){return <Suspense fallback={<main className="auth-loading">Loading account recovery…</main>}><ForgotPasswordForm/></Suspense>}
