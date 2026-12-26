import Link from "next/link";
import { PricingCards } from "@/components/marketing/pricing-cards";

const pains = [
  {
    photo: "/photos/map-planning.jpg",
    alt: "Passport, map, and laptop spread across a desk while a trip is being planned",
    title: "The booking is in three places",
    copy: "The flight is in one chat. The hotel is in a sheet. The visa date lives in someone's head. When the customer calls, the consultant starts searching instead of answering.",
  },
  {
    photo: "/photos/woman-texting.jpg",
    alt: "A customer checking her phone while waiting for a reply",
    title: "The customer is waiting, and nobody owns the reply",
    copy: "They ask for the ticket, the visa update, or the refund status. The message sits in a personal WhatsApp, a shared Gmail, or an unread inbox.",
  },
  {
    photo: "/photos/boarding.jpg",
    alt: "Passengers boarding an aircraft at sunset",
    title: "The PNR and the money do not match the promise",
    copy: "A file can look confirmed while the airline PNR is still missing, the invoice is unpaid, or the ticket was never actually sent.",
  },
  {
    photo: "/photos/office-team.jpg",
    alt: "A small team working around one table",
    title: "The team cannot see the same file",
    copy: "One consultant booked it. Another answered the customer. Accounts is asking who collected the payment. Nobody wants a shared login, and nobody wants another brand's data mixed in.",
  },
];

export default function VoyndraHomePage() {
  return (
    <>
      <section className="relative min-h-[78vh] overflow-hidden bg-[#07141d] text-white">
        <img src="/photos/airport.jpg" alt="Aircraft at the gate while passengers board" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07141d]/92 via-[#07141d]/62 to-[#07141d]/28" />
        <div className="relative mx-auto grid max-w-6xl items-end gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <p className="text-sm font-medium text-[#E0B15A]">For travel agency owners</p>
            <h1 className="mt-4 max-w-xl text-4xl font-semibold leading-[1.05] sm:text-6xl">
              The customer asked for the ticket. The file is still in a chat.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-white/78 sm:text-lg">
              Voyndra puts the booking, the PNR, the invoice, the refund, and the customer reply on one desk. Your staff sign in under your agency name. The first month is free.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/signup" className="v-btn px-5 py-3 text-sm">
                Start 1 month free
              </Link>
              <Link href="/contact" className="v-btn-ghost px-5 py-3 text-sm">
                Show me the desk
              </Link>
            </div>
          </div>
          <img
            src="/photos/passport-tickets.jpg"
            alt="Passport and boarding passes resting on a laptop"
            className="h-[28rem] w-full rounded-2xl object-cover shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
          />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="v-kicker">The day you already know</p>
        <h2 className="mt-3 max-w-3xl text-4xl font-semibold">These are the jobs that break a travel desk</h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[#0C2230]/70">
          Most agencies do not need another dashboard. They need the morning queue to stop depending on memory, personal phones, and whoever last opened the spreadsheet.
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {pains.map((pain) => (
            <article key={pain.title} className="overflow-hidden rounded-2xl bg-white shadow-[0_16px_40px_rgba(7,20,29,0.06)]">
              <img src={pain.photo} alt={pain.alt} className="h-56 w-full object-cover" />
              <div className="p-6">
                <h3 className="text-2xl font-semibold">{pain.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#0C2230]/70">{pain.copy}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="v-kicker">What changes on the desk</p>
          <h2 className="mt-3 max-w-3xl text-4xl font-semibold">One file for the trip, from quote to ticket</h2>
          <div className="mt-10 grid items-center gap-8 lg:grid-cols-2">
            <div>
              <h3 className="text-2xl font-semibold">See which files still need a PNR</h3>
              <p className="mt-3 text-sm leading-6 text-[#0C2230]/70">
                The consultant opens the file, adds the final airline PNR, and resends the ticket without asking the group chat.
              </p>
            </div>
            <img src="/photos/boarding.jpg" alt="Passengers walking to the aircraft for boarding" className="h-72 w-full rounded-2xl object-cover" />
          </div>
          <div className="mt-12 grid items-center gap-8 lg:grid-cols-2">
            <img src="/photos/wing.jpg" alt="Aircraft wing above the clouds at sunset" className="h-72 w-full rounded-2xl object-cover" />
            <div>
              <h3 className="text-2xl font-semibold">The itinerary stays on the booking</h3>
              <p className="mt-3 text-sm leading-6 text-[#0C2230]/70">
                Route, flight number, and travel time sit with the customer file. The same record is what the ticket, the invoice, and the later support reply refer back to.
              </p>
            </div>
          </div>
          <div className="mt-12 grid items-center gap-8 lg:grid-cols-2">
            <div>
              <h3 className="text-2xl font-semibold">The package quote is not a separate document hunt</h3>
              <p className="mt-3 text-sm leading-6 text-[#0C2230]/70">
                Stays, day plans, and the proposal stay attached to the lead. The consultant builds the trip once, then sends it, instead of rebuilding the PDF from old chats.
              </p>
            </div>
            <img src="/photos/santorini.jpg" alt="White houses and blue domes above the sea in Santorini" className="h-72 w-full rounded-2xl object-cover" />
          </div>
          <div className="mt-12 grid items-center gap-8 lg:grid-cols-2">
            <img src="/photos/agency-desk.jpg" alt="A quiet travel desk with a world map on the wall" className="h-72 w-full rounded-2xl object-cover" />
            <div>
              <h3 className="text-2xl font-semibold">Accounts can see what was billed</h3>
              <p className="mt-3 text-sm leading-6 text-[#0C2230]/70">
                Invoices come off the booking, so the person chasing payment is not reconstructing the sale from a WhatsApp screenshot.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
        <img src="/photos/traveler.jpg" alt="Traveler walking through an airport with a suitcase" className="h-80 w-full rounded-2xl object-cover" />
        <div>
          <p className="v-kicker">After the sale</p>
          <h2 className="mt-3 text-4xl font-semibold">The trip is not finished when the ticket is issued</h2>
          <p className="mt-4 text-sm leading-7 text-[#0C2230]/70">
            Flights move. Visas wait. Customers write back. A cancellation starts a refund that takes days. Voyndra keeps those follow-ups on the agency desk, and the customer hears from the agency number and mailbox, not from a consultant's personal phone.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-[#0C2230]/80">
            <li>Support email becomes a ticket the team can answer.</li>
            <li>Cancellation and refund stages stay in one queue.</li>
            <li>WhatsApp updates go out from the agency's own number, when that number is connected.</li>
          </ul>
        </div>
      </section>

      <section className="bg-[#07141d] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="v-kicker">Your name, not ours</p>
          <h2 className="mt-3 max-w-3xl text-4xl font-semibold">The customer should see the agency they booked with</h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70">
            Each agency gets its own login, logo, data, mailbox, and WhatsApp settings. One agency cannot open another agency's customers or bookings.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <img src="/photos/windows.jpg" alt="London at dusk, one of the trips an agency sells" className="h-64 w-full rounded-2xl object-cover" />
            <img src="/photos/consult.jpg" alt="Consultant speaking with a client across a desk" className="h-64 w-full rounded-2xl object-cover" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid items-end gap-4 md:grid-cols-[1fr_auto]">
          <div>
            <p className="v-kicker">Pricing</p>
            <h2 className="mt-3 max-w-2xl text-4xl font-semibold">Choose the desk that matches the pain you have today</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#0C2230]/70">
              Starter is for getting bookings, invoices, and support out of chats. Agency adds WhatsApp from your number and flight tracking. Scale is for a larger team and private partner bids. India pays in rupees. Outside India, the USD prices stay as they are.
            </p>
          </div>
          <Link href="/compare" className="text-sm font-semibold text-[#0E8A80]">
            Compare plans
          </Link>
        </div>
        <div className="mt-8">
          <PricingCards />
        </div>
      </section>

      <section className="relative overflow-hidden">
        <img src="/photos/consult.jpg" alt="Consultant speaking with a client across a desk" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[#07141d]/78" />
        <div className="relative mx-auto max-w-6xl px-4 py-20 text-white sm:px-6">
          <h2 className="max-w-2xl text-4xl font-semibold">Try it on your own agency for a month</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/75">
            Send the agency name and the plan you want. Voyndra reviews the request, then the owner sets up the logo, login, mailbox, and invoice details before the desk goes live.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/signup" className="v-btn px-5 py-3 text-sm">Start 1 month free</Link>
            <Link href="/contact" className="v-btn-ghost px-5 py-3 text-sm">Book a demo</Link>
          </div>
        </div>
      </section>
    </>
  );
}
