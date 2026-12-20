import { z } from "zod";

export const createFlightWatchSchema = z.object({
  customerName: z.string().min(1, "Customer name is required"),
  customerEmail: z.string().email("Valid customer email is required").or(z.literal("")),
  customerPhone: z.string().optional().nullable(),
  passengerName: z.string().optional().nullable(),
  pnr: z.string().optional().nullable(),
  airline: z.string().optional().nullable(),
  flightNumber: z.string().min(1, "Flight number is required"),
  departureDate: z.string().min(1, "Departure date is required"),
  origin: z.string().optional().nullable(),
  destination: z.string().optional().nullable(),
  /** Preview only — skip creating FlightByte subscription */
  dryRunLookup: z.boolean().optional(),
});

export type CreateFlightWatchInput = z.infer<typeof createFlightWatchSchema>;
