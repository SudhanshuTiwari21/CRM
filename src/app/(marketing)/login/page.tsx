import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAuthDisabled } from "@/lib/auth-bypass";
import { LoginForm } from "@/app/(auth)/login/login-form";

export const metadata = { title: "Login" };

export default function LoginPage() {
  if (isAuthDisabled()) redirect("/btr/dashboard");
  return (
    <Suspense fallback={<div className="px-4 py-16 text-center text-sm text-[#0C2230]/60">Loading sign in...</div>}>
      <LoginForm />
    </Suspense>
  );
}
