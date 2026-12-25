"""Read-only DNZ AI capability inventory and offline experiment report.

This module does not execute candidates, grant permissions, or apply changes.
All experiment scores are supplied by the operator and remain unverified here.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

CAPABILITIES = {
    "web_search": "src/ultron/tools/web_search.py",
    "code_interpreter": "src/ultron/tools/code_interpreter.py",
    "git": "src/ultron/tools/git_tool.py",
    "model_calls": "src/ultron/tools/llm_tool.py",
    "memory": "src/ultron/memory/service.py",
    "scheduler": "src/ultron/scheduler/scheduler.py",
    "sandbox": "src/ultron/sandbox/runner.py",
    "self_dev": "src/ultron/server/self_dev.py",
    "benchmark_gate": (
        "src/ultron/learning/spec_search/gate/benchmark_gate.py"
    ),
}


def inventory(root: Path) -> dict:
    """List source presence, not runtime readiness or granted privileges."""
    return {
        "kind": "source_inventory",
        "runtime_verified": False,
        "capabilities": {
            name: {"path": path, "source_present": (root / path).is_file()}
            for name, path in CAPABILITIES.items()
        },
    }


def _scores(data: dict) -> tuple[str, dict[str, float]]:
    if not isinstance(data, dict):
        raise ValueError("report must be an object")
    suite = data.get("suite")
    scores = data.get("scores")
    if not isinstance(suite, str) or not suite.strip():
        raise ValueError("suite must be a nonempty versioned identifier")
    if not isinstance(scores, dict) or not scores:
        raise ValueError("scores must be a nonempty case-to-score mapping")
    for key, value in scores.items():
        if not isinstance(key, str) or not key.strip():
            raise ValueError("invalid case identifier")
        if (
            type(value) not in (int, float)
            or not 0 <= value <= 1
            or not math.isfinite(value)
        ):
            raise ValueError("scores must be finite numbers in [0, 1]")
    return suite, scores


def compare(baseline: dict, candidate: dict) -> dict:
    """Compare identical case sets; never authorize an update."""
    suite, before = _scores(baseline)
    candidate_suite, after = _scores(candidate)
    if suite != candidate_suite or before.keys() != after.keys():
        raise ValueError("suite and case identifiers must match exactly")
    changes = {key: after[key] - before[key] for key in sorted(before)}
    regressions = [key for key, delta in changes.items() if delta < 0]
    improved = any(delta > 0 for delta in changes.values())
    return {
        "kind": "offline_comparison",
        "suite": suite,
        "case_count": len(changes),
        "mean_before": math.fsum(before.values()) / len(before),
        "mean_after": math.fsum(after.values()) / len(after),
        "case_deltas": changes,
        "regressions": regressions,
        "recommendation": (
            "review_candidate" if improved and not regressions else "hold"
        ),
        "evidence_verified": False,
        "human_review_required": True,
        "deployment_authorized": False,
    }


def _read_report(path: Path) -> dict:
    # Reject unusually large inputs before decoding; no code is loaded.
    with path.open("rb") as handle:
        raw = handle.read(1_000_001)
    if len(raw) > 1_000_000:
        raise ValueError("report exceeds 1 MB")
    return json.loads(raw)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    scan = commands.add_parser("inventory")
    scan.add_argument("root", type=Path)
    evaluate = commands.add_parser("compare")
    evaluate.add_argument("baseline", type=Path)
    evaluate.add_argument("candidate", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "inventory":
            report = inventory(args.root)
        else:
            report = compare(
                _read_report(args.baseline), _read_report(args.candidate)
            )
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
