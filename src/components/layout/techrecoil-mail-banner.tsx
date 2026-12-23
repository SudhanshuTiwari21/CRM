import Link from "next/link";
import { getActiveBrandId } from "@/lib/brand-context";
import { getSmtpConfig } from "@/lib/smtp-config";

export async function TechRecoilMailBanner() {
  const brandId = await getActiveBrandId();
  if (brandId !== "techrecoil") return null;

  const smtp = await getSmtpConfig("techrecoil");
  if (smtp.configured && smtp.passwordSaved) return null;

  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      TechRecoil must send mail from its own Gmail. Save the TechRecoil Gmail address and app password in{" "}
      <Link href="/settings" className="font-medium underline">
        Settings
      </Link>{" "}
      before booking emails, support replies, and sign-in codes can be sent.
    </div>
  );
}
