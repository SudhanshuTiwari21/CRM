"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { stripCrmPrefix } from "@/lib/crm-path";
import {
  hasPermission,
  moduleForPath,
  type CrmModule,
  type PermissionAction,
  type RolePermissions,
} from "@/lib/permissions";

interface PermissionsValue {
  ready: boolean;
  fullAccess: boolean;
  roleName: string;
  permissions: RolePermissions;
  can: (module: CrmModule, action?: PermissionAction) => boolean;
}

const PermissionsContext = createContext<PermissionsValue | null>(null);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [fullAccess, setFullAccess] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [permissions, setPermissions] = useState<RolePermissions>({});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/crm/permissions/me")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load permissions");
        if (cancelled) return;
        setFullAccess(Boolean(data.fullAccess));
        setRoleName(data.roleName || "");
        setPermissions(data.permissions || {});
      })
      .catch(() => {
        if (!cancelled) setPermissions({});
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<PermissionsValue>(
    () => ({
      ready,
      fullAccess,
      roleName,
      permissions,
      can: (module, action = "view") => hasPermission(permissions, module, action, fullAccess),
    }),
    [ready, fullAccess, roleName, permissions]
  );

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function PermissionRouteGate({ children }: { children: ReactNode }) {
  const pathname = stripCrmPrefix(usePathname());
  const { ready, can } = usePermissions();
  const crmModule = moduleForPath(pathname);
  const blocked = ready && crmModule ? !can(crmModule, "view") : false;
  const createBlocked =
    ready &&
    ((pathname === "/bookings/new" && !can("bookings", "create")) ||
      (pathname === "/flight-tracking/new" && !can("flightTracking", "create")) ||
      (pathname.includes("/trip-plan/new") && !can("leads", "edit")));
  const settingsBlocked =
    ready && pathname.startsWith("/settings") && !can("settings", "view") && !can("users", "view");

  if (!ready) {
    return <div className="py-8 text-center text-sm text-muted-foreground">Loading access...</div>;
  }

  if (blocked || createBlocked || settingsBlocked) {
    return (
      <div className="rounded-lg border bg-card p-8 text-center">
        <p className="font-medium">You do not have access to this module.</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask an administrator to update your role permissions.</p>
      </div>
    );
  }

  return <>{children}</>;
}

export function usePermissions() {
  const value = useContext(PermissionsContext);
  if (!value) {
    return {
      ready: false,
      fullAccess: false,
      roleName: "",
      permissions: {},
      can: () => false,
    } satisfies PermissionsValue;
  }
  return value;
}
