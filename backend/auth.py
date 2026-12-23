"""JWT authentication and role-based access helpers for LeaveEase."""

from datetime import datetime, timedelta, timezone
import hashlib
import os
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from database import get_db
from models import User

_env_secret = os.getenv("JWT_SECRET", "").strip()
if not _env_secret:
    if os.getenv("VERCEL") or os.getenv("ENV") == "production":
        raise RuntimeError("JWT_SECRET environment variable must be set in production.")
    _env_secret = "dev-only-insecure-secret-do-not-use-in-prod"

SECRET_KEY = _env_secret
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24


def hash_password(password: str) -> str:
    """Hash a password with SHA-256 for demo authentication."""
    return hashlib.sha256(f"leaveease:{password}".encode("utf-8")).hexdigest()


def verify_password(password: str, password_hash: Optional[str]) -> bool:
    """Verify a password against its stored hash."""
    if not password_hash:
        return False
    return hash_password(password) == password_hash

security = HTTPBearer(auto_error=False)


def create_access_token(user: User) -> str:
    """Create a signed JWT containing user id and role."""
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "name": user.name,
        "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_EXPIRE_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    """Decode and validate a JWT token."""
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token",
        ) from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated User from the Authorization header."""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_token(credentials.credentials)
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


def require_roles(*allowed_roles: str):
    """FastAPI dependency enforcing that the current user has one of allowed_roles."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires role: {', '.join(allowed_roles)}",
            )
        return user

    return checker
