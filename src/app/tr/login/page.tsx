import { redirect } from "next/navigation";

export default async function TechRecoilLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const callback = params.callbackUrl ? `?callbackUrl=${encodeURIComponent(params.callbackUrl)}` : "";
  redirect(`/login${callback}`);
}
