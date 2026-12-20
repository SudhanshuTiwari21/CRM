"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseApiResponse } from "@/lib/parse-api-response";
import { CUSTOMER_TITLE_OPTIONS } from "@/lib/constants/flight";
import type { CustomerEditFieldValues } from "@/components/booking/customer-edit-fields";

export type EditLedgerMode = "EXISTING" | "NEW";
export type EditLedgerBillTo = "INDIVIDUAL" | "COMPANY";

export interface EditLedgerSelection {
  mode?: EditLedgerMode;
  customerId?: string;
  billTo: EditLedgerBillTo;
  contactPerson: string;
}

interface CustomerBranchOption {
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  isPrimary: boolean;
}

interface CustomerOption {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  pan: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  type: string;
  branches?: CustomerBranchOption[];
}

function splitCustomerName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  const titles = CUSTOMER_TITLE_OPTIONS.map((option) => option.value);
  if (parts.length > 1 && titles.includes(parts[0] as (typeof titles)[number])) {
    return { title: parts[0], name: parts.slice(1).join(" ") };
  }
  return { title: "Mr", name: fullName };
}

export function customerFieldsFromOption(customer: CustomerOption): CustomerEditFieldValues & { gstin?: string } {
  const { title, name } = splitCustomerName(customer.name);
  const branches = customer.branches || [];
  const primary = branches.find((branch) => branch.isPrimary) || branches[0];
  return {
    title: customer.type === "BUSINESS" ? undefined : title,
    name: customer.type === "BUSINESS" ? customer.name : name,
    phone: customer.phone,
    email: customer.email || "",
    pan: customer.pan || "",
    gstin: primary?.gstin || customer.gstin || "",
    address: primary?.address || customer.address || "",
    city: primary?.city || customer.city || "",
    state: primary?.state || customer.state || "",
    pincode: primary?.pincode || customer.pincode || "",
  };
}

export function EditLedgerCustomerPicker({
  selection,
  onSelectionChange,
  onCustomerPicked,
}: {
  selection: EditLedgerSelection;
  onSelectionChange: (next: EditLedgerSelection) => void;
  onCustomerPicked: (fields: CustomerEditFieldValues, customer: { id: string; gstin?: string; type: string }) => void;
}) {
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchCustomers = useCallback(async (query: string) => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "30", page: "1" });
    if (query.trim()) params.set("search", query.trim());
    const res = await fetch(`/api/crm/customers?${params}`);
    const { ok, data } = await parseApiResponse(res);
    setOptions(ok ? ((data.customers as CustomerOption[]) || []) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (selection.mode === "EXISTING") fetchCustomers(search);
  }, [selection.mode, search, fetchCustomers]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onSelectionChange({ ...selection, mode: "EXISTING" })}
          className={`rounded-lg border px-3 py-1.5 text-sm ${
            selection.mode === "EXISTING" ? "border-primary bg-primary/10 text-primary" : "border-border"
          }`}
        >
          Select Customer
        </button>
        <button
          type="button"
          onClick={() =>
            onSelectionChange({
              ...selection,
              mode: "NEW",
              customerId: undefined,
              billTo: selection.billTo || "INDIVIDUAL",
            })
          }
          className={`rounded-lg border px-3 py-1.5 text-sm ${
            selection.mode === "NEW" ? "border-primary bg-primary/10 text-primary" : "border-border"
          }`}
        >
          Create New Ledger
        </button>
      </div>

      {selection.mode === "NEW" && (
        <div className="space-y-2">
          <Label>Ledger Type</Label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelectionChange({ ...selection, billTo: "INDIVIDUAL" })}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                selection.billTo === "INDIVIDUAL"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              }`}
            >
              Individual
            </button>
            <button
              type="button"
              onClick={() => onSelectionChange({ ...selection, billTo: "COMPANY" })}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                selection.billTo === "COMPANY"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              }`}
            >
              Company
            </button>
          </div>
          {selection.billTo === "COMPANY" && (
            <div className="space-y-2">
              <Label>Contact Person *</Label>
              <Input
                value={selection.contactPerson}
                onChange={(event) => onSelectionChange({ ...selection, contactPerson: event.target.value })}
                placeholder="Primary contact at the company"
              />
            </div>
          )}
        </div>
      )}

      {selection.mode === "EXISTING" && (
        <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
          <Label>Choose existing customer</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search by name, phone, email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {loading ? (
            <div className="flex justify-center py-4 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {options.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">No customers found</p>
              ) : (
                options.map((customer) => (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      const fields = customerFieldsFromOption(customer);
                      onSelectionChange({ ...selection, mode: "EXISTING", customerId: customer.id });
                      onCustomerPicked(fields, {
                        id: customer.id,
                        gstin: fields.gstin,
                        type: customer.type,
                      });
                    }}
                    className={`flex w-full items-start justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${
                      selection.customerId === customer.id ? "border-primary bg-primary/5" : ""
                    }`}
                  >
                    <div>
                      <p className="font-medium">{customer.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {customer.phone}
                        {customer.email ? ` • ${customer.email}` : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {customer.type === "BUSINESS" ? "B2B" : "Individual"}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ledgerSelectionPayload(selection: EditLedgerSelection) {
  if (!selection.mode) return {};
  if (selection.mode === "EXISTING" && !selection.customerId) {
    throw new Error("Select a customer");
  }
  if (selection.mode === "NEW" && selection.billTo === "COMPANY" && !selection.contactPerson.trim()) {
    throw new Error("Contact person is required for a company ledger");
  }
  return {
    ledgerMode: selection.mode,
    customerId: selection.mode === "EXISTING" ? selection.customerId : undefined,
    ledgerBillTo: selection.mode === "NEW" ? selection.billTo : undefined,
    customerContactPerson: selection.contactPerson.trim() || undefined,
  };
}
