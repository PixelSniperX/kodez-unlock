// app/admin/settings/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Database, KeyRound } from "lucide-react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdminPublic } from "@/types";

export default function AdminSettingsPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();

  const [admin, setAdmin] = useState<AdminPublic | null>(null);
  const [diagnostics, setDiagnostics] = useState<{
    database: { ok: boolean; latencyMs: number; error?: string };
    appUrl: string;
    environment: string;
    databaseName: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    adminFetch<{ admin: AdminPublic; diagnostics: typeof diagnostics }>("/api/admin/settings")
      .then((res) => {
        setAdmin(res.admin);
        setDiagnostics(res.diagnostics);
      })
      .catch((err) => notify(err.message, "error"));
  }, [adminFetch, notify]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch<{ message: string }>("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      notify(res.message, "success");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Password update failed", "error");
    }
  };

  const handleSyncIndexes = async () => {
    try {
      const res = await adminFetch<{ message: string }>("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify({ action: "sync_indexes" }),
      });
      notify(res.message, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Index sync failed", "error");
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Platform & Security Settings</h1>
        <p className="text-sm text-[#94A3B8]">
          Manage administrator credentials and inspect MongoDB Atlas & Cloudflare runtime diagnostics.
        </p>
      </div>

      {/* System Diagnostics */}
      <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#60A5FA]" />
            <h2 className="text-base font-bold text-white">Runtime & MongoDB Diagnostics</h2>
          </div>
          <button
            type="button"
            onClick={handleSyncIndexes}
            className="rounded-xl border border-[#1E3256] bg-[#080F20] px-3 py-1.5 text-xs font-semibold text-[#60A5FA] hover:border-[#60A5FA]"
          >
            Verify DB Indexes
          </button>
        </div>

        {diagnostics && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#080F20] p-3.5 border border-[#1E3256]">
              <span className="text-[#94A3B8]">MongoDB Atlas Status:</span>
              <p className="font-semibold text-white mt-1">
                {diagnostics.database.ok
                  ? `Connected (${diagnostics.database.latencyMs}ms)`
                  : `Error: ${diagnostics.database.error}`}
              </p>
            </div>
            <div className="rounded-xl bg-[#080F20] p-3.5 border border-[#1E3256]">
              <span className="text-[#94A3B8]">Database Name:</span>
              <p className="font-mono text-white mt-1">{diagnostics.databaseName}</p>
            </div>
            <div className="rounded-xl bg-[#080F20] p-3.5 border border-[#1E3256]">
              <span className="text-[#94A3B8]">Canonical APP_URL:</span>
              <p className="font-mono text-white mt-1">{diagnostics.appUrl}</p>
            </div>
            <div className="rounded-xl bg-[#080F20] p-3.5 border border-[#1E3256]">
              <span className="text-[#94A3B8]">Active Administrator:</span>
              <p className="font-semibold text-white mt-1">
                {admin?.username} ({admin?.email})
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Password Rotation */}
      <form
        onSubmit={handlePasswordChange}
        className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#60A5FA]" />
          <h2 className="text-base font-bold text-white">Change Administrator Password</h2>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs text-[#94A3B8]">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs text-[#94A3B8]">
            New Password (min 10 chars, uppercase, lowercase, number)
          </label>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ShieldCheck className="h-4 w-4" /> Update Password
        </button>
      </form>
    </div>
  );
}
