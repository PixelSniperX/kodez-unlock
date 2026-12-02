// app/admin/links/[id]/edit/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Save, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdDTO, LinkDTO } from "@/types";

export default function EditLinkPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const adminFetch = useAdminFetch();
  const { notify } = useToast();

  const [ads, setAds] = useState<AdDTO[]>([]);
  const [title, setTitle] = useState("");
  const [adId, setAdId] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [slug, setSlug] = useState("");
  const [timerDuration, setTimerDuration] = useState(30);
  const [status, setStatus] = useState<"active" | "disabled">("active");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      adminFetch<{ ads: AdDTO[] }>("/api/admin/ads"),
      adminFetch<{ link: LinkDTO }>(`/api/admin/links/${id}`),
    ])
      .then(([adsRes, linkRes]) => {
        setAds(adsRes.ads);
        setTitle(linkRes.link.title);
        setAdId(linkRes.link.adId);
        setDestinationUrl(linkRes.link.destinationUrl);
        setSlug(linkRes.link.slug);
        setTimerDuration(linkRes.link.timerDuration);
        setStatus(linkRes.link.status);
      })
      .catch((err) => notify(err.message, "error"))
      .finally(() => setLoading(false));
  }, [id, adminFetch, notify]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch(`/api/admin/links/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title, adId, destinationUrl, slug, timerDuration, status }),
      });
      notify("Unlock link updated!", "success");
      router.push("/admin/links");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to update link", "error");
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-sm text-[#94A3B8]">Loading link details...</div>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/links"
          className="rounded-xl border border-[#1E3256] bg-[#111E36] p-2 text-[#94A3B8] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">Edit Unlock Link</h1>
          <p className="text-sm text-[#94A3B8]">Modify destination URL, sponsor campaign, slug, or timer.</p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-5 shadow-card"
      >
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#94A3B8]">Content Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#94A3B8]">Advertisement</label>
          <select
            required
            value={adId}
            onChange={(e) => setAdId(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
          >
            {ads.map((ad) => (
              <option key={ad.id} value={ad.id}>
                {ad.name} ({ad.status})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#94A3B8]">Destination URL</label>
          <input
            type="url"
            required
            value={destinationUrl}
            onChange={(e) => setDestinationUrl(e.target.value)}
            className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Slug</label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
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
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "active" | "disabled")}
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
            >
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] py-3 text-sm font-bold text-white"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Changes"}</span>
        </button>
      </form>
    </div>
  );
}
