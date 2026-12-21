import importlib
import json
import logging
import sys
from unittest.mock import AsyncMock, MagicMock

import pytest

from core.secrets import load_ssm_parameters
from models.graph import GraphResponse, Node
from services import ai_router

ORIGIN = "https://synapse-six-inky.vercel.app"


def url_event(method="GET", path="/api/health", body=None, ip="203.0.113.7", headers=None):
    """Evento no formato da Lambda Function URL (payload 2.0)."""
    return {
        "version": "2.0",
        "routeKey": "$default",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"content-type": "application/json", "host": "x.lambda-url.us-east-1.on.aws", **(headers or {})},
        "requestContext": {
            "domainName": "x.lambda-url.us-east-1.on.aws",
            "http": {"method": method, "path": path, "protocol": "HTTP/1.1", "sourceIp": ip, "userAgent": "test"},
            "requestId": "id",
            "routeKey": "$default",
            "stage": "$default",
        },
        "body": json.dumps(body) if body is not None else None,
        "isBase64Encoded": False,
    }


@pytest.fixture
def handler(monkeypatch):
    monkeypatch.delenv("SSM_PARAMETER_PATH", raising=False)
    prewarm = MagicMock()
    monkeypatch.setattr("core.ai.prewarm_models", prewarm)
    sys.modules.pop("lambda_handler", None)
    module = importlib.import_module("lambda_handler")
    prewarm.assert_called_once()
    yield lambda event: module.handler(event, None)
    module.asyncio.get_event_loop().close()
    module.asyncio.set_event_loop(None)
    sys.modules.pop("lambda_handler", None)


@pytest.fixture
def graph_ai(monkeypatch):
    mock = AsyncMock(return_value=GraphResponse(nodes=[Node(id="a", label="Entropia", summary="")], edges=[]))
    monkeypatch.setattr("routers.graph.generate_graph_from_query", mock)
    return mock


def test_health_through_function_url(handler):
    response = handler(url_event())
    assert response["statusCode"] == 200
    assert json.loads(response["body"])["status"] == "ok"


def test_consecutive_requests_share_the_instance_cache(handler, graph_ai):
    event = url_event("POST", "/api/generate-graph", {"query": "Entropia"}, headers={"origin": ORIGIN})
    responses = [handler(event) for _ in range(2)]

    assert [r["statusCode"] for r in responses] == [200, 200]
    assert responses[0]["headers"]["access-control-allow-origin"] == ORIGIN
    graph_ai.assert_awaited_once()


def test_forged_forwarded_for_does_not_bypass_the_rate_limit(handler, graph_ai):
    def call(i, ip):
        headers = {"x-forwarded-for": f"10.0.0.{i}"}
        return handler(url_event("POST", "/api/generate-graph", {"query": f"q{i}"}, ip, headers))["statusCode"]

    assert [call(i, "203.0.113.7") for i in range(6)] == [200] * 5 + [429]
    assert call(9, "203.0.113.8") == 200


def test_ssm_parameters_fill_only_known_and_missing_variables(monkeypatch):
    monkeypatch.setenv("SSM_PARAMETER_PATH", "/synapse/prod")
    monkeypatch.setenv("GOOGLE_API_KEY", "from-env")
    # setenv + delenv: garante que o monkeypatch desfaça o que load_ssm_parameters gravar.
    monkeypatch.setenv("REDIS_URL", "x")
    monkeypatch.delenv("REDIS_URL")
    names = {"GOOGLE_API_KEY": "from-ssm", "REDIS_URL": "rediss://r", "PATH_HACK": "no"}
    ssm = MagicMock()
    ssm.get_paginator.return_value.paginate.return_value = [
        {"Parameters": [{"Name": f"/synapse/prod/{k}", "Value": v}]} for k, v in names.items()
    ]
    monkeypatch.setitem(sys.modules, "boto3", MagicMock(client=MagicMock(return_value=ssm)))

    load_ssm_parameters()

    import os

    assert os.environ["GOOGLE_API_KEY"] == "from-env"
    assert os.environ["REDIS_URL"] == "rediss://r"
    assert "PATH_HACK" not in os.environ


async def test_ai_logs_carry_the_fields_used_by_the_metric_filters(caplog):
    """Os filtros de métrica do template.yaml dependem destes nomes."""

    class Chain:
        def __init__(self, model):
            self.model = model

        async def ainvoke(self, _):
            if self.model != "good":
                raise RuntimeError("503 UNAVAILABLE")
            return "ok"

    with caplog.at_level(logging.INFO), pytest.MonkeyPatch.context() as mp:
        mp.setattr(ai_router.config, "AI_MODEL_NAME", "bad")
        mp.setattr(ai_router.config, "AI_FALLBACK_MODELS", ["good"])
        await ai_router.run_with_fallback(Chain, {})
        mp.setattr(ai_router.config, "AI_FALLBACK_MODELS", [])
        with pytest.raises(ai_router.AIUnavailableError):
            await ai_router.run_with_fallback(Chain, {})

    events = [(r.event, getattr(r, "outcome", None)) for r in caplog.records if hasattr(r, "event")]
    assert events == [("ai_call", "error"), ("ai_call", "ok"), ("ai_call", "error"), ("ai_unavailable", None)]
    assert all(isinstance(r.duration_ms, int) for r in caplog.records if getattr(r, "event", "") == "ai_call")
