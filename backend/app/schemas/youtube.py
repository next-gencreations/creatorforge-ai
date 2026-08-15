from pydantic import BaseModel, Field, field_validator

PRIVACY_STATUSES = ["private", "unlisted", "public"]


class YouTubeAuthorizeResponse(BaseModel):
    authorize_url: str


class YouTubeStatus(BaseModel):
    connected: bool
    channel_id: str | None = None
    channel_title: str | None = None
    thumbnail_url: str | None = None
    subscriber_count: int | None = None
    view_count: int | None = None
    video_count: int | None = None


class YouTubeAnalytics(BaseModel):
    views_30d: int
    watch_time_minutes_30d: int
    subscribers_gained_30d: int


class DailyViews(BaseModel):
    date: str
    views: int


class YouTubeDailyAnalytics(BaseModel):
    days: list[DailyViews]


class YouTubePublishRequest(BaseModel):
    storage_file_id: int
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=5000)
    privacy_status: str = Field(default="private")

    @field_validator("privacy_status")
    @classmethod
    def validate_privacy(cls, value: str) -> str:
        if value not in PRIVACY_STATUSES:
            raise ValueError(f"privacy_status must be one of: {', '.join(PRIVACY_STATUSES)}")
        return value


class YouTubePublishResponse(BaseModel):
    video_id: str
    watch_url: str
