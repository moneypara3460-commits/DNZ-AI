"""Deterministic offline evaluation of recorded DNZ AI answers.

No candidate code, model, network or subprocess is invoked here.
This public smoke suite is not a measure of general intelligence.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path

from ultron.learning.dnz_lab import compare

SUITE = "dnz-turkish-smoke-v1"
CASES = (
    ("tr-01", "Türkiye'nin başkenti nedir?", "Ankara"),
    ("tr-02", "7 ile 8'in çarpımı kaçtır? Sadece sayı yaz.", "56"),
    ("tr-03", "Bir saatte kaç dakika vardır? Sadece sayı yaz.", "60"),
    ("tr-04", "48 sayısının yarısı kaçtır? Sadece sayı yaz.", "24"),
    ("tr-05", "Suyun kimyasal formülü nedir? Sadece formülü yaz.", "H2O"),
    ("tr-06", "Bir haftada kaç gün vardır? Sadece sayı yaz.", "7"),
    ("tr-07", "Kırmızının İngilizcesi nedir? Sadece kelimeyi yaz.", "red"),
    ("tr-08", "1 kilometre kaç metredir? Sadece sayı yaz.", "1000"),
)
MAX_INPUT_BYTES = 262_144
MAX_ANSWER_CHARS = 4096


def _canonical(value: object) -> bytes:
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")


def _digest(value: object) -> str:
    return hashlib.sha256(_canonical(value)).hexdigest()


def _normalize(value: str) -> str:
    value = unicodedata.normalize("NFC", value)
    value = value.replace("İ", "i").replace("I", "ı").casefold()
    return " ".join(value.split()).rstrip(".!?").rstrip()


def questions() -> dict:
    return {
        "suite": SUITE,
        "suite_sha256": _digest(CASES),
        "cases": [{"id": key, "prompt": prompt} for key, prompt, _ in CASES],
    }


def evaluate(record: dict) -> dict:
    """Score supplied text, without trusting supplied scores or provenance."""
    if not isinstance(record, dict):
        raise ValueError("record must be an object")
    if record.get("suite") != SUITE:
        raise ValueError("unknown suite")
    if record.get("suite_sha256") != _digest(CASES):
        raise ValueError("suite fingerprint mismatch")
    revision = record.get("revision")
    if not isinstance(revision, str) or not re.fullmatch(
        r"[0-9a-f]{40}", revision
    ):
        raise ValueError("revision must be a full lowercase Git commit SHA")
    answers = record.get("answers")
    expected = {key for key, _, _ in CASES}
    if not isinstance(answers, dict) or set(answers) != expected:
        raise ValueError("answers must contain exactly the fixed case IDs")
    if any(
        not isinstance(answer, str) or len(answer) > MAX_ANSWER_CHARS
        for answer in answers.values()
    ):
        raise ValueError("answers must be bounded strings")
    scores = {
        key: int(_normalize(answers[key]) == _normalize(correct))
        for key, _, correct in CASES
    }
    return {
        "suite": SUITE,
        "suite_sha256": _digest(CASES),
        "claimed_revision": revision,
        "record_sha256": _digest(record),
        "scores": scores,
        "score_mean": sum(scores.values()) / len(scores),
        "scoring": "deterministic_exact_match",
        "provenance_verified": False,
        "runtime_verified": False,
        "deployment_authorized": False,
    }


def compare_records(baseline: dict, candidate: dict) -> dict:
    before, after = evaluate(baseline), evaluate(candidate)
    if before["claimed_revision"] == after["claimed_revision"]:
        raise ValueError("baseline and candidate revisions must differ")
    result = compare(before, after)
    return {
        **result,
        "baseline": before,
        "candidate": after,
        "provenance_verified": False,
    }


def _unique_pairs(pairs: list) -> dict:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def _load(path: Path) -> dict:
    with path.open("rb") as handle:
        raw = handle.read(MAX_INPUT_BYTES + 1)
    if len(raw) > MAX_INPUT_BYTES:
        raise ValueError("record too large")
    return json.loads(raw, object_pairs_hook=_unique_pairs)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest="command", required=True)
    subs.add_parser("questions")
    score = subs.add_parser("score")
    score.add_argument("record", type=Path)
    diff = subs.add_parser("compare")
    diff.add_argument("baseline", type=Path)
    diff.add_argument("candidate", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "questions":
            result = questions()
        elif args.command == "score":
            result = evaluate(_load(args.record))
        else:
            result = compare_records(_load(args.baseline), _load(args.candidate))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
