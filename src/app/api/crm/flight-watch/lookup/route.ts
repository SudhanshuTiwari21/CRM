import { auth } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { z } from "zod";
import { lookupFlightForWatch } from "@/lib/services/flight-watch.service";

const lookupSchema = z.object({
  airline: z.string().optional().nullable(),
  flightNumber: z.string().min(1, "Flight number is required"),
  departureDate: z.string().min(1, "Departure date is required"),
  origin: z.string().optional().nullable(),
  destination: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const body = lookupSchema.parse(await request.json());
    const result = await lookupFlightForWatch({
      ...body,
      customerName: "Preview",
      customerEmail: "preview@example.com",
    });

    return jsonOk({
      carrier: result.identity.carrier,
      flightNumber: result.identity.flightNumber,
      date: result.date,
      flightKey: result.flight.flightKey,
      status: result.flight.status,
      departure: result.flight.departure,
      arrival: result.flight.arrival,
      carrierName: result.flight.carrier?.name,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
