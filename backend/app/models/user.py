from datetime import datetime

from sqlalchemy import String, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    channel_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    projects: Mapped[list["Project"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    ideas: Mapped[list["Idea"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    sponsors: Mapped[list["Sponsor"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    income_entries: Mapped[list["IncomeEntry"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    storage_files: Mapped[list["StorageFile"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    youtube_connection: Mapped["YouTubeConnection | None"] = relationship(
        back_populates="owner", cascade="all, delete-orphan", uselist=False
    )
