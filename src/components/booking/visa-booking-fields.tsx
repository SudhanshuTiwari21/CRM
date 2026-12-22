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
  VISA_ENTRY_OPTIONS,
  VISA_PROCESSING_OPTIONS,
  VISA_TYPE_OPTIONS,
} from "@/lib/constants";
import { VISA_CASE_STATUS_OPTIONS } from "@/lib/visa-tracking";
import { FormSettingToggle } from "@/components/booking/edit-form-section";
import type { WizardForm } from "@/components/booking/offline-booking-wizard";

interface VisaBookingFieldsProps {
  form: UseFormReturn<WizardForm>;
  applicantFields: { id: string }[];
  appendApplicant: (value: {
    title?: string;
    firstName: string;
    lastName?: string;
    passportNumber?: string;
    dateOfBirth?: string;
    nationality?: string;
  }) => void;
  removeApplicant: (index: number) => void;
}

export function VisaBookingFields({
  form,
  applicantFields,
  appendApplicant,
  removeApplicant,
}: VisaBookingFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>Destination Country *</Label>
        <Input {...form.register("destinationCountry")} placeholder="United Arab Emirates" />
      </div>
      <div className="space-y-2">
        <Label>Nationality</Label>
        <Input {...form.register("visaNationality")} placeholder="Indian" />
      </div>
      <div className="space-y-2">
        <Label>Visa Type</Label>
        <Select
          value={form.watch("visaType") || "TOURIST"}
          onValueChange={(v) => form.setValue("visaType", v, { shouldDirty: true })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VISA_TYPE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Entry Type</Label>
        <Select
          value={form.watch("entryType") || "SINGLE"}
          onValueChange={(v) => form.setValue("entryType", v, { shouldDirty: true })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VISA_ENTRY_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Processing</Label>
        <Select
          value={form.watch("processingType") || "NORMAL"}
          onValueChange={(v) => form.setValue("processingType", v, { shouldDirty: true })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VISA_PROCESSING_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Stay Duration</Label>
        <Input {...form.register("stayDuration")} placeholder="30 days" />
      </div>
      <div className="space-y-2">
        <Label>Travel From</Label>
        <Input {...form.register("travelFrom")} type="date" />
      </div>
      <div className="space-y-2">
        <Label>Travel To</Label>
        <Input {...form.register("travelTo")} type="date" />
      </div>
      <div className="space-y-2">
        <Label>Appointment Date</Label>
        <Input {...form.register("appointmentDate")} type="date" />
      </div>
      <div className="space-y-2">
        <Label>Application / Reference No.</Label>
        <Input {...form.register("applicationRef")} placeholder="Optional" />
      </div>
      <div className="space-y-2">
        <Label>Visa Number</Label>
        <Input {...form.register("visaNumber")} placeholder="If already issued" />
      </div>

      <div className="space-y-3 sm:col-span-2">
        <div className="flex items-center justify-between">
          <Label>Applicants *</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              appendApplicant({
                title: "Mr",
                firstName: "",
                lastName: "",
                passportNumber: "",
                dateOfBirth: "",
                nationality: form.getValues("visaNationality") || "Indian",
              })
            }
          >
            <Plus className="mr-2 h-4 w-4" /> Add Applicant
          </Button>
        </div>
        {applicantFields.map((field, i) => (
          <div key={field.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-6">
            <Input {...form.register(`visaApplicants.${i}.title`)} placeholder="Title" />
            <Input {...form.register(`visaApplicants.${i}.firstName`)} placeholder="First name" />
            <Input {...form.register(`visaApplicants.${i}.lastName`)} placeholder="Last name" />
            <Input {...form.register(`visaApplicants.${i}.passportNumber`)} placeholder="Passport no." />
            <Input {...form.register(`visaApplicants.${i}.dateOfBirth`)} type="date" />
            <div className="flex gap-2">
              <Input {...form.register(`visaApplicants.${i}.nationality`)} placeholder="Nationality" />
              {applicantFields.length > 1 && (
                <Button type="button" variant="ghost" size="icon" onClick={() => removeApplicant(i)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3 sm:col-span-2">
        <FormSettingToggle
          label="Track this visa case"
          description="Optional. Record the application stage, tracking number, and status updates."
          checked={Boolean(form.watch("trackingEnabled"))}
          onCheckedChange={(checked) => form.setValue("trackingEnabled", checked, { shouldDirty: true })}
        />
        {form.watch("trackingEnabled") ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Case status</Label>
              <Select
                value={form.watch("caseStatus") || "DOCUMENTS_PENDING"}
                onValueChange={(v) => form.setValue("caseStatus", v, { shouldDirty: true })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VISA_CASE_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tracking number</Label>
              <Input {...form.register("trackingNumber")} placeholder="Embassy or VAC tracking no." />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Tracking link</Label>
              <Input {...form.register("trackingUrl")} placeholder="https://" />
              {form.formState.errors.trackingUrl?.message ? (
                <p className="text-xs text-destructive">{String(form.formState.errors.trackingUrl.message)}</p>
              ) : null}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Tracking note</Label>
              <Textarea {...form.register("trackingNote")} rows={2} placeholder="Documents received, appointment booked..." />
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label>Remarks</Label>
        <Textarea {...form.register("visaRemarks")} rows={3} placeholder="Documents pending, embassy notes..." />
      </div>
    </div>
  );
}
