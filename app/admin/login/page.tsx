"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminLoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [setupRequired, setSetupRequired] = useState(false);
  const [mode, setMode] = useState<"login" | "setup">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // First-time setup fields
  const [setupSecret, setSetupSecret] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("");

  useEffect(() => {
    fetch("/api/auth/setup")
      .then((r) => r.json())
      .then((d) => {
        if (d.setupRequired) {
          setSetupRequired(true);
          setMode("setup");
        }
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }
      notify("Welcome back to KODEZ UNLOCK", "success");
      router.push("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupSecret,
          username,
          email,
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Initial setup failed");
        setLoading(false);
        return;
      }
      notify("Superadmin account initialized!", "success");
      router.push("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Network error during setup.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080F20] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center flex flex-col items-center space-y-2">
          <BrandLogo showTagline />
        </div>

        <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 sm:p-8 shadow-card space-y-6">
          {setupRequired && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#080F20] p-1 border border-[#1E3256]">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "login" ? "bg-[#1769FF] text-white" : "text-[#94A3B8]"
                }`}
              >
                Admin Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("setup")}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "setup" ? "bg-[#1769FF] text-white" : "text-[#94A3B8]"
                }`}
              >
                Initial Setup
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-white">Administrator Login</h1>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Sign in to manage unlock links, ads, and analytics.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">Username or Email</label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                  placeholder="admin@yourdomain.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                  placeholder="••••••••••••"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] disabled:opacity-60 py-3 text-sm font-semibold text-white transition cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>Sign In</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-white">Initialize First Administrator</h1>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Requires your deployment <code className="text-[#60A5FA]">ADMIN_SETUP_SECRET</code>.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">Setup Secret</label>
                <input
                  type="password"
                  required
                  value={setupSecret}
                  onChange={(e) => setSetupSecret(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">Admin Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                  placeholder="superadmin"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                  placeholder="admin@yourdomain.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">
                  Strong Password (10+ chars, upper, lower, number)
                </label>
                <input
                  type="password"
                  required
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] disabled:opacity-60 py-3 text-sm font-semibold text-white transition cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>Create Superadmin</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
