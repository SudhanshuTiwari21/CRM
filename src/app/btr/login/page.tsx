import { redirect } from "next/navigation";

export default async function BookToRoamLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const callback = params.callbackUrl || "/btr/dashboard";
  redirect(`/login?callbackUrl=${encodeURIComponent(callback)}`);
}
