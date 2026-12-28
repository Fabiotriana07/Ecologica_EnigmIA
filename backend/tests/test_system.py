from fastapi.testclient import TestClient

from app.core.errors import translate_validation_errors


def test_health_ok(client: TestClient) -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "db": "ok"}
    assert res.headers["X-Request-ID"]
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"


def test_unknown_route_uses_error_envelope(client: TestClient) -> None:
    res = client.get("/api/v1/no-existe")
    assert res.status_code == 404
    body = res.json()
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["message"]
    assert body["error"]["request_id"] == res.headers["X-Request-ID"]


def test_request_id_is_propagated(client: TestClient) -> None:
    res = client.get("/api/v1/health", headers={"X-Request-ID": "abc123"})
    assert res.headers["X-Request-ID"] == "abc123"


def test_translate_validation_errors_in_spanish() -> None:
    errors = [
        {"type": "missing", "loc": ("body", "email"), "msg": "Field required"},
        {
            "type": "string_too_short",
            "loc": ("body", "password"),
            "msg": "short",
            "ctx": {"min_length": 8},
        },
        {
            "type": "greater_than_equal",
            "loc": ("body", "price"),
            "msg": "x",
            "ctx": {"ge": 1000},
        },
        {"type": "value_error", "loc": ("body", "title"), "msg": "Value error, Muy corto."},
        {"type": "algo_raro", "loc": ("query", "page"), "msg": "?"},
    ]
    fields = translate_validation_errors(errors)
    assert fields == {
        "email": "Este campo es obligatorio.",
        "password": "Debe tener al menos 8 caracteres.",
        "price": "Debe ser mayor o igual a 1.000.",
        "title": "Muy corto.",
        "page": "Valor no válido.",
    }


def test_cors_allows_frontend_origin(client: TestClient) -> None:
    res = client.options(
        "/api/v1/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert res.headers.get("access-control-allow-credentials") == "true"
