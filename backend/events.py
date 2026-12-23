"""Lightweight Server-Sent Events (SSE) broadcaster for real-time updates."""

import asyncio
import json
from typing import Any, Set


class EventBroker:
    """Manages connected SSE client queues and broadcasts JSON events."""

    def __init__(self) -> None:
        self._subscribers: Set[asyncio.Queue] = set()

    def subscribe(self) -> asyncio.Queue:
        """Register a new client queue."""
        queue: asyncio.Queue = asyncio.Queue(maxsize=100)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue) -> None:
        """Remove a client queue on disconnect."""
        self._subscribers.discard(queue)

    async def publish(self, event_type: str, data: dict[str, Any]) -> None:
        """Broadcast an event to all connected clients."""
        payload = json.dumps({"type": event_type, "data": data})
        dead: list[asyncio.Queue] = []
        for queue in self._subscribers:
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                dead.append(queue)
        for queue in dead:
            self._subscribers.discard(queue)


broker = EventBroker()
