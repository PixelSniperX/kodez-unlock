"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Star, Edit, Trash2, Power } from "lucide-react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdDTO } from "@/types";

export default function AdvertisementLibraryPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();

  const [ads, setAds] = useState<AdDTO[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Add / Edit modal
  const [editingAd, setEditingAd] = useState<AdDTO | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<"active" | "disabled">("active");
  const [isDefault, setIsDefault] = useState(false);

  // Safe reassignment modal when deleting an in-use ad
  const [reassignSource, setReassignSource] = useState<AdDTO | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState("");

  const loadAds = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await adminFetch<{ ads: AdDTO[] }>(`/api/admin/ads${qs}`);
      setAds(res.ads);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load ads", "error");
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify, search]);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

  const openCreateModal = () => {
    setEditingAd(null);
    setName("");
    setUrl("");
    setStatus("active");
    setIsDefault(false);
    setModalOpen(true);
  };

  const openEditModal = (ad: AdDTO) => {
    setEditingAd(ad);
    setName(ad.name);
    setUrl(ad.url);
    setStatus(ad.status);
    setIsDefault(ad.isDefault);
    setModalOpen(true);
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingAd) {
        await adminFetch(`/api/admin/ads/${editingAd.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name, url, status, isDefault }),
        });
        notify("Advertisement updated across all referencing links!", "success");
      } else {
        await adminFetch("/api/admin/ads", {
          method: "POST",
          body: JSON.stringify({ name, url, status, isDefault }),
        });
        notify("Advertisement added to library!", "success");
      }
      setModalOpen(false);
      loadAds();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save advertisement", "error");
    }
  };

  const handleSetDefault = async (ad: AdDTO) => {
    try {
      await adminFetch(`/api/admin/ads/${ad.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isDefault: true, status: "active" }),
      });
      notify(`"${ad.name}" is now the default advertisement.`, "success");
      loadAds();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to set default", "error");
    }
  };

  const handleToggleStatus = async (ad: AdDTO) => {
    const next = ad.status === "active" ? "disabled" : "active";
    try {
      await adminFetch(`/api/admin/ads/${ad.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      notify(`Advertisement ${next}.`, "success");
      loadAds();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to toggle status", "error");
    }
  };

  const handleDeleteAd = async (ad: AdDTO) => {
    if ((ad.linkCount || 0) > 0) {
      const alternatives = ads.filter((a) => a.id !== ad.id);
      if (alternatives.length === 0) {
        notify("Create another advertisement first so active links can be safely reassigned.", "error");
        return;
      }
      setReassignSource(ad);
      setReassignTargetId(alternatives[0].id);
      return;
    }

    if (!window.confirm(`Delete advertisement "${ad.name}"?`)) return;
    try {
      await adminFetch(`/api/admin/ads/${ad.id}`, { method: "DELETE" });
      notify("Advertisement deleted.", "success");
      loadAds();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Deletion failed", "error");
    }
  };

  const confirmReassignAndDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignSource || !reassignTargetId) return;
    try {
      await adminFetch(
        `/api/admin/ads/${reassignSource.id}?reassignTo=${encodeURIComponent(reassignTargetId)}`,
        { method: "DELETE" }
      );
      notify("Links reassigned and advertisement deleted safely!", "success");
      setReassignSource(null);
      loadAds();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Reassignment failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Advertisement Library</h1>
          <p className="text-sm text-[#94A3B8]">
            Manage reusable sponsor URLs. Updating an ad automatically updates all linked unlock pages.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add Advertisement
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search advertisements..."
          className="w-full rounded-xl border border-[#1E3256] bg-[#111E36] pl-10 pr-4 py-2 text-sm text-white"
        />
      </div>

      {loading ? (
        <div className="text-sm text-[#94A3B8]">Loading advertisement library...</div>
      ) : ads.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-8 text-center text-sm text-[#94A3B8]">
          No advertisements saved yet. Add your first ad network URL above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => (
            <div
              key={ad.id}
              className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5 flex flex-col justify-between gap-4 shadow-card"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-white">{ad.name}</h2>
                    {ad.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1769FF]/20 border border-[#60A5FA]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
                        <Star className="h-3 w-3 fill-current" /> Default
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      ad.status === "active"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {ad.status}
                  </span>
                </div>
                <p className="text-xs font-mono text-[#60A5FA] break-all">{ad.url}</p>
                <p className="text-xs text-[#94A3B8]">
                  Assigned to <span className="font-semibold text-white">{ad.linkCount || 0}</span> unlock link(s)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E3256]">
                {!ad.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(ad)}
                    className="rounded-lg border border-[#1E3256] bg-[#080F20] px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditModal(ad)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1E3256] bg-[#080F20] px-2.5 py-1.5 text-xs text-white"
                >
                  <Edit className="h-3 w-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(ad)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1E3256] bg-[#080F20] px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-amber-300"
                >
                  <Power className="h-3 w-3" /> {ad.status === "active" ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAd(ad)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1E3256] bg-[#080F20] px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10 ml-auto"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveAd}
            className="w-full max-w-md rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-white">
              {editingAd ? "Edit Advertisement" : "Add Advertisement"}
            </h2>
            <div className="space-y-1.5">
              <label className="text-xs text-[#94A3B8]">Advertisement Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ad Network 01"
                className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#94A3B8]">Advertisement URL</label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example-ad-network.com/..."
                className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[#94A3B8]">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "active" | "disabled")}
                  className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3 py-2 text-sm text-white"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-white pt-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                Set as Default Ad
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#1E3256] px-4 py-2 text-xs text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#1769FF] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Advertisement
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reassign Before Delete Modal */}
      {reassignSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={confirmReassignAndDelete}
            className="w-full max-w-md rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-white">Reassign Active Links Before Deletion</h2>
            <p className="text-xs text-[#94A3B8]">
              <strong className="text-white">{reassignSource.name}</strong> is currently used by{" "}
              <strong className="text-white">{reassignSource.linkCount}</strong> link(s). Choose a replacement advertisement:
            </p>
            <select
              required
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
              className="w-full rounded-xl border border-[#1E3256] bg-[#080F20] px-3.5 py-2.5 text-sm text-white"
            >
              {ads
                .filter((a) => a.id !== reassignSource.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.status})
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReassignSource(null)}
                className="rounded-xl border border-[#1E3256] px-4 py-2 text-xs text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Reassign & Delete
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
