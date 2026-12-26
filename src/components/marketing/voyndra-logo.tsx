import Link from "next/link";

export function VoyndraMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0C2230" />
      <path d="M18 18.5C22.2 30.2 27.4 40.4 32 46.5" stroke="#E0B15A" strokeWidth="4.2" strokeLinecap="round" fill="none" />
      <path d="M46 18.5C41.8 30.2 36.6 40.4 32 46.5" stroke="#1EC8B8" strokeWidth="4.2" strokeLinecap="round" fill="none" />
      <path d="M22.5 33.5C26.2 36.8 29.2 39.2 32 41.2C34.8 39.2 37.8 36.8 41.5 33.5" stroke="#EEF4F6" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.85" />
      <circle cx="32" cy="47.2" r="3.4" fill="#E0B15A" />
    </svg>
  );
}

export function VoyndraLogo({
  href = "/",
  light = false,
}: {
  href?: string;
  light?: boolean;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-3" aria-label="Voyndra home">
      <VoyndraMark />
      <span className={`text-[1.35rem] font-semibold tracking-[-0.04em] ${light ? "text-white" : "text-[#0C2230]"}`}>
        Voyndra
      </span>
    </Link>
  );
}
