export type TripDirection = "outbound" | "return";

export interface FlightSegment {
  flightNumber: string;
  airline: string;
  fromAirport: string;
  fromCity: string;
  toAirport: string;
  toCity: string;
  departureAt: string;
  arrivalAt: string;
  terminal?: string;
  aircraft?: string;
  duration?: string;
  status?: string;
  direction?: TripDirection;
  pnr?: string;
  /** Layover after this segment (before the next flight) */
  layoverDuration?: string;
  layoverAirport?: string;
  layoverCity?: string;
  layoverTerminal?: string;
  layoverType?: "connection" | "plane_change" | "technical";
  layoverNote?: string;
  departureTerminal?: string;
  /** Per-passenger seats for this leg (round-trip / multi-stop can differ by segment). */
  seats?: Array<{ passengerIndex: number; seat: string }>;
  /** Multi-city: the next segment is a stop on the same city sector. */
  connectionAfter?: boolean;
}

export interface VisaApplicant {
  title?: string;
  firstName: string;
  lastName?: string;
  passportNumber?: string;
  dateOfBirth?: string;
  nationality?: string;
}

export interface ActivityTicket {
  guestName?: string;
  type: "Adult" | "Child" | "Infant";
  scanCode?: string;
}

export type PaxType = "adult" | "child" | "infant";
export type MealPreference = "veg" | "nonveg" | "none";

export interface FlightPassenger {
  title: string;
  firstName: string;
  lastName?: string;
  gender: string;
  paxType?: PaxType;
  ticketNumber?: string;
  seat?: string;
  meal?: MealPreference;
  handBaggage?: string;
  checkInBaggage?: string;
  /** Per-passenger airline base fare for invoice breakup (INR). Adults and children. */
  baseFare?: number;
  /** Optional outbound share when round-trip uses two different PNRs. */
  outboundBaseFare?: number;
  /** Optional return share when round-trip uses two different PNRs. */
  returnBaseFare?: number;
  /** Seat selection charge (INR) when a seat is assigned. */
  seatCharge?: number;
  /** Meal charge (INR) when meal preference is veg/non-veg. */
  mealCharge?: number;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
  wheelchairAssistance?: boolean;
  dateOfBirth?: string;
  passportNumber?: string;
  passportIssuingCountry?: string;
  passportIssueDate?: string;
  passportExpiryDate?: string;
}

export interface HotelGuest {
  name: string;
  type: "adult" | "child";
  /** 1-based room number when guests are split by room */
  roomNumber?: number;
}

/** Per-room occupancy + guest names for multi-room hotel vouchers */
export interface HotelRoom {
  roomNumber: number;
  adultsCount: number;
  childrenCount: number;
  guests: HotelGuest[];
}

export interface BusPassenger {
  name: string;
  seat: string;
  gender?: string;
}

export interface BusSeat {
  seatNumber: string;
  type?: string;
}
