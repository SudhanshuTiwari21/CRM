"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseApiResponse } from "@/lib/parse-api-response";
import {
  CountryMultiSelect,
  type CountryChoice,
} from "@/components/dmcs/country-multi-select";

const emptyForm = {
  name: "",
  operationsEmail: "",
  salesPerson: "",
  emails: ["", "", ""] as [string, string, string],
  countries: [] as CountryChoice[],
  notes: "",
};

export function AddDmcDialog({
  variant = "default",
  size = "sm",
  defaultCountry,
}: {
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  defaultCountry?: CountryChoice | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  function openDialog() {
    setForm({
      ...emptyForm,
      countries: defaultCountry ? [defaultCountry] : [],
    });
    setOpen(true);
  }

  function setEmailAt(index: 0 | 1 | 2, value: string) {
    setForm((f) => {
      const emails = [...f.emails] as [string, string, string];
      emails[index] = value;
      return { ...f, emails };
    });
  }

  async function save() {
    if (!form.name.trim() || form.name.trim().length < 2) {
      toast.error("DMC name is required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.operationsEmail.trim())) {
      toast.error("Valid DMC operations email is required");
      return;
    }
    if (!form.countries.length) {
      toast.error("Select at least one country");
      return;
    }

    const extraEmails = form.emails.map((e) => e.trim()).filter(Boolean);
    for (const e of extraEmails) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
        toast.error(`Invalid email: ${e}`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/crm/dmcs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: form.name.trim(),
          operationsEmail: form.operationsEmail.trim(),
          salesPerson: form.salesPerson.trim() || undefined,
          emails: form.emails.map((e) => e.trim()),
          countries: form.countries.map((c) => ({ code: c.code, name: c.name })),
          notes: form.notes.trim() || undefined,
        }),
      });
      const { ok, error } = await parseApiResponse(res);
      if (!ok) throw new Error(error || "Failed to create DMC");

      toast.success("DMC created");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create DMC");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={openDialog}>
        <Plus className="mr-2 h-4 w-4" />
        Add DMC
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add DMC</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="dmc-name">DMC name</Label>
              <Input
                id="dmc-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Desert Trails Tourism"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dmc-ops-email">DMC operations email</Label>
              <Input
                id="dmc-ops-email"
                type="email"
                value={form.operationsEmail}
                onChange={(e) =>
                  setForm((f) => ({ ...f, operationsEmail: e.target.value }))
                }
                placeholder="operations@dmc.example"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dmc-sales">Contact sales person (optional)</Label>
              <Input
                id="dmc-sales"
                value={form.salesPerson}
                onChange={(e) =>
                  setForm((f) => ({ ...f, salesPerson: e.target.value }))
                }
                placeholder="Name of sales contact"
              />
            </div>

            <div className="space-y-2">
              <Label>Additional emails (optional)</Label>
              {form.emails.map((email, i) => (
                <Input
                  key={i}
                  type="email"
                  value={email}
                  onChange={(e) => setEmailAt(i as 0 | 1 | 2, e.target.value)}
                  placeholder={`Email ${i + 1}`}
                />
              ))}
            </div>

            <div className="space-y-2">
              <Label>Countries they offer</Label>
              <CountryMultiSelect
                value={form.countries}
                onChange={(countries) => setForm((f) => ({ ...f, countries }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dmc-notes">Notes (optional)</Label>
              <Textarea
                id="dmc-notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={3}
                placeholder="Internal notes…"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={save} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save DMC"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
