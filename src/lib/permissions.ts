export const PERMISSION_ACTIONS = ["view", "create", "edit", "delete"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const CRM_MODULES = [
  { key: "dashboard", label: "Dashboard", actions: ["view"] },
  { key: "bookings", label: "Bookings", actions: ["view", "create", "edit", "delete"] },
  { key: "cancellations", label: "Cancellations", actions: ["view", "edit"] },
  { key: "hotels", label: "Hotels", actions: ["view", "create", "edit", "delete"] },
  { key: "airlines", label: "Airlines", actions: ["view", "create", "edit", "delete"] },
  { key: "customers", label: "Customers", actions: ["view", "create", "edit", "delete"] },
  { key: "support", label: "Support", actions: ["view", "create", "edit"] },
  { key: "leads", label: "Leads", actions: ["view", "create", "edit", "delete"] },
  { key: "activities", label: "Activities", actions: ["view", "create", "edit", "delete"] },
  { key: "dmcs", label: "DMCs", actions: ["view", "create", "edit", "delete"] },
  { key: "accounting", label: "Accounting", actions: ["view", "edit"] },
  { key: "payments", label: "Payments", actions: ["view", "create", "edit"] },
  { key: "documents", label: "Documents", actions: ["view", "edit"] },
  { key: "reports", label: "Reports", actions: ["view"] },
  { key: "settings", label: "Settings", actions: ["view", "edit"] },
  { key: "users", label: "Users & Roles", actions: ["view", "edit"] },
] as const;

export type CrmModule = (typeof CRM_MODULES)[number]["key"];
export type RolePermissions = Partial<Record<CrmModule, PermissionAction[]>>;

export const MODULE_PATHS: Array<{ prefix: string; module: CrmModule }> = [
  { prefix: "/bookings/upcoming-48h", module: "bookings" },
  { prefix: "/bookings", module: "bookings" },
  { prefix: "/cancellations", module: "cancellations" },
  { prefix: "/hotels", module: "hotels" },
  { prefix: "/airlines", module: "airlines" },
  { prefix: "/customers", module: "customers" },
  { prefix: "/support", module: "support" },
  { prefix: "/leads", module: "leads" },
  { prefix: "/activities", module: "activities" },
  { prefix: "/dmcs", module: "dmcs" },
  { prefix: "/marketplace-admin", module: "dmcs" },
  { prefix: "/accounting", module: "accounting" },
  { prefix: "/payments", module: "payments" },
  { prefix: "/documents", module: "documents" },
  { prefix: "/reports", module: "reports" },
  { prefix: "/settings", module: "settings" },
  { prefix: "/dashboard", module: "dashboard" },
];

export function allPermissions(): RolePermissions {
  return Object.fromEntries(CRM_MODULES.map((crmModule) => [crmModule.key, [...crmModule.actions]])) as RolePermissions;
}

export function agentPermissions(): RolePermissions {
  return {
    dashboard: ["view"],
    bookings: ["view", "create", "edit"],
    cancellations: ["view"],
    hotels: ["view"],
    airlines: ["view"],
    customers: ["view", "create", "edit"],
    support: ["view", "create", "edit"],
    leads: ["view", "create", "edit"],
    activities: ["view", "create", "edit"],
    dmcs: ["view"],
    documents: ["view"],
    payments: ["view", "create"],
  };
}

export function accountsPermissions(): RolePermissions {
  return {
    dashboard: ["view"],
    bookings: ["view"],
    cancellations: ["view"],
    customers: ["view"],
    accounting: ["view", "edit"],
    payments: ["view", "create", "edit"],
    documents: ["view"],
    reports: ["view"],
  };
}

export function normalizePermissions(input: unknown): RolePermissions {
  const source = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const next: RolePermissions = {};
  for (const crmModule of CRM_MODULES) {
    const raw = source[crmModule.key];
    if (!Array.isArray(raw)) continue;
    const allowed = new Set(crmModule.actions);
    const actions = raw.filter((action): action is PermissionAction =>
      typeof action === "string" && allowed.has(action as PermissionAction)
    );
    if (actions.length) next[crmModule.key] = [...new Set(actions)];
  }
  return next;
}

export function hasPermission(
  permissions: RolePermissions | null | undefined,
  module: CrmModule,
  action: PermissionAction,
  fullAccess = false
) {
  if (fullAccess) return true;
  return Boolean(permissions?.[module]?.includes(action));
}

export function moduleForPath(pathname: string): CrmModule | null {
  const match = MODULE_PATHS.find((item) => pathname === item.prefix || pathname.startsWith(`${item.prefix}/`));
  return match?.module ?? null;
}
