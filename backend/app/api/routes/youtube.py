import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.errors import raise_for_youtube_error
from app.core.config import settings
from app.core.security import create_short_lived_token, decode_access_token
from app.db.session import get_db
from app.models.storage_file import StorageFile
from app.models.user import User
from app.models.youtube_connection import YouTubeConnection
from app.schemas.youtube import (
    DailyViews,
    YouTubeAnalytics,
    YouTubeAuthorizeResponse,
    YouTubeDailyAnalytics,
    YouTubePublishRequest,
    YouTubePublishResponse,
    YouTubeStatus,
)
from app.services.crypto import encrypt
from app.services.youtube import (
    build_authorize_url,
    exchange_code,
    fetch_channel,
    fetch_daily_views,
    fetch_recent_analytics,
    get_valid_access_token,
    initiate_upload,
    upload_video_bytes,
)

router = APIRouter(tags=["youtube"])


@router.get("/youtube/authorize", response_model=YouTubeAuthorizeResponse)
def authorize(current_user: User = Depends(get_current_user)):
    state = create_short_lived_token(current_user.email, minutes=10)
    try:
        url = build_authorize_url(state)
    except Exception as exc:
        raise_for_youtube_error(exc)

    return YouTubeAuthorizeResponse(authorize_url=url)


@router.get("/oauth/youtube/callback")
def callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
):
    if error or not code or not state:
        return RedirectResponse(f"{settings.frontend_url}/dashboard/publishing?youtube=error")

    email = decode_access_token(state)
    if email is None:
        return RedirectResponse(f"{settings.frontend_url}/dashboard/publishing?youtube=error")

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        return RedirectResponse(f"{settings.frontend_url}/dashboard/publishing?youtube=error")

    try:
        tokens = exchange_code(code)
        channel = fetch_channel(tokens["access_token"])
    except Exception:
        return RedirectResponse(f"{settings.frontend_url}/dashboard/publishing?youtube=error")

    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == user.id).first()
    if connection is None:
        connection = YouTubeConnection(owner_id=user.id)
        db.add(connection)

    connection.channel_id = channel["id"]
    connection.channel_title = channel["title"]
    connection.thumbnail_url = channel["thumbnail_url"]
    connection.access_token = encrypt(tokens["access_token"])
    connection.refresh_token = encrypt(tokens["refresh_token"])
    connection.token_expires_at = datetime.now(timezone.utc) + timedelta(seconds=tokens["expires_in"])
    db.commit()

    return RedirectResponse(f"{settings.frontend_url}/dashboard/publishing?youtube=connected")


@router.get("/youtube/status", response_model=YouTubeStatus)
def get_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == current_user.id).first()
    if connection is None:
        return YouTubeStatus(connected=False)

    try:
        access_token = get_valid_access_token(connection, db)
        channel = fetch_channel(access_token)
    except Exception as exc:
        raise_for_youtube_error(exc)

    return YouTubeStatus(
        connected=True,
        channel_id=connection.channel_id,
        channel_title=channel["title"],
        thumbnail_url=channel["thumbnail_url"],
        subscriber_count=channel["subscriber_count"],
        view_count=channel["view_count"],
        video_count=channel["video_count"],
    )


@router.delete("/youtube/disconnect", status_code=status.HTTP_204_NO_CONTENT)
def disconnect(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == current_user.id).first()
    if connection is not None:
        db.delete(connection)
        db.commit()


@router.get("/youtube/analytics", response_model=YouTubeAnalytics)
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == current_user.id).first()
    if connection is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Connect your YouTube channel first")

    try:
        access_token = get_valid_access_token(connection, db)
        data = fetch_recent_analytics(access_token)
    except Exception as exc:
        raise_for_youtube_error(exc)

    return YouTubeAnalytics(**data)


@router.get("/youtube/analytics/daily", response_model=YouTubeDailyAnalytics)
def get_daily_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == current_user.id).first()
    if connection is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Connect your YouTube channel first")

    try:
        access_token = get_valid_access_token(connection, db)
        days = fetch_daily_views(access_token)
    except Exception as exc:
        raise_for_youtube_error(exc)

    return YouTubeDailyAnalytics(days=[DailyViews(**d) for d in days])


@router.post("/youtube/publish", response_model=YouTubePublishResponse)
def publish(
    data: YouTubePublishRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    connection = db.query(YouTubeConnection).filter(YouTubeConnection.owner_id == current_user.id).first()
    if connection is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Connect your YouTube channel first")

    file = (
        db.query(StorageFile)
        .filter(StorageFile.id == data.storage_file_id, StorageFile.owner_id == current_user.id)
        .first()
    )
    if file is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    if not file.content_type.startswith("video/"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Selected file is not a video")
    if not os.path.isfile(file.storage_path):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File is no longer available on disk")

    with open(file.storage_path, "rb") as fh:
        raw_bytes = fh.read()

    try:
        access_token = get_valid_access_token(connection, db)
        upload_url = initiate_upload(
            access_token, data.title, data.description, data.privacy_status, file.content_type, len(raw_bytes)
        )
        result = upload_video_bytes(upload_url, file.content_type, raw_bytes)
    except Exception as exc:
        raise_for_youtube_error(exc)

    video_id = result["id"]
    return YouTubePublishResponse(video_id=video_id, watch_url=f"https://www.youtube.com/watch?v={video_id}")
