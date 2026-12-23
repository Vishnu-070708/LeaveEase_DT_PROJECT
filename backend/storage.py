"""External object storage helper: Vercel Blob in production, data URI fallback locally."""

import base64
import os
from typing import Optional
import uuid
import httpx
from fastapi import HTTPException


def upload_proof_file(raw: bytes, mime: str, filename: str, folder: str = "proofs") -> str:
    """Upload bytes to Vercel Blob if BLOB_READ_WRITE_TOKEN is set; else return base64 data URI."""
    token = os.getenv("BLOB_READ_WRITE_TOKEN", "").strip()
    if not token:
        encoded = base64.b64encode(raw).decode("utf-8")
        return f"data:{mime};base64,{encoded}"

    safe_name = "".join(c if c.isalnum() or c in "._-" else "_" for c in (filename or "file"))
    pathname = f"leaveease/{folder}/{uuid.uuid4().hex[:10]}-{safe_name}"
    url = f"https://blob.vercel-storage.com/{pathname}"
    headers = {
        "Authorization": f"Bearer {token}",
        "x-content-type": mime,
        "x-add-random-suffix": "1",
    }
    resp = httpx.put(url, content=raw, headers=headers, timeout=20.0)
    if resp.status_code not in (200, 201):
        raise HTTPException(
            status_code=502,
            detail=f"Object storage upload failed ({resp.status_code}).",
        )
    data = resp.json()
    return str(data["url"])


def fetch_proof_bytes(stored_value: str) -> tuple[bytes, Optional[str]]:
    """Retrieve bytes from a Vercel Blob URL or decode a local base64 data URI."""
    if stored_value.startswith("http://") or stored_value.startswith("https://"):
        token = os.getenv("BLOB_READ_WRITE_TOKEN", "").strip()
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        resp = httpx.get(stored_value, headers=headers, timeout=20.0)
        if resp.status_code != 200:
            raise HTTPException(status_code=404, detail="Stored file could not be retrieved.")
        return resp.content, resp.headers.get("content-type")

    if not stored_value.startswith("data:") or ";base64," not in stored_value:
        raise HTTPException(status_code=400, detail="Invalid stored attachment format.")
    header, b64_data = stored_value.split(";base64,", 1)
    mime = header[5:].lower().strip()
    return base64.b64decode(b64_data), mime
