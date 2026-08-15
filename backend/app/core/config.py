from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://creatorforge:creatorforge@localhost:5432/creatorforge"
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    cors_origins: list[str] = ["http://localhost:3000"]
    frontend_url: str = "http://localhost:3000"

    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5"

    storage_root: str = "uploads"
    storage_quota_bytes: int = 5 * 1024 * 1024 * 1024

    elevenlabs_api_key: str = ""
    elevenlabs_model: str = "eleven_multilingual_v2"

    youtube_client_id: str = ""
    youtube_client_secret: str = ""
    youtube_redirect_uri: str = "http://localhost:8000/oauth/youtube/callback"
    oauth_encryption_key: str = "dev-encryption-key-change-me"


settings = Settings()
