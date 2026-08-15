"use client";

import { useEffect, useState } from "react";
import { Globe, Send, Link2, Loader2, Copy, Check, Info, Youtube, Upload, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  api,
  ApiError,
  PUBLISHING_PLATFORMS,
  PRIVACY_STATUSES,
  type PlatformVersion,
  type YouTubeStatus,
  type StorageFile,
} from "@/lib/api";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function formatCount(n: number) {
  return n.toLocaleString();
}

export default function PublishingPage() {
  const [content, setContent] = useState("");
  const [selected, setSelected] = useState<string[]>(["YouTube", "TikTok", "X"]);
  const [versions, setVersions] = useState<PlatformVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [youtube, setYoutube] = useState<YouTubeStatus | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectMessage, setConnectMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [videoFiles, setVideoFiles] = useState<StorageFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<number | "">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [privacyStatus, setPrivacyStatus] = useState<string>("private");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [published, setPublished] = useState<{ video_id: string; watch_url: string } | null>(null);

  async function loadYouTubeStatus() {
    try {
      setYoutube(await api.getYouTubeStatus());
    } catch {
      setYoutube({ connected: false, channel_id: null, channel_title: null, thumbnail_url: null, subscriber_count: null, view_count: null, video_count: null });
    }
  }

  async function loadVideoFiles() {
    try {
      const files = await api.listStorageFiles();
      setVideoFiles(files.filter((f) => f.content_type.startsWith("video/")));
    } catch {
      setVideoFiles([]);
    }
  }

  useEffect(() => {
    loadYouTubeStatus();
    loadVideoFiles();

    const params = new URLSearchParams(window.location.search);
    const yt = params.get("youtube");
    if (yt === "connected") {
      setConnectMessage({ type: "success", text: "Your YouTube channel is connected." });
    } else if (yt === "error") {
      setConnectMessage({ type: "error", text: "Could not connect your YouTube account. Please try again." });
    }
    if (yt) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  async function handleConnectYouTube() {
    setConnecting(true);
    setConnectMessage(null);
    try {
      const { authorize_url } = await api.getYouTubeAuthorizeUrl();
      window.location.href = authorize_url;
    } catch (err) {
      setConnectMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not reach the CreatorForge API.",
      });
      setConnecting(false);
    }
  }

  async function handleDisconnectYouTube() {
    await api.disconnectYouTube();
    await loadYouTubeStatus();
  }

  function toggle(platform: string) {
    setSelected((prev) => (prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]));
  }

  async function handleOptimize() {
    if (!content.trim()) {
      setError("Enter the title, description or caption you want to adapt first.");
      return;
    }
    if (selected.length === 0) {
      setError("Pick at least one platform.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.optimizeForPlatforms({ content, platforms: selected });
      setVersions(res.versions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the CreatorForge API.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePublish() {
    if (!selectedFileId) {
      setPublishError("Pick a video from Cloud Storage first.");
      return;
    }
    if (!title.trim()) {
      setPublishError("Give the video a title.");
      return;
    }
    setPublishing(true);
    setPublishError(null);
    setPublished(null);
    try {
      const res = await api.publishToYouTube({
        storage_file_id: Number(selectedFileId),
        title: title.trim(),
        description: description.trim() || undefined,
        privacy_status: privacyStatus,
      });
      setPublished(res);
    } catch (err) {
      setPublishError(err instanceof ApiError ? err.message : "Could not reach the CreatorForge API.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Publishing Hub"
        description="Adapt one piece of content into a tailored version for every platform you post to."
      />

      {connectMessage && (
        <Card className={`mb-6 ${connectMessage.type === "error" ? "border-amber-200 dark:border-amber-900" : ""}`}>
          <CardBody
            className={`text-sm ${connectMessage.type === "error" ? "text-amber-700 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}
          >
            {connectMessage.text}
          </CardBody>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <h2 className="font-semibold text-zinc-900 dark:text-white">Connect accounts</h2>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-100 p-3 dark:border-zinc-800">
            {youtube?.connected ? (
              <>
                <div className="flex items-center gap-3">
                  {youtube.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={youtube.thumbnail_url} alt="" className="h-9 w-9 shrink-0 rounded-lg" />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                      <Youtube className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">
                      {youtube.channel_title}
                    </span>
                    <span className="block text-xs text-zinc-400">
                      {formatCount(youtube.subscriber_count ?? 0)} subscribers
                    </span>
                  </div>
                </div>
                <Button size="sm" variant="outline" className="w-full gap-1" onClick={handleDisconnectYouTube}>
                  Disconnect
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                    <Youtube className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-medium text-zinc-900 dark:text-white">YouTube</span>
                    <span className="block text-xs text-zinc-400">Real OAuth login</span>
                  </div>
                </div>
                <Button size="sm" variant="outline" className="w-full gap-1" onClick={handleConnectYouTube} disabled={connecting}>
                  {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Connect
                </Button>
              </>
            )}
          </div>

          {PUBLISHING_PLATFORMS.filter((p) => p !== "YouTube").map((p) => (
            <div key={p} className="flex flex-col gap-3 rounded-xl border border-zinc-100 p-3 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-zinc-900 dark:text-white">{p}</span>
                  <span className="block text-xs text-zinc-400">OAuth not yet available</span>
                </div>
              </div>
              <Button size="sm" variant="outline" disabled className="w-full gap-1 opacity-50">
                <Link2 className="h-3.5 w-3.5" /> Connect
              </Button>
            </div>
          ))}
        </CardBody>
      </Card>

      {youtube?.connected && (
        <Card className="mb-6">
          <CardHeader className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-brand-600" />
            <h2 className="font-semibold text-zinc-900 dark:text-white">Publish to YouTube</h2>
          </CardHeader>
          <CardBody>
            {videoFiles.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No video files in Cloud Storage yet. Upload one from the Cloud Storage page first, then come back
                here to publish it.
              </p>
            ) : (
              <div className="space-y-3">
                <select
                  value={selectedFileId}
                  onChange={(e) => setSelectedFileId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
                >
                  <option value="">Select a video from Cloud Storage...</option>
                  {videoFiles.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.filename} ({(f.size_bytes / (1024 * 1024)).toFixed(1)} MB)
                    </option>
                  ))}
                </select>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Video title"
                  className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
                />
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Video description (optional)"
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent p-3 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
                />
                <div className="flex items-center justify-between gap-3">
                  <select
                    value={privacyStatus}
                    onChange={(e) => setPrivacyStatus(e.target.value)}
                    className="rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
                  >
                    {PRIVACY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <Button onClick={handlePublish} disabled={publishing} className="gap-2">
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Youtube className="h-4 w-4" />}
                    {publishing ? "Uploading..." : "Publish"}
                  </Button>
                </div>
                {publishError && <p className="text-sm text-red-600 dark:text-red-400">{publishError}</p>}
                {published && (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                    Published!{" "}
                    <a href={published.watch_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-medium underline">
                      Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader>
          <h2 className="font-semibold text-zinc-900 dark:text-white">Optimise content for each platform</h2>
        </CardHeader>
        <CardBody>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={5}
            placeholder="Paste a video title, description, or caption you'd like adapted for other platforms..."
            className="w-full resize-none rounded-lg border border-zinc-200 bg-transparent p-3 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
          />

          <div className="mt-3 flex flex-wrap gap-1.5">
            {PUBLISHING_PLATFORMS.map((p) => {
              const active = selected.includes(p);
              return (
                <button
                  key={p}
                  onClick={() => toggle(p)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-brand-600 text-white"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>

          {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

          <div className="mt-3 flex justify-end">
            <Button onClick={handleOptimize} disabled={loading} className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {loading ? "Optimising..." : "Optimise for selected platforms"}
            </Button>
          </div>
        </CardBody>
      </Card>

      {versions && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {versions.map((v) => (
            <Card key={v.platform}>
              <CardHeader className="flex items-center justify-between">
                <Badge tone="brand">{v.platform}</Badge>
                <CopyButton text={v.text} />
              </CardHeader>
              <CardBody>
                <p className="whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">{v.text}</p>
                <div className="mt-3 flex items-start gap-1.5 text-xs text-zinc-400">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {v.notes}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
