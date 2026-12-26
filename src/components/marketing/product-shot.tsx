export function ProductShot({
  src,
  alt,
  caption,
}: {
  src: string;
  alt: string;
  caption?: string;
}) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-[#0C2230]/10 bg-white shadow-[0_24px_60px_rgba(7,20,29,0.12)]">
      <img src={src} alt={alt} className="block h-auto w-full" />
      {caption ? <figcaption className="border-t border-[#0C2230]/8 px-4 py-3 text-sm text-[#0C2230]/65">{caption}</figcaption> : null}
    </figure>
  );
}
