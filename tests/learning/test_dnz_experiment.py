import pytest

from ultron.learning import dnz_experiment as lab


def record(revision="a" * 40, **changes):
    answers = {key: correct for key, _, correct in lab.CASES}
    answers.update(changes)
    return {
        "suite": lab.SUITE,
        "suite_sha256": lab.questions()["suite_sha256"],
        "revision": revision,
        "answers": answers,
    }


def test_public_questions_exclude_answer_key():
    assert all(set(case) == {"id", "prompt"} for case in lab.questions()["cases"])


def test_deterministic_scoring_and_unverified_origin():
    sample = record(**{"tr-01": " ANKARA. ", "tr-02": "57"})
    sample["scores"] = {"tr-02": 1}
    result = lab.evaluate(sample)
    assert result == lab.evaluate(sample)
    assert result["score_mean"] == 7 / 8
    assert result["scores"]["tr-02"] == 0
    assert not result["provenance_verified"]
    assert not result["deployment_authorized"]


def test_improvement_only_recommends_review():
    before = record(**{"tr-02": "57"})
    after = record(revision="b" * 40)
    result = lab.compare_records(before, after)
    assert result["recommendation"] == "review_candidate"
    assert result["human_review_required"]
    assert not result["evidence_verified"]


def test_regression_blocks_even_if_another_case_improves():
    before = record(**{"tr-02": "57"})
    after = record(revision="b" * 40, **{"tr-03": "61"})
    assert lab.compare_records(before, after)["recommendation"] == "hold"


def test_missing_extra_or_nontext_answers_rejected():
    missing = record()
    del missing["answers"]["tr-02"]
    extra = record(extra="unexpected")
    for sample in (missing, extra, record(**{"tr-02": 56})):
        with pytest.raises(ValueError):
            lab.evaluate(sample)


def test_bad_suite_fingerprint_or_revision_rejected():
    for key, value in (
        ("suite", "other"),
        ("suite_sha256", "bad"),
        ("revision", "main"),
    ):
        sample = record()
        sample[key] = value
        with pytest.raises(ValueError):
            lab.evaluate(sample)


def test_same_revision_and_oversized_answer_rejected():
    with pytest.raises(ValueError):
        lab.compare_records(record(), record())
    with pytest.raises(ValueError):
        lab.evaluate(record(**{"tr-01": "x" * 4097}))


def test_duplicate_keys_and_large_files_rejected(tmp_path):
    path = tmp_path / "record.json"
    path.write_text('{"suite":"x","suite":"y"}', encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate"):
        lab._load(path)
    path.write_bytes(b"x" * (lab.MAX_INPUT_BYTES + 1))
    with pytest.raises(ValueError, match="too large"):
        lab._load(path)
