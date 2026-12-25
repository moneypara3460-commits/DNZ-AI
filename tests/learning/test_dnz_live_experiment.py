import pytest

from ultron.learning import dnz_experiment as offline
from ultron.learning import dnz_live_experiment as lab


class FakeEngine:
    def __init__(self, responses=None, available=True):
        self.calls = []
        self.available = available
        if responses is None:
            responses = [{"content": answer} for _, _, answer in offline.CASES]
        self.responses = iter(responses)

    def can_serve(self, model):
        return self.available

    def generate(self, messages, **kwargs):
        self.calls.append((messages, kwargs))
        return next(self.responses)


def collect(engine, revision="a" * 40, model="test-model"):
    return lab.collect(
        engine,
        engine_id="test-engine",
        model=model,
        revision=revision,
        allow_model_requests=True,
    )


def test_fixed_questions_only_and_recomputed_scores():
    engine = FakeEngine()
    report = collect(engine)
    assert len(engine.calls) == len(offline.CASES) == 8
    assert report["evaluation"]["score_mean"] == 1
    assert not report["evaluation"]["runtime_verified"]
    assert not report["provider_identity_verified"]
    assert not report["deployment_authorized"]
    for (messages, kwargs), (_, prompt, answer) in zip(
        engine.calls, offline.CASES, strict=True
    ):
        assert messages[1].content == prompt
        assert messages[0].content == lab.SYSTEM
        assert kwargs["tools"] == []
        assert kwargs["max_tokens"] == 64
        assert kwargs["temperature"] == 0
        assert kwargs["model"] == "test-model"
        assert answer not in messages[0].content


def test_explicit_consent_and_revision_required():
    engine = FakeEngine()
    with pytest.raises(PermissionError):
        lab.collect(engine, engine_id="x", model="x", revision="a" * 40)
    with pytest.raises(ValueError):
        collect(engine, revision="main")
    assert engine.calls == []


def test_unavailable_engine_has_no_generation():
    engine = FakeEngine(available=False)
    with pytest.raises(ValueError):
        collect(engine)
    assert engine.calls == []


@pytest.mark.parametrize(
    "response",
    [
        None,
        {"error": True},
        {"content": "x", "tool_calls": [{"name": "shell"}]},
        {"content": "x", "tool_results": ["x"]},
        {"content": "x", "finish_reason": "function_call"},
        {"content": 42},
        {"content": "x" * 4097},
    ],
)
def test_invalid_response_stops_without_retry(response):
    engine = FakeEngine([response])
    with pytest.raises(ValueError):
        collect(engine)
    assert len(engine.calls) == 1


def test_comparison_requires_matching_settings():
    before = collect(FakeEngine())
    after = collect(FakeEngine(), revision="b" * 40, model="other")
    with pytest.raises(ValueError, match="settings"):
        lab.compare_collections(before, after)


def test_comparison_recomputes_instead_of_trusting_claims():
    before = collect(FakeEngine())
    after = collect(FakeEngine(), revision="b" * 40)
    after["record"]["answers"]["tr-01"] = "İstanbul"
    after["evaluation"]["score_mean"] = 1
    result = lab.compare_collections(before, after)
    assert result["recommendation"] == "hold"
    assert result["regressions"] == ["tr-01"]
    assert not result["deployment_authorized"]
