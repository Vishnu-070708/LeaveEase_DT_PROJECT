"""Database configuration for LeaveEase: PostgreSQL (Neon) in production, SQLite locally."""

import os
from pathlib import Path
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "leaveease.db"

_raw_db_url = os.getenv("DATABASE_URL", "").strip()
if _raw_db_url:
    if _raw_db_url.startswith("postgres://"):
        _raw_db_url = _raw_db_url.replace("postgres://", "postgresql://", 1)
    SQLALCHEMY_DATABASE_URL = _raw_db_url
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
    )
else:
    SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL,
        connect_args={"check_same_thread": False},
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_sqlite_columns() -> None:
    """Safely add new columns to existing tables on SQLite or PostgreSQL."""
    migrations = {
        "users": [
            ("attendance_pct", "FLOAT NOT NULL DEFAULT 85.0"),
            ("password_hash", "VARCHAR(128)"),
            ("profile_photo", "TEXT"),
        ],
        "leave_requests": [
            ("attachment_size", "INTEGER"),
            ("attachment_mime", "VARCHAR(100)"),
            ("attendance_at_submission", "FLOAT"),
            ("low_attendance_flag", "BOOLEAN NOT NULL DEFAULT FALSE" if engine.dialect.name == "postgresql" else "BOOLEAN NOT NULL DEFAULT 0"),
            ("balance_exceed_note", "TEXT"),
            ("leave_days", "FLOAT NOT NULL DEFAULT 1.0"),
            ("proof_status", "VARCHAR(20) NOT NULL DEFAULT 'Pending'"),
            ("proof_verification_reason", "TEXT"),
            ("proof_verified_by", "INTEGER"),
            ("proof_verified_at", "TIMESTAMP" if engine.dialect.name == "postgresql" else "DATETIME"),
            ("proof_due", "BOOLEAN NOT NULL DEFAULT FALSE" if engine.dialect.name == "postgresql" else "BOOLEAN NOT NULL DEFAULT 0"),
            ("proof_due_at", "TIMESTAMP" if engine.dialect.name == "postgresql" else "DATETIME"),
            ("od_event_name", "VARCHAR(200)"),
            ("od_organiser", "VARCHAR(200)"),
            ("od_event_type", "VARCHAR(50)"),
            ("od_location", "VARCHAR(200)"),
            ("od_certificate", "TEXT"),
            ("od_certificate_name", "VARCHAR(200)"),
            ("od_certificate_due_at", "TIMESTAMP" if engine.dialect.name == "postgresql" else "DATETIME"),
            ("od_certificate_late", "BOOLEAN NOT NULL DEFAULT FALSE" if engine.dialect.name == "postgresql" else "BOOLEAN NOT NULL DEFAULT 0"),
        ],
    }
    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            for table, cols in migrations.items():
                exists = conn.execute(
                    text("SELECT to_regclass(:t)"),
                    {"t": table},
                ).scalar()
                if not exists:
                    continue
                for col_name, col_def in cols:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col_name} {col_def}"))
        else:
            for table, cols in migrations.items():
                existing = {
                    row[1]
                    for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
                }
                if not existing:
                    continue
                for col_name, col_def in cols:
                    if col_name not in existing:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))


def get_db():
    """Yield a database session per request and close it cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
