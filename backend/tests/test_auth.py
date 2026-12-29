import re
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.security import create_access_token
from app.email.sender import OUTBOX
from app.models.user import RefreshToken, User, UserStatus
from tests.factories import DEFAULT_PASSWORD, auth_headers

REGISTER = {
    "email": "Nueva.Persona@Example.com ",
    "password": "Segura123",
    "full_name": "Nueva Persona",
}


@pytest.fixture(autouse=True)
def _clear_outbox() -> None:
    OUTBOX.clear()


def _token_from_outbox(kind: str) -> str:
    for email in reversed(OUTBOX):
        match = re.search(rf"/{kind}\?token=([\w-]+)", email.text)
        if match:
            return match.group(1)
    raise AssertionError("no se envió el correo esperado")


def _refresh(client: TestClient) -> Any:
    return client.post("/api/v1/auth/refresh")


# --- Registro ---------------------------------------------------------------------------------


def test_register_creates_session_and_sends_verification(client: TestClient) -> None:
    res = client.post("/api/v1/auth/register", json=REGISTER)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["access_token"]
    assert body["user"]["email"] == "nueva.persona@example.com"
    assert body["user"]["display_name"] == "Nueva"
    assert body["user"]["email_verified"] is False
    assert "password_hash" not in body["user"]
    assert "refresh_token" in res.cookies
    assert "httponly" in res.headers["set-cookie"].lower()
    assert len(OUTBOX) == 1
    assert "/verificar?token=" in OUTBOX[0].text


def test_testing_outbox_exposes_emails_only_for_that_address(client: TestClient) -> None:
    client.post("/api/v1/auth/register", json=REGISTER)
    res = client.get("/api/v1/testing/outbox", params={"to": "NUEVA.persona@example.com"})
    assert res.status_code == 200
    emails = res.json()
    assert len(emails) == 1
    assert "/verificar?token=" in emails[0]["text"]
    other = client.get("/api/v1/testing/outbox", params={"to": "otra@example.com"})
    assert other.json() == []
    # No aparece en el esquema OpenAPI que consume el frontend.
    assert "/api/v1/testing/outbox" not in client.get("/openapi.json").json()["paths"]


def test_register_duplicate_email(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="nueva.persona@example.com")
    res = client.post("/api/v1/auth/register", json=REGISTER)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "EMAIL_TAKEN"
    assert "email" in res.json()["error"]["fields"]


@pytest.mark.parametrize(
    ("password", "message"),
    [
        ("corta1", "Debe tener al menos 8 caracteres."),
        ("sololetras", "Debe incluir al menos una letra y un número."),
        ("12345678", "Debe incluir al menos una letra y un número."),
    ],
)
def test_register_password_policy(client: TestClient, password: str, message: str) -> None:
    res = client.post("/api/v1/auth/register", json={**REGISTER, "password": password})
    assert res.status_code == 422
    assert res.json()["error"]["fields"]["password"] == message


def test_register_invalid_email_in_spanish(client: TestClient) -> None:
    res = client.post("/api/v1/auth/register", json={**REGISTER, "email": "no-es-correo"})
    assert res.status_code == 422
    assert res.json()["error"]["fields"]["email"] == "Ingresa un correo válido."


# --- Login ------------------------------------------------------------------------------------


def test_login_ok(client: TestClient, make_user: Callable[..., User]) -> None:
    user = make_user(email="ana@example.com")
    res = client.post(
        "/api/v1/auth/login", json={"email": "ANA@example.com", "password": DEFAULT_PASSWORD}
    )
    assert res.status_code == 200
    assert res.json()["user"]["id"] == user.id
    assert "refresh_token" in res.cookies


@pytest.mark.parametrize("email", ["ana@example.com", "noexiste@example.com"])
def test_login_wrong_credentials_generic_message(
    client: TestClient, make_user: Callable[..., User], email: str
) -> None:
    make_user(email="ana@example.com")
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "Incorrecta1"})
    assert res.status_code == 401
    assert res.json()["error"] == {
        "code": "INVALID_CREDENTIALS",
        "message": "Correo o contraseña incorrectos.",
        "request_id": res.headers["X-Request-ID"],
    }


def test_login_suspended(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="ana@example.com", status=UserStatus.suspended)
    res = client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


# --- Refresh ----------------------------------------------------------------------------------


def test_refresh_rotates_token(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="ana@example.com")
    client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    first = client.cookies.get("refresh_token")
    res = _refresh(client)
    assert res.status_code == 200
    assert res.json()["access_token"]
    second = client.cookies.get("refresh_token")
    assert second
    assert second != first


def test_refresh_reuse_revokes_family(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    make_user(email="ana@example.com")
    client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    stolen = client.cookies.get("refresh_token")
    assert _refresh(client).status_code == 200
    current = client.cookies.get("refresh_token")

    # Alguien reusa el token viejo: se revoca toda la familia.
    client.cookies.clear()
    client.cookies.set("refresh_token", stolen, path="/api/v1/auth")
    res = _refresh(client)
    assert res.status_code == 401
    client.cookies.clear()
    client.cookies.set("refresh_token", current, path="/api/v1/auth")
    assert _refresh(client).status_code == 401
    db.expire_all()
    assert all(t.revoked_at is not None for t in db.query(RefreshToken).all())


def test_refresh_without_cookie(client: TestClient) -> None:
    res = _refresh(client)
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHENTICATED"


def test_refresh_rejects_foreign_origin(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="ana@example.com")
    client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    res = client.post("/api/v1/auth/refresh", headers={"Origin": "https://malicioso.example"})
    assert res.status_code == 403


def test_logout_revokes_refresh(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="ana@example.com")
    client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    token = client.cookies.get("refresh_token")
    assert client.post("/api/v1/auth/logout").status_code == 204
    client.cookies.set("refresh_token", token, path="/api/v1/auth")
    assert _refresh(client).status_code == 401


# --- Acceso con token -------------------------------------------------------------------------


def test_me_requires_auth(client: TestClient) -> None:
    res = client.get("/api/v1/users/me")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHENTICATED"


def test_expired_access_token(client: TestClient, make_user: Callable[..., User]) -> None:
    import jwt

    from app.core.config import settings

    user = make_user()
    expired = jwt.encode(
        {
            "sub": str(user.id),
            "role": "user",
            "typ": "access",
            "exp": int((utcnow() - timedelta(minutes=1)).timestamp()),
        },
        settings.secret_key,
        algorithm="HS256",
    )
    res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {expired}"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_suspension_takes_effect_with_valid_token(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    user = make_user()
    headers = auth_headers(user)
    assert client.get("/api/v1/users/me", headers=headers).status_code == 200
    user.status = UserStatus.suspended
    db.commit()
    res = client.get("/api/v1/users/me", headers=headers)
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


def test_tampered_token(client: TestClient, make_user: Callable[..., User]) -> None:
    user = make_user()
    token = create_access_token(user.id, "user") + "x"
    res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


# --- Verificación de correo ------------------------------------------------------------------


def test_verify_email_flow(client: TestClient) -> None:
    res = client.post("/api/v1/auth/register", json=REGISTER)
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    token = _token_from_outbox("verificar")
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 204
    assert client.get("/api/v1/users/me", headers=headers).json()["email_verified"] is True
    # Un solo uso
    again = client.post("/api/v1/auth/verify-email", json={"token": token})
    assert again.status_code == 404
    assert again.json()["error"]["code"] == "TOKEN_INVALID"


def test_resend_verification_invalidates_previous(client: TestClient) -> None:
    res = client.post("/api/v1/auth/register", json=REGISTER)
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    old = _token_from_outbox("verificar")
    assert client.post("/api/v1/auth/resend-verification", headers=headers).status_code == 204
    new = _token_from_outbox("verificar")
    assert new != old
    assert client.post("/api/v1/auth/verify-email", json={"token": old}).status_code == 404
    assert client.post("/api/v1/auth/verify-email", json={"token": new}).status_code == 204


# --- Contraseñas ------------------------------------------------------------------------------


def test_forgot_password_always_204(client: TestClient, make_user: Callable[..., User]) -> None:
    make_user(email="ana@example.com")
    for email in ("ana@example.com", "noexiste@example.com"):
        res = client.post("/api/v1/auth/forgot-password", json={"email": email})
        assert res.status_code == 204
    assert len(OUTBOX) == 1


def test_reset_password_revokes_sessions(
    client: TestClient, make_user: Callable[..., User]
) -> None:
    make_user(email="ana@example.com")
    client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": DEFAULT_PASSWORD}
    )
    session_cookie = client.cookies.get("refresh_token")
    client.post("/api/v1/auth/forgot-password", json={"email": "ana@example.com"})
    token = _token_from_outbox("restablecer")
    res = client.post(
        "/api/v1/auth/reset-password", json={"token": token, "new_password": "NuevaClave9"}
    )
    assert res.status_code == 204
    client.cookies.set("refresh_token", session_cookie, path="/api/v1/auth")
    assert _refresh(client).status_code == 401
    ok = client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": "NuevaClave9"}
    )
    assert ok.status_code == 200


def test_change_password(client: TestClient, make_user: Callable[..., User]) -> None:
    user = make_user()
    headers = auth_headers(user)
    bad = client.post(
        "/api/v1/users/me/password",
        headers=headers,
        json={"current_password": "Incorrecta1", "new_password": "OtraClave22"},
    )
    assert bad.status_code == 422
    assert "current_password" in bad.json()["error"]["fields"]
    ok = client.post(
        "/api/v1/users/me/password",
        headers=headers,
        json={"current_password": DEFAULT_PASSWORD, "new_password": "OtraClave22"},
    )
    assert ok.status_code == 200
    assert ok.json()["access_token"]
