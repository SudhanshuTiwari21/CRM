"use client";

import type { ReactNode } from "react";
import { usePermissions } from "@/components/auth/permissions-provider";
import type { CrmModule, PermissionAction } from "@/lib/permissions";

export function PermissionGate({
  module,
  action = "view",
  children,
}: {
  module: CrmModule;
  action?: PermissionAction;
  children: ReactNode;
}) {
  const { can, ready } = usePermissions();
  if (!ready || !can(module, action)) return null;
  return <>{children}</>;
}
