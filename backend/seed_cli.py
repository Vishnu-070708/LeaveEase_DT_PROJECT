"""CLI command to migrate and seed demo data into the configured database."""

from database import SessionLocal
from migrate import run_migrations
from seed import reset_and_seed


def main() -> None:
    run_migrations()
    db = SessionLocal()
    try:
        stats = reset_and_seed(db)
        print(f"Seed complete: {stats}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
