export function PageHero({
  eyebrow,
  title,
  summary,
}: {
  eyebrow: string;
  title: string;
  summary: string;
}) {
  return (
    <section className="relative overflow-hidden bg-[#07141d] text-white">
      <div className="pointer-events-none absolute -right-16 top-0 h-64 w-64 rounded-full bg-[#1EC8B8]/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-10 h-40 w-40 rounded-full bg-[#E0B15A]/10 blur-3xl" />
      <svg className="pointer-events-none absolute right-0 top-6 hidden h-40 w-[42%] opacity-70 lg:block" viewBox="0 0 420 160" aria-hidden="true">
        <path className="v-route" d="M20 110 C90 40, 160 130, 240 70 S340 30, 400 90" fill="none" stroke="#1EC8B8" strokeWidth="2" />
        <circle cx="48" cy="96" r="5" fill="#E0B15A" />
        <circle cx="210" cy="88" r="5" fill="#1EC8B8" />
        <circle cx="372" cy="78" r="5" fill="#E0B15A" />
      </svg>
      <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-16 sm:px-6">
        <p className="v-kicker">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-white/65">{summary}</p>
      </div>
    </section>
  );
}
