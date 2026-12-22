"use client";

import { useRef } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { mealLabel } from "@/lib/package-proposal";
import { newId, type MealInclusion, type NexusItineraryState, type PackageProposalDay } from "@/lib/trip-plan-itinerary";

async function fileToProposalImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1600;
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that image");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}

function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="overflow-hidden rounded-lg border bg-muted/30">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-40 w-full object-cover" />
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No image yet
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          <ImagePlus className="mr-2 h-4 w-4" />
          {value ? "Replace image" : "Upload image"}
        </Button>
        {value ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            Remove
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void fileToProposalImage(file).then(onChange);
        }}
      />
    </div>
  );
}

function MealSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: MealInclusion;
  onChange: (value: MealInclusion) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Select value={value} onValueChange={(next) => onChange(next as MealInclusion)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="INCLUDED">Included</SelectItem>
          <SelectItem value="NOT_INCLUDED">Not Included</SelectItem>
          <SelectItem value="HIDDEN">Hide</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function PackageProposalEditor({
  itinerary,
  travelDate,
  title,
  onTitleChange,
  onChange,
}: {
  itinerary: NexusItineraryState;
  travelDate: string;
  title: string;
  onTitleChange: (title: string) => void;
  onChange: (itinerary: NexusItineraryState) => void;
}) {
  const proposal = itinerary.proposal;

  const patchProposal = (patch: Partial<typeof proposal>) => {
    onChange({ ...itinerary, proposal: { ...proposal, ...patch } });
  };

  const patchDay = (dayNumber: number, patch: Partial<PackageProposalDay>) => {
    patchProposal({
      days: proposal.days.map((day) => (day.dayNumber === dayNumber ? { ...day, ...patch } : day)),
    });
  };

  const dayDate = (dayNumber: number) => {
    if (!travelDate) return "";
    const date = new Date(travelDate);
    date.setDate(date.getDate() + dayNumber - 1);
    return date.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border">
        <div
          className="relative min-h-[280px] bg-slate-900 bg-cover bg-center p-6 text-white"
          style={proposal.coverImage ? { backgroundImage: `linear-gradient(to top, rgba(0,0,0,.72), rgba(0,0,0,.15)), url(${proposal.coverImage})` } : undefined}
        >
          <p className="text-xs uppercase tracking-[0.2em] text-white/80">Cover page</p>
          <h2 className="mt-16 text-3xl font-semibold">{title || "Trip title"}</h2>
          <p className="mt-2 text-sm">Reference Number: {proposal.referenceNumber || "—"}</p>
          <p className="mt-4 text-sm">{proposal.destinationLabel || "Destination"}</p>
          <p className="text-sm">
            {travelDate || "Travel date"} · {proposal.days.length ? `${Math.max(0, proposal.days.length - 1)} nights/${proposal.days.length} days` : "Duration"}
          </p>
          <p className="mt-6 text-sm">
            Specially prepared by {proposal.preparedByName || "Advisor"} 
          </p>
        </div>
      </section>

      <section className="grid gap-4 rounded-xl border p-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Label>Trip title</Label>
          <Input value={title} onChange={(e) => onTitleChange(e.target.value)} placeholder="Trip to Phu Quoc" />
        </div>
        <div>
          <Label>Reference Number</Label>
          <Input
            value={proposal.referenceNumber}
            onChange={(e) => patchProposal({ referenceNumber: e.target.value })}
            placeholder="9065460"
          />
        </div>
        <div>
          <Label>Destination label</Label>
          <Input
            value={proposal.destinationLabel}
            onChange={(e) => patchProposal({ destinationLabel: e.target.value })}
            placeholder="Phu Quoc 3N"
          />
        </div>
        <div>
          <Label>Child ages</Label>
          <Input
            value={proposal.childAges}
            onChange={(e) => patchProposal({ childAges: e.target.value })}
            placeholder="11y"
          />
        </div>
        <div>
          <Label>Specially prepared for</Label>
          <Input
            value={proposal.preparedFor}
            onChange={(e) => patchProposal({ preparedFor: e.target.value })}
          />
        </div>
        <div>
          <Label>Specially prepared by</Label>
          <Input
            value={proposal.preparedByName}
            onChange={(e) => patchProposal({ preparedByName: e.target.value })}
            placeholder="Advisor name"
          />
        </div>
        <div>
          <Label>Advisor phone</Label>
          <Input
            value={proposal.preparedByPhone}
            onChange={(e) => patchProposal({ preparedByPhone: e.target.value })}
          />
        </div>
        <div>
          <Label>Advisor email</Label>
          <Input
            value={proposal.preparedByEmail}
            onChange={(e) => patchProposal({ preparedByEmail: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <Label>Preliminary proposal note</Label>
          <Textarea
            rows={5}
            value={proposal.disclaimer}
            onChange={(e) => patchProposal({ disclaimer: e.target.value })}
          />
        </div>
        <ImageField label="Cover image" value={proposal.coverImage} onChange={(coverImage) => patchProposal({ coverImage })} />
        <ImageField label="Intro page image" value={proposal.introImage} onChange={(introImage) => patchProposal({ introImage })} />
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold">Day pages</h3>
          <p className="text-sm text-muted-foreground">
            Each day becomes its own proposal page, with the narrative, notes, services, meals, and an optional image.
          </p>
        </div>
        {proposal.days.map((day) => (
          <div key={day.dayNumber} className="space-y-3 rounded-xl border p-4">
            <div className="rounded-md bg-[#0b3a6e] px-3 py-2 text-sm font-semibold text-white">
              Day {day.dayNumber}
              {dayDate(day.dayNumber) ? ` - ${dayDate(day.dayNumber)}` : ""}
            </div>
            <div>
              <Label>Day title</Label>
              <Input
                value={day.title}
                onChange={(e) => patchDay(day.dayNumber, { title: e.target.value })}
                placeholder="Arrival at Phu Quoc - Transfer to Hotel"
              />
            </div>
            <div>
              <Label>Day description</Label>
              <Textarea
                rows={4}
                value={day.narrative}
                onChange={(e) => patchDay(day.dayNumber, { narrative: e.target.value })}
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Label>Flight line</Label>
                <Input
                  value={day.flightLine}
                  onChange={(e) => patchDay(day.dayNumber, { flightLine: e.target.value })}
                  placeholder="9G-702 - Flight arriving at 02:35 PM"
                />
              </div>
              <div>
                <Label>Overnight stay</Label>
                <Input
                  value={day.overnightHotel}
                  onChange={(e) => patchDay(day.dayNumber, { overnightHotel: e.target.value })}
                  placeholder="SOL by Meliá Phu Quoc"
                />
              </div>
            </div>
            <div>
              <Label>Warning</Label>
              <Input
                value={day.warning}
                onChange={(e) => patchDay(day.dayNumber, { warning: e.target.value })}
                placeholder="Departure information is missing"
              />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea
                rows={2}
                value={day.notes}
                onChange={(e) => patchDay(day.dayNumber, { notes: e.target.value })}
              />
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <MealSelect label="Breakfast" value={day.breakfast} onChange={(breakfast) => patchDay(day.dayNumber, { breakfast })} />
              <MealSelect label="Lunch" value={day.lunch} onChange={(lunch) => patchDay(day.dayNumber, { lunch })} />
              <MealSelect label="Dinner" value={day.dinner} onChange={(dinner) => patchDay(day.dayNumber, { dinner })} />
            </div>
            <p className="text-xs text-muted-foreground">
              Meals on the PDF: Breakfast {mealLabel(day.breakfast) || "hidden"}, Lunch {mealLabel(day.lunch) || "hidden"}, Dinner {mealLabel(day.dinner) || "hidden"}.
            </p>
            <ImageField
              label="Day image"
              value={day.image}
              onChange={(image) => patchDay(day.dayNumber, { image })}
            />
            <div className="rounded-md bg-muted/40 p-3 text-sm">
              <p className="mb-1 font-medium">Services shown on this day</p>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                {itinerary.transfers
                  .filter((transfer) => (transfer.dayNumber || 1) === day.dayNumber && transfer.title)
                  .map((transfer) => (
                    <li key={transfer.id}>
                      Transfer · {transfer.title}
                      {transfer.badge ? ` · ${transfer.badge}` : ""}
                      {transfer.bags ? ` · ${transfer.bags}` : ""}
                    </li>
                  ))}
                {itinerary.activities
                  .filter((activity) => activity.dayNumber === day.dayNumber && activity.title)
                  .map((activity) => (
                    <li key={activity.id}>
                      Activity · {activity.title}
                      {activity.tag ? ` · ${activity.tag}` : ""}
                    </li>
                  ))}
                {itinerary.hotels
                  .filter((hotel) => hotel.hotelName && day.overnightHotel === hotel.hotelName)
                  .map((hotel) => (
                    <li key={hotel.id}>
                      Hotel · {hotel.hotelName}
                      {hotel.starRating ? ` (${hotel.starRating} star)` : ""}
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Terms and Conditions</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              patchProposal({
                termsSections: [...proposal.termsSections, { id: newId(), title: "", body: "" }],
              })
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            Add section
          </Button>
        </div>
        {proposal.termsSections.map((section) => (
          <div key={section.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex gap-2">
              <Input
                value={section.title}
                placeholder="Section title"
                onChange={(e) =>
                  patchProposal({
                    termsSections: proposal.termsSections.map((item) =>
                      item.id === section.id ? { ...item, title: e.target.value } : item
                    ),
                  })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  patchProposal({
                    termsSections: proposal.termsSections.filter((item) => item.id !== section.id),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Textarea
              rows={4}
              value={section.body}
              placeholder="One point per line"
              onChange={(e) =>
                patchProposal({
                  termsSections: proposal.termsSections.map((item) =>
                    item.id === section.id ? { ...item, body: e.target.value } : item
                  ),
                })
              }
            />
          </div>
        ))}
      </section>
    </div>
  );
}
