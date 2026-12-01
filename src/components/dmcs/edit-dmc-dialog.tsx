"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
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
import { dmcEmailsForForm } from "@/lib/validators/dmc";
import {
  CountryMultiSelect,
  type CountryChoice,
} from "@/components/dmcs/country-multi-select";

type DmcEditData = {
  id: string;
  name: string;
  operationsEmail: string;
  salesPerson: string | null;
  emails: string[];
  countries: string[];
  countryCodes: string[];
  notes: string | null;
};

export function EditDmcDialog({ dmc }: { dmc: DmcEditData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const initialEmails = dmcEmailsForForm(dmc);
  const [form, setForm] = useState({
    name: dmc.name,
    operationsEmail: dmc.operationsEmail,
    salesPerson: dmc.salesPerson || "",
    emails: [initialEmails[0], initialEmails[1], initialEmails[2]] as [
      string,
      string,
      string,
    ],
    countries: dmc.countryCodes.map((code, i) => ({
      code,
      name: dmc.countries[i] || code,
    })) as CountryChoice[],
    notes: dmc.notes || "",
  });

  function openDialog() {
    const emails = dmcEmailsForForm(dmc);
    setForm({
      name: dmc.name,
      operationsEmail: dmc.operationsEmail,
      salesPerson: dmc.salesPerson || "",
      emails: [emails[0], emails[1], emails[2]],
      countries: dmc.countryCodes.map((code, i) => ({
        code,
        name: dmc.countries[i] || code,
      })),
      notes: dmc.notes || "",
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
      toast.error("Valid operations email is required");
      return;
    }
    if (!form.countries.length) {
      toast.error("Select at least one country");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/crm/dmcs/${dmc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: form.name.trim(),
          operationsEmail: form.operationsEmail.trim(),
          salesPerson: form.salesPerson.trim() || null,
          emails: form.emails.map((e) => e.trim()),
          countries: form.countries.map((c) => ({ code: c.code, name: c.name })),
          notes: form.notes.trim() || null,
        }),
      });
      const { ok, error } = await parseApiResponse(res);
      if (!ok) throw new Error(error || "Failed to update DMC");
      toast.success("DMC updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update DMC");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete DMC "${dmc.name}"?`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/crm/dmcs/${dmc.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const { ok, error } = await parseApiResponse(res);
      if (!ok) throw new Error(error || "Failed to delete DMC");
      toast.success("DMC deleted");
      setOpen(false);
      router.push("/dmcs");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete DMC");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={openDialog}>
        <Pencil className="mr-2 h-3.5 w-3.5" />
        Edit
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit DMC</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>DMC name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>DMC operations email</Label>
              <Input
                type="email"
                value={form.operationsEmail}
                onChange={(e) =>
                  setForm((f) => ({ ...f, operationsEmail: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Contact sales person (optional)</Label>
              <Input
                value={form.salesPerson}
                onChange={(e) =>
                  setForm((f) => ({ ...f, salesPerson: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Additional emails</Label>
              {form.emails.map((email, i) => (
                <Input
                  key={i}
                  type="email"
                  value={email}
                  onChange={(e) => setEmailAt(i as 0 | 1 | 2, e.target.value)}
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
              <Label>Notes</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="destructive"
              onClick={remove}
              disabled={saving || deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={save} disabled={saving || deleting}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
