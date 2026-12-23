"""Database migration script for LeaveEase (PostgreSQL / Neon & SQLite)."""

from database import Base, engine, ensure_sqlite_columns
import models  # noqa: F401 - registers ORM models with Base.metadata


def run_migrations() -> None:
    """Create missing tables and add any new columns idempotently."""
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    print(f"Migrations complete on dialect: {engine.dialect.name}")


if __name__ == "__main__":
    run_migrations()
