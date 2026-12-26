import { redirect } from "next/navigation";
import { isAuthDisabled } from "@/lib/auth-bypass";
import { LoginForm } from "@/app/(auth)/login/login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  if (isAuthDisabled()) redirect("/btr/dashboard");
  return <LoginForm />;
}
