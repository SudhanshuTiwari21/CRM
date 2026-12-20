import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAuthDisabled } from "@/lib/auth-bypass";
import { LoginForm } from "@/app/(auth)/login/login-form";

export default function TechRecoilLoginPage() {
  if (isAuthDisabled()) redirect("/tr/dashboard");
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <LoginForm brandSlug="tr" />
    </Suspense>
  );
}
