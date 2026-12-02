"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, ExternalLink, Edit, Plus, Loader2 } from "lucide-react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdDTO, LinkDTO } from "@/types";

export default function CreateUnlockLinkPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();

  const [ads, setAds] = useState<AdDTO[]>([]);
  const [title, setTitle] = useState("");
  const [adId, setAdId] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [slug, setSlug] = useState("");
  const [timerDuration, setTimerDuration] = useState(30);
  const [status, setStatus] = useState<"active" | "disabled">("active");
  const [submitting, setSubmitting] = useState(false);
  const [createdLink, setCreatedLink] = useState<LinkDTO | null>(null);

  // Quick inline ad modal state
  const [showAdModal, setShowAdModal] = useState(false);
  const [newAdName, setNewAdName] = useState("");
  const [newAdUrl, setNewAdUrl] = useState("");
  const [savingAd, setSavingAd] = useState(false);

  const loadAds = async () => {
    const res = await adminFetch<{ ads: AdDTO[] }>("/api/admin/ads");
    setAds(res.ads);
    if (!adId && res.ads.length > 0) {
      const def = res.ads.find((a) => a.isDefault && a.status === "active") || res.ads[0];
      setAdId(def.id);
    }
  };

  useEffect(() => {
    loadAds().catch((e) => notify(e.message, "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAd(true);
    try {
      const res = await adminFetch<{ ad: AdDTO }>("/api/admin/ads", {
        method: "POST",
        body: JSON.stringify({ name: newAdName, url: newAdUrl, status: "active" }),
      });
      await loadAds();
      setAdId(res.ad.id);
      setNewAdName("");
      setNewAdUrl("");
      setShowAdModal(false);
      notify("Advertisement added and selected!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save ad", "error");
    } finally {
      setSavingAd(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await adminFetch<{ link: LinkDTO }>("/api/admin/links", {
        method: "POST",
        body: JSON.stringify({ title, adId, destinationUrl, slug, timerDuration, status }),
      });
      setCreatedLink(res.link);
      notify("Unlock link generated!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to create link", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const publicUrl =
    createdLink && typeof window !== "undefined"
      ? `${window.location.origin}/${createdLink.slug}`
      : "";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Create Unlock Link</h1>
        <p className="text-sm text-[#94A3B8]">
          Assign a saved sponsor advertisement and configure your protected destination URL.
        </p>
      </div>

      {createdLink && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-300 font-bold">
            <CheckCircle2 className="h-5 w-5" />
            <span>Unlock Link Ready</span>
          </div>
          <div className="rounded-xl border border-[#1E3256] bg-[#080F20] px-4 py-3 font-mono text-sm text-[#60A5FA] break-all">
            {publicUrl}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(publicUrl);
                notify("URL copied to clipboard!", "success");
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] px-4 py-2 text-xs font-semibold text-white"
            >
              <Copy className="h-3.5 w-3.5" /> Copy URL
            </button>
            <a
              href={`/${createdLink.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#1E3256] bg-[#111E36] px-4 py-2 text-xs font-semibold text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View Link
            </a>
            <Link
              href={`/admin/links/${createdLink.id}/edit`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#1E3256] bg-[#111E36] px-4 py-2 text-xs font-semibold text-white"
            >
              <Edit className="h-3.5 w-3.5" /> Edit Link
            </Link>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-5 shadow-card"
      >
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#94A3B8]">Content Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Exclusive VIP Telegram Channel Invite"
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[#94A3B8]">Advertisement Selection *</label>
            <button
              type="button"
              onClick={() => setShowAdModal(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Add New Advertisement
            </button>
          </div>
          <select
            required
            value={adId}
            onChange={(e) => setAdId(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
          >
            <option value="" disabled>
              Select an advertisement from library...
            </option>
            {ads.map((ad) => (
              <option key={ad.id} value={ad.id}>
                {ad.name} {ad.isDefault ? "(Default)" : ""} — [{ad.status}]
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#94A3B8]">Destination URL (HTTP/HTTPS) *</label>
          <input
            type="url"
            required
            value={destinationUrl}
            onChange={(e) => setDestinationUrl(e.target.value)}
            placeholder="https://t.me/+YourPrivateChannel"
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Custom Slug (Optional)</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="auto-generated"
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Timer (Seconds)</label>
            <input
              type="number"
              min={5}
              max={300}
              required
              value={timerDuration}
              onChange={(e) => setTimerDuration(Number(e.target.value))}
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "active" | "disabled")}
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#1769FF] focus:outline-none"
            >
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] disabled:opacity-60 py-3 text-sm font-bold text-white shadow-glow transition cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Generate Unlock Link</span>
        </button>
      </form>

      {showAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleQuickCreateAd}
            className="w-full max-w-md rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-white">Add Advertisement to Library</h2>
            <div className="space-y-1.5">
              <label className="text-xs text-[#94A3B8]">Advertisement Name</label>
              <input
                type="text"
                required
                value={newAdName}
                onChange={(e) => setNewAdName(e.target.value)}
                placeholder="Ad Network 01"
                className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#94A3B8]">Advertisement URL</label>
              <input
                type="url"
                required
                value={newAdUrl}
                onChange={(e) => setNewAdUrl(e.target.value)}
                placeholder="https://sponsor-network.example.com/offer"
                className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdModal(false)}
                className="rounded-xl border border-[#1E3256] px-4 py-2 text-xs text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAd}
                className="rounded-xl bg-[#1769FF] px-4 py-2 text-xs font-semibold text-white"
              >
                {savingAd ? "Saving..." : "Save & Select"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
