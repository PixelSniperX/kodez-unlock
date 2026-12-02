// app/admin/links/page.tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PlusCircle, Search, Copy, ExternalLink, Edit, Trash2, Power } from "lucide-react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate } from "@/lib/utils";
import type { LinkDTO } from "@/types";

export default function ManageLinksPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();
  const [links, setLinks] = useState<LinkDTO[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled">("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "title">("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        status: statusFilter,
        sort,
        page: String(page),
        limit: "12",
      });
      const res = await adminFetch<{ items: LinkDTO[]; totalPages: number }>(`/api/admin/links?${qs}`);
      setLinks(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load links", "error");
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify, search, statusFilter, sort, page]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const toggleStatus = async (link: LinkDTO) => {
    const nextStatus = link.status === "active" ? "disabled" : "active";
    try {
      await adminFetch(`/api/admin/links/${link.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      notify(`Link ${nextStatus === "active" ? "enabled" : "disabled"}.`, "success");
      loadLinks();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to update status", "error");
    }
  };

  const handleDelete = async (link: LinkDTO) => {
    if (!window.confirm(`Delete unlock link "${link.title}"? Its advertisement record will remain untouched.`)) {
      return;
    }
    try {
      await adminFetch(`/api/admin/links/${link.id}`, { method: "DELETE" });
      notify("Unlock link deleted.", "success");
      loadLinks();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to delete link", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Manage Unlock Links</h1>
          <p className="text-sm text-[#94A3B8]">Search, filter, enable/disable, or edit generated links.</p>
        </div>
        <Link
          href="/admin/links/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <PlusCircle className="h-4 w-4" /> Create Unlock Link
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by title, slug, or destination..."
            className="w-full rounded-xl border border-[#1E3256] bg-[#111E36] pl-10 pr-4 py-2 text-sm text-white focus:border-[#1769FF] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as "all" | "active" | "disabled");
          }}
          className="rounded-xl border border-[#1E3256] bg-[#111E36] px-3.5 py-2 text-sm text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as "newest" | "oldest" | "title")}
          className="rounded-xl border border-[#1E3256] bg-[#111E36] px-3.5 py-2 text-sm text-white"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Title (A–Z)</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#1E3256] bg-[#0D172D] text-xs uppercase text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3">Content Title</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Advertisement</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Clicks / Access</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E3256]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#94A3B8]">
                    Loading unlock links...
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#94A3B8]">
                    No unlock links matched your criteria.
                  </td>
                </tr>
              ) : (
                links.map((link) => (
                  <tr key={link.id} className="hover:bg-[#162644]/50">
                    <td className="px-4 py-3 font-medium text-white">{link.title}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#60A5FA]">/{link.slug}</td>
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">{link.adName}</td>
                    <td className="px-4 py-3 text-xs text-[#94A3B8] max-w-[180px] truncate">
                      {link.destinationUrl}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          link.status === "active"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {link.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs text-white">
                      {link.unlockClicks} / {link.contentAccesses}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">{formatDate(link.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Copy Public URL"
                          onClick={() => {
                            navigator.clipboard.writeText(`${window.location.origin}/${link.slug}`);
                            notify("Public URL copied!", "success");
                          }}
                          className="rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-[#94A3B8] hover:text-white"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={`/${link.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="View Public Page"
                          className="rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-[#94A3B8] hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <Link
                          href={`/admin/links/${link.id}/edit`}
                          title="Edit Link"
                          className="rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-[#94A3B8] hover:text-white"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          title="Enable / Disable"
                          onClick={() => toggleStatus(link)}
                          className="rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-[#94A3B8] hover:text-amber-300"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Link"
                          onClick={() => handleDelete(link)}
                          className="rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[#1E3256] px-4 py-3 text-xs text-[#94A3B8]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="space-x-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-[#1E3256] px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-[#1E3256] px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
