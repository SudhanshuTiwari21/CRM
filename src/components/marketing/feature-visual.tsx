const shots: Record<string, { src: string; alt: string }> = {
  bookings: { src: "/product/bookings.png", alt: "Agency booking list with flight, visa, PNR status, and payment amount" },
  packages: { src: "/product/trip-plan.png", alt: "Day-by-day trip plan editor used to build a package quote" },
  invoices: { src: "/product/invoices.png", alt: "Invoice list generated from agency bookings" },
  support: { src: "/photos/woman-texting.jpg", alt: "Customer waiting on a phone for a reply from the agency" },
  whatsapp: { src: "/product/booking-detail.png", alt: "Booking record with actions to resend email and WhatsApp" },
  roles: { src: "/photos/office-team.jpg", alt: "Agency team working the same desk together" },
  isolation: { src: "/product/login-tr.png", alt: "A separate agency login with its own name and colour" },
};

export function FeatureVisual({ kind }: { kind: string }) {
  const shot = shots[kind] || shots.bookings;
  return (
    <div className="overflow-hidden bg-[#07141d]">
      <img src={shot.src} alt={shot.alt} className="block h-56 w-full object-cover object-top" />
    </div>
  );
}
