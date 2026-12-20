import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { BRAND_STORAGE_KEY } from "@/lib/branding";

export default async function LoginPage() {
  const jar = await cookies();
  const slug = jar.get(BRAND_STORAGE_KEY)?.value === "techrecoil" ? "tr" : "btr";
  redirect(`/${slug}/login`);
}
