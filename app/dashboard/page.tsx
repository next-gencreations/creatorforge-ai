"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Film, ArrowRight, Youtube, Link2 } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { api, type Project, type YouTubeStatus, type YouTubeAnalytics } from "@/lib/api";

const statusTone: Record<Project["status"], "default" | "success" | "warning" | "brand"> = {
  draft: "default",
  processing: "warning",
  ready: "brand",
  published: "success",
};

function formatCount(n: number) {
  return n.toLocaleString();
}

export default function DashboardOverview() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [youtube, setYoutube] = useState<YouTubeStatus | null>(null);
  const [analytics, setAnalytics] = useState<YouTubeAnalytics | null>(null);
  const [revenueTotal, setRevenueTotal] = useState<number | null>(null);

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => setProjects([]));
    api.getRevenueSummary().then((s) => setRevenueTotal(s.total)).catch(() => setRevenueTotal(0));
    api
      .getYouTubeStatus()
      .then((status) => {
        setYoutube(status);
        if (status.connected) {
          api.getYouTubeAnalytics().then(setAnalytics).catch(() => setAnalytics(null));
        }
      })
      .catch(() => setYoutube({ connected: false, channel_id: null, channel_title: null, thumbnail_url: null, subscriber_count: null, view_count: null, video_count: null }));
  }, []);

  const connected = youtube?.connected ?? false;

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Your channel at a glance."
        action={
          <Link href="/dashboard/editor">
            <button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700">
              <Film className="h-4 w-4" /> New project
            </button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Subscribers" value={connected ? formatCount(youtube!.subscriber_count ?? 0) : "—"} />
        <StatCard label="Views (30d)" value={connected && analytics ? formatCount(analytics.views_30d) : "—"} />
        <StatCard
          label="Watch time (hrs, 30d)"
          value={connected && analytics ? formatCount(Math.round(analytics.watch_time_minutes_30d / 60)) : "—"}
        />
        <StatCard label="Revenue (30d)" value={revenueTotal !== null ? `$${revenueTotal.toLocaleString()}` : "—"} />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex items-center justify-between">
            <h2 className="font-semibold text-zinc-900 dark:text-white">Recent projects</h2>
            <Link href="/dashboard/editor" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardBody>
            {projects === null ? (
              <p className="py-8 text-center text-sm text-zinc-400">Loading projects...</p>
            ) : projects.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No projects yet.</p>
                <Link href="/dashboard/editor" className="mt-2 inline-block text-sm font-medium text-brand-600 hover:text-brand-700">
                  Create your first project →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {projects.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-white">{p.title}</p>
                      <p className="text-xs text-zinc-400">{new Date(p.created_at).toLocaleDateString()}</p>
                    </div>
                    <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold text-zinc-900 dark:text-white">Your YouTube channel</h2>
          </CardHeader>
          <CardBody>
            {connected ? (
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                {youtube!.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={youtube!.thumbnail_url} alt="" className="h-14 w-14 rounded-full" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                    <Youtube className="h-6 w-6" />
                  </div>
                )}
                <p className="text-sm font-medium text-zinc-900 dark:text-white">{youtube!.channel_title}</p>
                <p className="text-xs text-zinc-400">
                  {formatCount(youtube!.subscriber_count ?? 0)} subscribers · {formatCount(youtube!.video_count ?? 0)} videos
                </p>
                <Link href="/dashboard/publishing" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                  Manage on Publishing Hub →
                </Link>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <Youtube className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Connect your YouTube channel to see real subscriber, view and watch-time stats here.
                </p>
                <Link href="/dashboard/publishing" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
                  <Link2 className="h-3.5 w-3.5" /> Connect on Publishing Hub
                </Link>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <h2 className="font-semibold text-zinc-900 dark:text-white">AI Growth Coach</h2>
        </CardHeader>
        <CardBody className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Tell your coach what's going on with your channel and get tailored content ideas and priorities.
          </p>
          <Link href="/dashboard/growth-coach" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            Get advice →
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
