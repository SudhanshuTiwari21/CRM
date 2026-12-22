"use client";

import type { UseFormReturn } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ACTIVITY_DEFAULT_TERMS,
  ACTIVITY_TICKET_TYPES,
  ACTIVITY_TRANSFER_OPTIONS,
} from "@/lib/constants";
import type { WizardForm } from "@/components/booking/offline-booking-wizard";

const GUEST_TITLES = ["Mr", "Mrs", "Ms", "Miss", "Master"];

interface ActivityBookingFieldsProps {
  form: UseFormReturn<WizardForm>;
  ticketFields: { id: string }[];
  appendTicket: (value: { guestName?: string; type: "Adult" | "Child" | "Infant"; scanCode?: string }) => void;
  removeTicket: (index: number) => void;
}

export function ActivityBookingFields({
  form,
  ticketFields,
  appendTicket,
  removeTicket,
}: ActivityBookingFieldsProps) {
  const guestTitle = form.watch("guestTitle") || "Mr";
  const leadGuest = [guestTitle, form.watch("guestName")].filter(Boolean).join(" ");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label>Activity Name *</Label>
        <Input {...form.register("activityName")} placeholder="View the Palm -Non Prime New" />
      </div>
      <div className="space-y-2">
        <Label>Booking Reference</Label>
        <Input {...form.register("bookingReference")} placeholder="AGT470092212260010" />
      </div>
      <div className="space-y-2">
        <Label>Travel Date *</Label>
        <Input {...form.register("travelDate")} type="date" />
      </div>
      <div className="space-y-2">
        <Label>Guest Title</Label>
        <Select
          value={guestTitle}
          onValueChange={(v) => form.setValue("guestTitle", v, { shouldDirty: true })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GUEST_TITLES.map((title) => (
              <SelectItem key={title} value={title}>
                {title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Guest Name *</Label>
        <Input {...form.register("guestName")} placeholder="ASHISH CHAUDHARY" />
      </div>
      <div className="space-y-2">
        <Label>Transfer Type *</Label>
        <Select
          value={form.watch("transferType") || "Without Transfers"}
          onValueChange={(v) => form.setValue("transferType", v, { shouldDirty: true })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTIVITY_TRANSFER_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Valid Till</Label>
        <Input {...form.register("validTill")} type="date" />
      </div>
      <div className="space-y-2">
        <Label>Duration (Approximately)</Label>
        <Input {...form.register("duration")} placeholder="10:00 hours (Approx)" />
      </div>
      <div className="space-y-2">
        <Label>Timings</Label>
        <Input
          {...form.register("timings")}
          placeholder="non prime - 09:00 AM to 03:00 PM & 7:00 PM"
        />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label>How to get here</Label>
        <Textarea
          {...form.register("venueAddress")}
          rows={3}
          placeholder="Palm Jumeirah Rd, The Palm Tower, 52ed Floor - نخلة جميرا - دبي - United Arab Emirates"
        />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label>Open in Google Maps</Label>
        <Input
          {...form.register("mapsUrl")}
          placeholder="https://www.google.com/maps/search/?api=1&query=..."
        />
        <p className="text-xs text-muted-foreground">
          Leave blank to open Google Maps from the venue address.
        </p>
      </div>

      <div className="space-y-3 sm:col-span-2">
        <div className="flex items-center justify-between">
          <Label>Ticket Details *</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              appendTicket({ guestName: leadGuest, type: "Adult", scanCode: "" })
            }
          >
            <Plus className="mr-2 h-4 w-4" /> Add Ticket
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Place Image against the scanner</p>
        {ticketFields.map((field, index) => (
          <div key={field.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_140px_1fr_auto]">
            <div className="space-y-2">
              <Label>Guest Name</Label>
              <Input
                {...form.register(`activityTickets.${index}.guestName`)}
                placeholder={leadGuest || "Guest name"}
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={form.watch(`activityTickets.${index}.type`) || "Adult"}
                onValueChange={(v) =>
                  form.setValue(`activityTickets.${index}.type`, v as "Adult" | "Child" | "Infant", {
                    shouldDirty: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_TICKET_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Scan Code</Label>
              <Input
                {...form.register(`activityTickets.${index}.scanCode`)}
                placeholder="101E2EVE4H44ER"
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={ticketFields.length <= 1}
                onClick={() => removeTicket(index)}
                aria-label="Remove ticket"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label>Terms and Conditions for Tickets</Label>
        <Textarea
          {...form.register("terms")}
          rows={6}
          placeholder={ACTIVITY_DEFAULT_TERMS}
        />
      </div>
    </div>
  );
}
