"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CRM_MODULES,
  allPermissions,
  type PermissionAction,
  type RolePermissions,
} from "@/lib/permissions";
import { usePermissions } from "@/components/auth/permissions-provider";

interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  permissions: RolePermissions;
  isSystem: boolean;
  systemKey: string | null;
  _count?: { users: number };
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  roleId: string | null;
  active: boolean;
  crmRole?: { id: string; name: string } | null;
}

const ACTION_LABELS: Record<PermissionAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
};

export function RoleAccessSettings() {
  const { can } = usePermissions();
  const canEditUsers = can("users", "edit");
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [draft, setDraft] = useState<RolePermissions>({});
  const [newRoleName, setNewRoleName] = useState("");
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", roleId: "" });
  const [loading, setLoading] = useState(false);

  const selectedRole = roles.find((role) => role.id === selectedRoleId) || null;

  async function load() {
    const [rolesRes, usersRes] = await Promise.all([fetch("/api/crm/roles"), fetch("/api/crm/users")]);
    const rolesData = await rolesRes.json();
    const usersData = await usersRes.json();
    if (!rolesRes.ok) throw new Error(rolesData.error || "Could not load roles");
    if (!usersRes.ok) throw new Error(usersData.error || "Could not load users");
    const nextRoles = (rolesData.roles || []) as RoleRow[];
    setRoles(nextRoles);
    setUsers(usersData.users || []);
    const current = nextRoles.find((role) => role.id === selectedRoleId) || nextRoles[0];
    if (current) {
      setSelectedRoleId(current.id);
      setDraft(current.systemKey === "ADMIN" ? allPermissions() : current.permissions || {});
      setNewUser((prev) => ({ ...prev, roleId: prev.roleId || current.id }));
    }
  }

  useEffect(() => {
    load().catch((error) => toast.error(error instanceof Error ? error.message : "Could not load access settings"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(moduleKey: keyof RolePermissions, action: PermissionAction) {
    if (selectedRole?.systemKey === "ADMIN") return;
    setDraft((current) => {
      const existing = new Set(current[moduleKey] || []);
      if (existing.has(action)) existing.delete(action);
      else existing.add(action);
      if (action !== "view" && existing.size > 0) existing.add("view");
      if (action === "view" && !existing.has("view")) {
        return { ...current, [moduleKey]: [] };
      }
      return { ...current, [moduleKey]: [...existing] };
    });
  }

  async function saveRole() {
    if (!selectedRole || selectedRole.systemKey === "ADMIN") return;
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/roles/${selectedRole.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save role");
      toast.success("Role permissions saved");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save role");
    } finally {
      setLoading(false);
    }
  }

  async function createRole() {
    if (!newRoleName.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/crm/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newRoleName.trim(), permissions: { dashboard: ["view"] } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create role");
      setNewRoleName("");
      setSelectedRoleId(data.id);
      toast.success("Role created");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create role");
    } finally {
      setLoading(false);
    }
  }

  async function deleteRole() {
    if (!selectedRole || selectedRole.isSystem) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/roles/${selectedRole.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete role");
      setSelectedRoleId("");
      toast.success("Role deleted");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete role");
    } finally {
      setLoading(false);
    }
  }

  async function createUser() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create user");
      setNewUser({ name: "", email: "", password: "", roleId: newUser.roleId });
      toast.success("Login created");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create user");
    } finally {
      setLoading(false);
    }
  }

  async function updateUser(id: string, patch: Record<string, unknown>) {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update user");
      toast.success("User updated");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update user");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Roles and module permissions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => (
              <Button
                key={role.id}
                type="button"
                size="sm"
                variant={role.id === selectedRoleId ? "default" : "outline"}
                onClick={() => {
                  setSelectedRoleId(role.id);
                  setDraft(role.systemKey === "ADMIN" ? allPermissions() : role.permissions || {});
                }}
              >
                {role.name}
              </Button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <Input
              placeholder="New role name, e.g. Ticketing"
              value={newRoleName}
              onChange={(event) => setNewRoleName(event.target.value)}
            />
            {canEditUsers && (
              <Button type="button" variant="outline" onClick={createRole} disabled={loading}>
                Create role
              </Button>
            )}
          </div>

          {selectedRole && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{selectedRole.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {selectedRole.description || "Choose exactly what this role can do in each module."}
                  </p>
                </div>
                {!selectedRole.isSystem && (
                  <Button type="button" variant="outline" size="sm" onClick={deleteRole} disabled={loading}>
                    Delete role
                  </Button>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">Module</th>
                      {(["view", "create", "edit", "delete"] as PermissionAction[]).map((action) => (
                        <th key={action} className="px-3 py-2 font-medium">
                          {ACTION_LABELS[action]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {CRM_MODULES.map((module) => (
                      <tr key={module.key} className="border-t">
                        <td className="px-3 py-2">{module.label}</td>
                        {(["view", "create", "edit", "delete"] as PermissionAction[]).map((action) => {
                          const supported = (module.actions as readonly string[]).includes(action);
                          const checked = Boolean(draft[module.key]?.includes(action));
                          return (
                            <td key={action} className="px-3 py-2">
                              {supported ? (
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={selectedRole.systemKey === "ADMIN" || !canEditUsers}
                                  onChange={() => toggle(module.key, action)}
                                />
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedRole.systemKey !== "ADMIN" && canEditUsers && (
                <Button type="button" onClick={saveRole} disabled={loading}>
                  Save permissions
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Team logins</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {users.map((user) => (
            <div key={user.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_180px_auto] sm:items-center">
              <div>
                <p className="font-medium">{user.name}</p>
                <p className="text-sm text-muted-foreground">{user.email}</p>
              </div>
              <select
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={user.roleId || ""}
                disabled={!canEditUsers}
                onChange={(event) => updateUser(user.id, { roleId: event.target.value })}
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <Badge variant={user.active ? "default" : "outline"}>{user.active ? "Active" : "Inactive"}</Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => updateUser(user.id, { active: !user.active })}
                  disabled={loading || !canEditUsers}
                >
                  {user.active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {canEditUsers && (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create login</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Email</Label>
            <Input value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Password</Label>
            <Input
              type="password"
              value={newUser.password}
              onChange={(event) => setNewUser({ ...newUser, password: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={newUser.roleId}
              onChange={(event) => setNewUser({ ...newUser, roleId: event.target.value })}
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" onClick={createUser} disabled={loading}>
            Create login
          </Button>
        </CardContent>
      </Card>
      )}
    </div>
  );
}
