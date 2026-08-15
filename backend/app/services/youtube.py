from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.services.crypto import decrypt, encrypt

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"
YOUTUBE_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"
YOUTUBE_ANALYTICS_URL = "https://youtubeanalytics.googleapis.com/v2/reports"

SCOPES = " ".join(
    [
        "https://www.googleapis.com/auth/youtube.readonly",
        "https://www.googleapis.com/auth/youtube.upload",
        "https://www.googleapis.com/auth/yt-analytics.readonly",
    ]
)


class YouTubeConfigError(RuntimeError):
    pass


class YouTubeAPIError(RuntimeError):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _require_config() -> None:
    if not settings.youtube_client_id or not settings.youtube_client_secret:
        raise YouTubeConfigError("YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET are not configured on the server")


def build_authorize_url(state: str) -> str:
    _require_config()
    params = {
        "client_id": settings.youtube_client_id,
        "redirect_uri": settings.youtube_redirect_uri,
        "response_type": "code",
        "scope": SCOPES,
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


def _post_token(data: dict) -> dict:
    try:
        response = httpx.post(GOOGLE_TOKEN_URL, data=data, timeout=30.0)
    except httpx.RequestError as exc:
        raise YouTubeAPIError("Could not reach Google's OAuth server") from exc

    if response.status_code >= 400:
        raise YouTubeAPIError(f"Google OAuth error: {response.text[:300]}", status_code=502)

    return response.json()


def exchange_code(code: str) -> dict:
    _require_config()
    return _post_token(
        {
            "code": code,
            "client_id": settings.youtube_client_id,
            "client_secret": settings.youtube_client_secret,
            "redirect_uri": settings.youtube_redirect_uri,
            "grant_type": "authorization_code",
        }
    )


def refresh_access_token(refresh_token_value: str) -> dict:
    _require_config()
    return _post_token(
        {
            "refresh_token": refresh_token_value,
            "client_id": settings.youtube_client_id,
            "client_secret": settings.youtube_client_secret,
            "grant_type": "refresh_token",
        }
    )


def _get(url: str, access_token: str, params: dict | None = None) -> dict:
    try:
        response = httpx.get(url, headers={"Authorization": f"Bearer {access_token}"}, params=params, timeout=30.0)
    except httpx.RequestError as exc:
        raise YouTubeAPIError("Could not reach the YouTube API") from exc

    if response.status_code == 401:
        raise YouTubeAPIError("YouTube access token is invalid or expired", status_code=502)
    if response.status_code >= 400:
        raise YouTubeAPIError(f"YouTube API error: {response.text[:300]}", status_code=502)

    return response.json()


def fetch_channel(access_token: str) -> dict:
    data = _get(f"{YOUTUBE_API_BASE}/channels", access_token, {"part": "snippet,statistics", "mine": "true"})
    items = data.get("items") or []
    if not items:
        raise YouTubeAPIError("No YouTube channel found for this Google account", status_code=400)

    item = items[0]
    snippet = item["snippet"]
    stats = item["statistics"]
    return {
        "id": item["id"],
        "title": snippet["title"],
        "thumbnail_url": snippet.get("thumbnails", {}).get("default", {}).get("url"),
        "subscriber_count": int(stats.get("subscriberCount", 0)),
        "view_count": int(stats.get("viewCount", 0)),
        "video_count": int(stats.get("videoCount", 0)),
    }


def fetch_recent_analytics(access_token: str) -> dict:
    end = datetime.now(timezone.utc).date()
    start = end - timedelta(days=30)
    data = _get(
        YOUTUBE_ANALYTICS_URL,
        access_token,
        {
            "ids": "channel==MINE",
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "metrics": "views,estimatedMinutesWatched,subscribersGained",
        },
    )
    rows = data.get("rows") or [[0, 0, 0]]
    views, minutes, subs = rows[0]
    return {
        "views_30d": int(views),
        "watch_time_minutes_30d": int(minutes),
        "subscribers_gained_30d": int(subs),
    }


def fetch_daily_views(access_token: str) -> list[dict]:
    end = datetime.now(timezone.utc).date()
    start = end - timedelta(days=6)
    data = _get(
        YOUTUBE_ANALYTICS_URL,
        access_token,
        {
            "ids": "channel==MINE",
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "metrics": "views",
            "dimensions": "day",
        },
    )
    rows = data.get("rows") or []
    return [{"date": row[0], "views": int(row[1])} for row in rows]


def get_valid_access_token(connection, db) -> str:
    now = datetime.now(timezone.utc)
    expires_at = connection.token_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at > now + timedelta(seconds=60):
        return decrypt(connection.access_token)

    tokens = refresh_access_token(decrypt(connection.refresh_token))
    connection.access_token = encrypt(tokens["access_token"])
    connection.token_expires_at = now + timedelta(seconds=tokens["expires_in"])
    db.add(connection)
    db.commit()
    return tokens["access_token"]


def initiate_upload(
    access_token: str, title: str, description: str, privacy_status: str, content_type: str, content_length: int
) -> str:
    body = {
        "snippet": {"title": title, "description": description},
        "status": {"privacyStatus": privacy_status},
    }
    try:
        response = httpx.post(
            f"{YOUTUBE_UPLOAD_URL}?uploadType=resumable&part=snippet,status",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
                "X-Upload-Content-Type": content_type,
                "X-Upload-Content-Length": str(content_length),
            },
            json=body,
            timeout=30.0,
        )
    except httpx.RequestError as exc:
        raise YouTubeAPIError("Could not reach the YouTube API") from exc

    if response.status_code >= 400:
        raise YouTubeAPIError(f"YouTube upload could not be initiated: {response.text[:300]}", status_code=502)

    upload_url = response.headers.get("location")
    if not upload_url:
        raise YouTubeAPIError("YouTube did not return an upload URL", status_code=502)
    return upload_url


def upload_video_bytes(upload_url: str, content_type: str, raw_bytes: bytes) -> dict:
    try:
        response = httpx.put(
            upload_url,
            headers={"Content-Type": content_type},
            content=raw_bytes,
            timeout=120.0,
        )
    except httpx.RequestError as exc:
        raise YouTubeAPIError("Could not reach the YouTube API") from exc

    if response.status_code >= 400:
        raise YouTubeAPIError(f"YouTube upload failed: {response.text[:300]}", status_code=502)

    return response.json()
