"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Youtube, Link2 } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { api, type YouTubeStatus, type YouTubeAnalytics, type DailyViews } from "@/lib/api";

function formatCount(n: number) {
  return n.toLocaleString();
}

export default function AnalyticsPage() {
  const [youtube, setYoutube] = useState<YouTubeStatus | null>(null);
  const [analytics, setAnalytics] = useState<YouTubeAnalytics | null>(null);
  const [dailyViews, setDailyViews] = useState<DailyViews[] | null>(null);
  const [revenueTotal, setRevenueTotal] = useState<number | null>(null);

  useEffect(() => {
    api.getRevenueSummary().then((s) => setRevenueTotal(s.total)).catch(() => setRevenueTotal(0));
    api
      .getYouTubeStatus()
      .then((status) => {
        setYoutube(status);
        if (status.connected) {
          api.getYouTubeAnalytics().then(setAnalytics).catch(() => setAnalytics(null));
          api.getYouTubeDailyAnalytics().then((d) => setDailyViews(d.days)).catch(() => setDailyViews(null));
        }
      })
      .catch(() =>
        setYoutube({ connected: false, channel_id: null, channel_title: null, thumbnail_url: null, subscriber_count: null, view_count: null, video_count: null })
      );
  }, []);

  const connected = youtube?.connected ?? false;
  const maxViews = dailyViews ? Math.max(1, ...dailyViews.map((d) => d.views)) : 1;

  return (
    <div>
      <PageHeader title="Analytics" description="Views, watch time and revenue, pulled from your real connected channel." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Subscribers" value={connected ? formatCount(youtube!.subscriber_count ?? 0) : "—"} />
        <StatCard label="Views (30d)" value={connected && analytics ? formatCount(analytics.views_30d) : "—"} />
        <StatCard
          label="Watch time (hrs, 30d)"
          value={connected && analytics ? formatCount(Math.round(analytics.watch_time_minutes_30d / 60)) : "—"}
        />
        <StatCard label="Revenue (30d)" value={revenueTotal !== null ? `$${revenueTotal.toLocaleString()}` : "—"} />
      </div>

      {!connected && (
        <Card className="mt-6">
          <CardBody className="flex flex-col items-center gap-2 py-8 text-center">
            <Youtube className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Connect your YouTube channel to see real views, watch time and subscriber data here.
            </p>
            <Link href="/dashboard/publishing" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
              <Link2 className="h-3.5 w-3.5" /> Connect on Publishing Hub
            </Link>
          </CardBody>
        </Card>
      )}

      {connected && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-zinc-900 dark:text-white">Views by day (last 7 days)</h2>
            </CardHeader>
            <CardBody>
              {dailyViews === null || dailyViews.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-400">No view data yet.</p>
              ) : (
                <div className="flex items-end justify-between gap-2">
                  {dailyViews.map((d) => (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-32 w-full items-end rounded-md bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className="w-full rounded-md bg-brand-500"
                          style={{ height: `${Math.max(4, (d.views / maxViews) * 100)}%` }}
                          title={`${d.views} views`}
                        />
                      </div>
                      <span className="text-xs text-zinc-400">
                        {new Date(d.date).toLocaleDateString(undefined, { weekday: "short" })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-zinc-900 dark:text-white">Key metrics</h2>
            </CardHeader>
            <CardBody className="flex flex-col items-center gap-2 py-8 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                CPM, RPM, average retention and engagement rate require YouTube&apos;s monetary analytics scopes,
                which aren&apos;t wired up in this pass — not shown rather than estimated.
              </p>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
