"""Operator-started, bounded model smoke test for DNZ AI LAB.

Only fixed public questions are sent to an explicitly selected inference
engine. No tools or candidate code are executed. No updates are authorized.
"""

from __future__ import annotations

import argparse
import json
import re
import time
from typing import TYPE_CHECKING

from ultron.core.types import Message, Role
from ultron.learning.dnz_experiment import (
    MAX_ANSWER_CHARS,
    compare_records,
    evaluate,
    questions,
)

if TYPE_CHECKING:
    from ultron.engine._stubs import InferenceEngine

MAX_TOKENS = 64
TEMPERATURE = 0.0
SYSTEM = "Soruyu kısa, doğrudan ve yalnızca istenen cevapla yanıtla."


def _validate(engine_id: str, model: str, revision: str) -> None:
    for value in (engine_id, model):
        if not isinstance(value, str) or not value.strip() or len(value) > 200:
            raise ValueError("explicit engine and model identifiers required")
    if not isinstance(revision, str) or not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("revision must be a full lowercase Git commit SHA")


def collect(
    engine: InferenceEngine,
    *,
    engine_id: str,
    model: str,
    revision: str,
    allow_model_requests: bool = False,
) -> dict:
    """Collect one text answer per fixed question; fail closed on errors."""
    if allow_model_requests is not True:
        raise PermissionError("explicit consent for model requests required")
    _validate(engine_id, model, revision)
    if not engine.can_serve(model):
        raise ValueError("configured engine cannot serve the requested model")

    suite = questions()
    answers = {}
    elapsed_ms = {}
    for case in suite["cases"]:
        messages = [
            Message(role=Role.SYSTEM, content=SYSTEM),
            Message(role=Role.USER, content=case["prompt"]),
        ]
        started = time.monotonic()
        response = engine.generate(
            messages,
            model=model,
            temperature=TEMPERATURE,
            max_tokens=MAX_TOKENS,
            tools=[],
        )
        if (
            not isinstance(response, dict)
            or response.get("error")
            or response.get("tool_calls")
            or response.get("tool_results")
            or response.get("finish_reason") in ("tool_calls", "function_call")
        ):
            raise ValueError(f"invalid model response for {case['id']}")
        answer = response.get("content")
        if not isinstance(answer, str) or len(answer) > MAX_ANSWER_CHARS:
            raise ValueError(f"invalid answer for {case['id']}")
        answers[case["id"]] = answer
        elapsed_ms[case["id"]] = round((time.monotonic() - started) * 1000)

    record = {
        "suite": suite["suite"],
        "suite_sha256": suite["suite_sha256"],
        "revision": revision,
        "answers": answers,
        "settings": {
            "engine": engine_id,
            "model": model,
            "temperature": TEMPERATURE,
            "max_tokens": MAX_TOKENS,
            "system": SYSTEM,
        },
        "elapsed_ms": elapsed_ms,
        "model_requests": len(answers),
    }
    # Evaluate the collected answers rather than any provider-supplied score.
    return {
        "record": record,
        "evaluation": evaluate(record),
        "provider_identity_verified": False,
        "human_review_required": True,
        "deployment_authorized": False,
    }


def compare_collections(baseline: dict, candidate: dict) -> dict:
    """Require the same declared inference settings before comparing scores."""
    before = baseline.get("record")
    after = candidate.get("record")
    if not isinstance(before, dict) or not isinstance(after, dict):
        raise ValueError("both collections must contain answer records")
    settings = before.get("settings")
    if not isinstance(settings, dict) or settings != after.get("settings"):
        raise ValueError("inference settings must match")
    _validate(settings.get("engine"), settings.get("model"), before.get("revision"))
    if (
        settings.get("temperature") != TEMPERATURE
        or settings.get("max_tokens") != MAX_TOKENS
        or settings.get("system") != SYSTEM
    ):
        raise ValueError("unexpected experiment settings")
    return compare_records(before, after)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--allow-model-requests", action="store_true")
    args = parser.parse_args()
    if not args.allow_model_requests:
        parser.error("explicit consent required: --allow-model-requests")
    try:
        _validate(args.engine, args.model, args.revision)
    except ValueError as exc:
        parser.error(str(exc))

    from ultron.core.config import load_config
    from ultron.engine import get_engine

    resolved = get_engine(load_config(), engine_key=args.engine, model=args.model)
    if resolved is None:
        parser.error("requested engine unavailable; no fallback")
    _, engine = resolved
    try:
        report = collect(
            engine,
            engine_id=args.engine,
            model=args.model,
            revision=args.revision,
            allow_model_requests=True,
        )
    finally:
        engine.close()
    print(json.dumps(report, ensure_ascii=True, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
