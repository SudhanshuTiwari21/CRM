import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAuthDisabled } from "@/lib/auth-bypass";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { BRAND_STORAGE_KEY } from "@/lib/branding";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  if (isAuthDisabled()) {
    const params = await searchParams;
    const callback = params.callbackUrl || "";
    if (callback.startsWith("/tr/") || callback === "/tr") redirect("/tr/dashboard");
    const cookieBrand = (await cookies()).get(BRAND_STORAGE_KEY)?.value;
    redirect(cookieBrand === "techrecoil" ? "/tr/dashboard" : "/btr/dashboard");
  }
  return <LoginForm />;
}
