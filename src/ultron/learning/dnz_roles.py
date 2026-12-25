"""Offline, proposal-only handoff between three explicitly separated roles.

Role reports are untrusted text. No tools, model calls, code execution,
permissions or deployment actions are exposed by this module.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field

ROLES = ("researcher", "developer", "reviewer")
MAX_TEXT = 8000


def _validate_text(value: str) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > MAX_TEXT:
        raise ValueError("expected nonempty bounded text")
    return value


def _fingerprint(value: dict) -> str:
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


@dataclass
class ReviewPacket:
    """One finite, in-memory proposal session; no execution or approval API."""

    goal: str
    _reports: list[dict] = field(default_factory=list, init=False, repr=False)

    def __post_init__(self) -> None:
        self.goal = _validate_text(self.goal)

    @property
    def next_role(self) -> str | None:
        count = len(self._reports)
        return ROLES[count] if count < len(ROLES) else None

    def submit(self, role: str, report: str) -> None:
        """Accept operator-supplied text only in fixed role order."""
        if self.next_role is None or role != self.next_role:
            raise ValueError("role out of order or packet already complete")
        text = _validate_text(report)
        entry = {"role": role, "report": text}
        self._reports.append({**entry, "sha256": _fingerprint(entry)})

    def snapshot(self) -> dict:
        return {
            "goal": self.goal,
            "reports": [dict(item) for item in self._reports],
            "next_role": self.next_role,
            "state": (
                "awaiting_human_review" if self.next_role is None else "collecting"
            ),
            "human_review_required": True,
            "provenance_verified": False,
            "deployment_authorized": False,
        }
