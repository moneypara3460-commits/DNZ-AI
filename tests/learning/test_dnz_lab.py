import pytest

from ultron.learning.dnz_lab import compare, inventory


def report(**scores):
    return {"suite": "demo-v1", "scores": scores}


def test_inventory_does_not_claim_runtime_readiness(tmp_path):
    path = tmp_path / "src/ultron/tools/web_search.py"
    path.parent.mkdir(parents=True)
    path.write_text("raise RuntimeError('must not execute')", encoding="utf-8")
    result = inventory(tmp_path)
    assert result["capabilities"]["web_search"]["source_present"]
    assert not result["capabilities"]["self_dev"]["source_present"]
    assert not result["runtime_verified"]


def test_improvement_only_recommends_review():
    result = compare(report(a=0.4, b=1), report(a=0.7, b=1))
    assert result["recommendation"] == "review_candidate"
    assert result["mean_after"] > result["mean_before"]
    assert result["human_review_required"]
    assert not result["deployment_authorized"]
    assert not result["evidence_verified"]


def test_any_regression_blocks_recommendation():
    result = compare(report(a=0, b=1), report(a=1, b=0.9))
    assert result["recommendation"] == "hold"
    assert result["regressions"] == ["b"]


def test_equal_results_hold():
    assert compare(report(a=1), report(a=1))["recommendation"] == "hold"


def test_different_suites_or_cases_rejected():
    with pytest.raises(ValueError):
        compare(report(a=1), report(b=1))
    with pytest.raises(ValueError):
        compare(report(a=1), {"suite": "demo-v2", "scores": {"a": 1}})


@pytest.mark.parametrize("bad", [True, -1, 2, float("nan"), float("inf"), "1"])
def test_invalid_scores_rejected(bad):
    with pytest.raises(ValueError):
        compare(report(a=0), report(a=bad))


def test_empty_report_rejected():
    with pytest.raises(ValueError):
        compare(report(), report())
