export const VISA_CASE_STATUS_OPTIONS = [
  { value: "DOCUMENTS_PENDING", label: "Documents pending" },
  { value: "DOCUMENTS_RECEIVED", label: "Documents received" },
  { value: "APPOINTMENT_SCHEDULED", label: "Appointment scheduled" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "UNDER_PROCESS", label: "Under process" },
  { value: "ADDITIONAL_DOCUMENTS", label: "Additional documents" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "PASSPORT_RETURNED", label: "Passport returned" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

export type VisaCaseStatus = (typeof VISA_CASE_STATUS_OPTIONS)[number]["value"];

export type VisaTrackingEvent = {
  status: string;
  note: string | null;
  at: string;
};

export function isVisaCaseStatus(value: string): value is VisaCaseStatus {
  return VISA_CASE_STATUS_OPTIONS.some((option) => option.value === value);
}

export function visaCaseStatusLabel(status?: string | null) {
  return VISA_CASE_STATUS_OPTIONS.find((option) => option.value === status)?.label || "Documents pending";
}

export function normalizeVisaCaseStatus(status?: string | null): VisaCaseStatus {
  return status && isVisaCaseStatus(status) ? status : "DOCUMENTS_PENDING";
}

export function normalizeTrackingUrl(value?: string | null) {
  const url = value?.trim() || "";
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("Tracking link must start with http:// or https://");
  }
  return url;
}

export function parseVisaTrackingHistory(value: unknown): VisaTrackingEvent[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      status: typeof item.status === "string" ? item.status : "DOCUMENTS_PENDING",
      note: typeof item.note === "string" && item.note.trim() ? item.note : null,
      at: typeof item.at === "string" ? item.at : "",
    }))
    .filter((item) => item.at);
}

type VisaTrackingInput = {
  trackingEnabled?: boolean;
  caseStatus?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  trackingNote?: string | null;
};

type VisaTrackingCurrent = {
  trackingEnabled: boolean;
  caseStatus: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  trackingUpdatedAt: Date | null;
  trackingHistory: unknown;
};

export function visaTrackingCreateData(input: VisaTrackingInput) {
  const trackingEnabled = Boolean(input.trackingEnabled);
  if (!trackingEnabled) {
    return {
      trackingEnabled: false,
      caseStatus: "DOCUMENTS_PENDING",
      trackingNumber: null,
      trackingUrl: null,
      trackingUpdatedAt: null,
      trackingHistory: [] as VisaTrackingEvent[],
    };
  }

  const caseStatus = normalizeVisaCaseStatus(input.caseStatus);
  const now = new Date();
  return {
    trackingEnabled: true,
    caseStatus,
    trackingNumber: input.trackingNumber?.trim() || null,
    trackingUrl: normalizeTrackingUrl(input.trackingUrl),
    trackingUpdatedAt: now,
    trackingHistory: [
      {
        status: caseStatus,
        note: input.trackingNote?.trim() || "Tracking started",
        at: now.toISOString(),
      },
    ] satisfies VisaTrackingEvent[],
  };
}

export function visaTrackingUpdateData(current: VisaTrackingCurrent, input: VisaTrackingInput) {
  const trackingEnabled = input.trackingEnabled ?? current.trackingEnabled;
  const caseStatus = normalizeVisaCaseStatus(input.caseStatus ?? current.caseStatus);
  const trackingNumber =
    input.trackingNumber !== undefined ? input.trackingNumber?.trim() || null : current.trackingNumber;
  const trackingUrl =
    input.trackingUrl !== undefined ? normalizeTrackingUrl(input.trackingUrl) : current.trackingUrl;
  const note = input.trackingNote?.trim() || "";
  const history = parseVisaTrackingHistory(current.trackingHistory);
  const statusChanged = caseStatus !== current.caseStatus;
  const numberChanged = trackingNumber !== (current.trackingNumber || null);
  const urlChanged = trackingUrl !== (current.trackingUrl || null);
  const turnedOn = trackingEnabled && !current.trackingEnabled;
  const turnedOff = !trackingEnabled && current.trackingEnabled;

  let nextHistory = history;
  let trackingUpdatedAt = current.trackingUpdatedAt;

  if (turnedOn || turnedOff || (trackingEnabled && (statusChanged || Boolean(note) || numberChanged || urlChanged))) {
    const at = new Date();
    const details = [
      statusChanged ? `Status updated to ${visaCaseStatusLabel(caseStatus)}` : null,
      numberChanged ? "Tracking number updated" : null,
      urlChanged ? "Tracking link updated" : null,
    ].filter(Boolean);
    nextHistory = [
      ...history,
      {
        status: caseStatus,
        note:
          note ||
          (turnedOn ? "Tracking started" : turnedOff ? "Tracking turned off" : details.join(". ") || null),
        at: at.toISOString(),
      },
    ];
    trackingUpdatedAt = at;
  }

  return {
    trackingEnabled,
    caseStatus,
    trackingNumber,
    trackingUrl,
    trackingUpdatedAt,
    trackingHistory: nextHistory,
  };
}
