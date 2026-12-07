import fs from "fs/promises";
import path from "path";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/db";
import { getAgencySettings, getActiveDbBrand } from "@/lib/brand-context";
import { brandFromCompanyName } from "@/lib/branding";
import { getBookingCustomerContact } from "@/lib/cash-customer";
import { brandedPdfName } from "@/lib/document-filenames";
import { getPdfLogoDataUri } from "@/lib/pdf-logo";
import { getStorageDir } from "@/lib/services/document.service";
import { logActivity } from "@/lib/services/activity.service";
import {
  CombinedInvoicePDF,
  type CombinedInvoiceEntry,
} from "@/templates/pdf/combined-invoice";
import type { FlightPassenger, FlightSegment } from "@/types/booking";

export async function generateCombinedInvoice(bookingIds: string[], userId?: string) {
  const uniqueIds = [...new Set(bookingIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length < 2) {
    throw new Error("Select at least 2 bookings to combine into one invoice");
  }

  const brandId = await getActiveDbBrand();
  const bookings = await prisma.booking.findMany({
    where: { id: { in: uniqueIds }, brandId },
    include: {
      customer: true,
      flightBooking: true,
      hotelBooking: true,
      payments: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (bookings.length !== uniqueIds.length) {
    throw new Error("One or more bookings were not found for this brand");
  }

  const customerIds = new Set(bookings.map((b) => b.customerId));
  if (customerIds.size > 1) {
    throw new Error("Combined invoice requires all bookings to belong to the same customer");
  }

  const agency = await getAgencySettings();
  if (!agency) throw new Error("Agency settings not found");

  const entries: CombinedInvoiceEntry[] = bookings.map((booking) => {
    const customerContact = getBookingCustomerContact(booking);
    const customerForDocs = { ...booking.customer, ...customerContact };
    return {
      booking,
      customer: customerForDocs,
      payments: booking.payments,
      flight: booking.flightBooking,
      hotel: booking.hotelBooking,
      segments: booking.flightBooking
        ? (booking.flightBooking.segments as unknown as FlightSegment[])
        : [],
      passengers: booking.flightBooking
        ? (booking.flightBooking.passengers as unknown as FlightPassenger[])
        : [],
    };
  });

  const primary = bookings[0];
  const refsSlug = bookings.map((b) => b.publicRef.replace(/^FB-/, "")).join("+");
  const invoiceNo = `${agency.invoicePrefix}-COMBINED-${refsSlug.slice(0, 48)}`;
  const logoSrc = await getPdfLogoDataUri(agency.companyName);
  const fileBrand = brandFromCompanyName(agency.companyName);

  const buffer = await renderToBuffer(
    CombinedInvoicePDF({
      agency,
      entries,
      logoSrc,
      invoiceNo,
    })
  );

  const storageDir = getStorageDir();
  await fs.mkdir(storageDir, { recursive: true });
  const fileName = brandedPdfName(`COMBINED-${refsSlug}`, "invoice", fileBrand);
  const storagePath = path.join(storageDir, fileName);
  await fs.writeFile(storagePath, buffer);

  const existing = await prisma.document.findFirst({
    where: { bookingId: primary.id, type: "COMBINED_INVOICE" },
  });

  let document;
  if (existing) {
    if (existing.storagePath !== storagePath) {
      try {
        await fs.unlink(existing.storagePath);
      } catch {
        // previous file may already be missing
      }
    }
    document = await prisma.document.update({
      where: { id: existing.id },
      data: {
        fileName,
        storagePath,
        generatedAt: new Date(),
      },
    });
  } else {
    document = await prisma.document.create({
      data: {
        bookingId: primary.id,
        type: "COMBINED_INVOICE",
        fileName,
        storagePath,
      },
    });
  }

  await logActivity({
    bookingId: primary.id,
    userId,
    action: "COMBINED_INVOICE_GENERATED",
    details: {
      bookingIds: bookings.map((b) => b.id),
      publicRefs: bookings.map((b) => b.publicRef),
      documentId: document.id,
      fileName,
    },
  });

  return {
    document,
    invoiceNo,
    bookingIds: bookings.map((b) => b.id),
    publicRefs: bookings.map((b) => b.publicRef),
    primaryBookingId: primary.id,
  };
}
