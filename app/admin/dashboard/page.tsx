"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PlusCircle, Copy, ExternalLink, Activity } from "lucide-react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatNumber } from "@/lib/utils";
import type { DashboardStats, LinkDTO, RecentActivityItem } from "@/types";

export default function AdminDashboardPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [recentLinks, setRecentLinks] = useState<LinkDTO[]>([]);

  useEffect(() => {
    adminFetch<{
      stats: DashboardStats;
      recentActivity: RecentActivityItem[];
      recentLinks: LinkDTO[];
    }>("/api/admin/analytics?mode=overview")
      .then((data) => {
        setStats(data.stats);
        setRecentActivity(data.recentActivity);
        setRecentLinks(data.recentLinks);
      })
      .catch((err) => notify(err.message, "error"))
      .finally(() => setLoading(false));
  }, [adminFetch, notify]);

  const copyPublicUrl = (slug: string) => {
    const url = `${window.location.origin}/${slug}`;
    navigator.clipboard.writeText(url);
    notify("Public unlock URL copied!", "success");
  };

  const kpiCards = stats
    ? [
        { label: "Total Links", value: formatNumber(stats.totalLinks) },
        { label: "Active Links", value: formatNumber(stats.activeLinks), accent: "text-emerald-400" },
        { label: "Disabled Links", value: formatNumber(stats.disabledLinks), accent: "text-amber-400" },
        { label: "Total Unlock Clicks", value: formatNumber(stats.totalUnlockClicks) },
        { label: "Successful Unlocks", value: formatNumber(stats.totalSuccessfulUnlocks) },
        { label: "Content Accesses", value: formatNumber(stats.totalContentAccesses), accent: "text-[#60A5FA]" },
        { label: "Conversion Rate", value: `${stats.conversionRate}%`, accent: "text-emerald-400" },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard Overview</h1>
          <p className="text-sm text-[#94A3B8]">
            Live metrics across your KODEZ UNLOCK links and sponsor campaigns.
          </p>
        </div>
        <Link
          href="/admin/links/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] px-4 py-2.5 text-sm font-semibold text-white shadow-glow transition"
        >
          <PlusCircle className="h-4 w-4" /> Create Unlock Link
        </Link>
      </div>

      {/* KPI Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-2xl border border-[#1E3256] bg-[#111E36] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5 shadow-card"
            >
              <p className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">{card.label}</p>
              <p className={`text-2xl font-bold tabular-nums mt-2 ${card.accent || "text-white"}`}>
                {card.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Recent Links & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Recent Unlock Links</h2>
            <Link href="/admin/links" className="text-xs font-semibold text-[#60A5FA] hover:underline">
              View All
            </Link>
          </div>
          {recentLinks.length === 0 ? (
            <p className="text-sm text-[#94A3B8] py-8 text-center">
              No unlock links created yet. Create your first link to get started.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1E3256] text-xs uppercase text-[#94A3B8]">
                  <tr>
                    <th className="py-2.5 pr-4">Title</th>
                    <th className="py-2.5 pr-4">Slug</th>
                    <th className="py-2.5 pr-4">Clicks / Access</th>
                    <th className="py-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E3256]">
                  {recentLinks.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 pr-4 font-medium text-white">{l.title}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#60A5FA]">/{l.slug}</td>
                      <td className="py-3 pr-4 tabular-nums text-[#94A3B8]">
                        {l.unlockClicks} / {l.contentAccesses}
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => copyPublicUrl(l.slug)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#1E3256] bg-[#080F20] px-2.5 py-1 text-xs text-white hover:border-[#60A5FA]"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                        <a
                          href={`/${l.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center rounded-lg border border-[#1E3256] bg-[#080F20] p-1.5 text-[#94A3B8] hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#60A5FA]" />
            <h2 className="text-base font-bold text-white">Recent Activity</h2>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-[#94A3B8] py-8 text-center">No visitor activity recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {recentActivity.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[#1E3256] bg-[#080F20]/80 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#60A5FA] uppercase">
                      {ev.eventType.replace("_", " ")}
                    </span>
                    <span className="text-[#94A3B8]">{formatDate(ev.createdAt)}</span>
                  </div>
                  <p className="text-white truncate">
                    {ev.linkTitle} <span className="text-[#94A3B8]">(/{ev.linkSlug})</span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
