// app/admin/analytics/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useAdminFetch } from "@/hooks/useAdminFetch";
import { useToast } from "@/components/ui/ToastProvider";
import { formatNumber } from "@/lib/utils";
import type { DailyMetric, LinkPerformance } from "@/types";

export default function AnalyticsPage() {
  const adminFetch = useAdminFetch();
  const { notify } = useToast();
  const [days, setDays] = useState(14);
  const [summary, setSummary] = useState({
    totalPageViews: 0,
    totalUnlockClicks: 0,
    totalSuccessfulUnlocks: 0,
    totalContentAccesses: 0,
    conversionRate: 0,
  });
  const [dailySeries, setDailySeries] = useState<DailyMetric[]>([]);
  const [linkPerformance, setLinkPerformance] = useState<LinkPerformance[]>([]);

  useEffect(() => {
    adminFetch<{
      summary: typeof summary;
      dailySeries: DailyMetric[];
      linkPerformance: LinkPerformance[];
    }>(`/api/admin/analytics?days=${days}`)
      .then((res) => {
        setSummary(res.summary);
        setDailySeries(res.dailySeries);
        setLinkPerformance(res.linkPerformance);
      })
      .catch((err) => notify(err.message, "error"));
  }, [adminFetch, notify, days]);

  const maxDaily = Math.max(1, ...dailySeries.map((d) => Math.max(d.pageViews, d.unlockClicks)));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Analytics & Funnel Performance</h1>
          <p className="text-sm text-[#94A3B8]">
            Privacy-conscious conversion tracking across all unlock links.
          </p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-xl border border-[#1E3256] bg-[#111E36] px-3.5 py-2 text-sm text-white"
        >
          <option value={1}>Last 24 Hours</option>
          <option value={7}>Last 7 Days</option>
          <option value={14}>Last 14 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={0}>All Time</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Page Views", val: formatNumber(summary.totalPageViews) },
          { label: "Unlock Clicks", val: formatNumber(summary.totalUnlockClicks) },
          { label: "Successful Unlocks", val: formatNumber(summary.totalSuccessfulUnlocks) },
          { label: "Content Accesses", val: formatNumber(summary.totalContentAccesses) },
          { label: "Conversion Rate", val: `${summary.conversionRate}%` },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5">
            <p className="text-xs uppercase tracking-wider text-[#94A3B8]">{item.label}</p>
            <p className="text-2xl font-bold tabular-nums text-white mt-2">{item.val}</p>
          </div>
        ))}
      </div>

      {/* Daily Activity Bars */}
      <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 space-y-4">
        <h2 className="text-base font-bold text-white">Daily Funnel Breakdown</h2>
        {dailySeries.length === 0 ? (
          <p className="text-sm text-[#94A3B8] py-6 text-center">No events recorded in this period.</p>
        ) : (
          <div className="space-y-3">
            {dailySeries.map((day) => (
              <div key={day.date} className="space-y-1">
                <div className="flex justify-between text-xs text-[#94A3B8]">
                  <span className="font-mono text-white">{day.date}</span>
                  <span>
                    Views: {day.pageViews} | Clicks: {day.unlockClicks} | Accesses: {day.contentAccesses}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#080F20] overflow-hidden flex gap-0.5">
                  <div
                    className="bg-[#60A5FA] h-full"
                    style={{ width: `${(day.pageViews / maxDaily) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per-Link Table */}
      <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1E3256]">
          <h2 className="text-base font-bold text-white">Per-Link Performance</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#1E3256] bg-[#0D172D] text-xs uppercase text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3">Link</th>
                <th className="px-4 py-3">Ad</th>
                <th className="px-4 py-3">Views</th>
                <th className="px-4 py-3">Unlock Clicks</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Accesses</th>
                <th className="px-4 py-3">Conv. Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E3256]">
              {linkPerformance.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-medium text-white">
                    {row.title} <span className="text-xs text-[#60A5FA]">/{row.slug}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#94A3B8]">{row.adName}</td>
                  <td className="px-4 py-3 tabular-nums">{row.pageViews}</td>
                  <td className="px-4 py-3 tabular-nums">{row.unlockClicks}</td>
                  <td className="px-4 py-3 tabular-nums">{row.successfulUnlocks}</td>
                  <td className="px-4 py-3 tabular-nums">{row.contentAccesses}</td>
                  <td className="px-4 py-3 tabular-nums text-emerald-400">{row.conversionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
