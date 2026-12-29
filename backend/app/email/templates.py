from html import escape

from app.core.config import settings
from app.email.sender import OutgoingEmail


def _link(path: str) -> str:
    return f"{settings.frontend_origin.rstrip('/')}{path}"


def _html(title: str, body: str, cta_label: str, cta_url: str, footer: str) -> str:
    return f"""<!doctype html>
<html lang="es"><body style="margin:0;background:#FAF9F6;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1C1B18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #E5E2D9;border-radius:14px">
<tr><td style="padding:28px">
<p style="margin:0 0 20px;font-weight:700;font-size:18px;color:#1F5C46">{escape(settings.app_name)}</p>
<h1 style="margin:0 0 12px;font-size:22px">{escape(title)}</h1>
<p style="margin:0 0 24px;line-height:1.55;color:#3a3833">{body}</p>
<a href="{escape(cta_url)}" style="display:inline-block;background:#1F5C46;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">{escape(cta_label)}</a>
<p style="margin:24px 0 0;font-size:13px;color:#6B675F;line-height:1.5">{footer}</p>
</td></tr></table></td></tr></table></body></html>"""


def verification_email(to: str, name: str, token: str) -> OutgoingEmail:
    url = _link(f"/verificar?token={token}")
    text = (
        f"Hola, {name}:\n\n"
        f"Confirma tu correo para empezar a publicar en {settings.app_name}:\n{url}\n\n"
        "El enlace vence en 24 horas. Si no creaste esta cuenta, ignora este mensaje."
    )
    html = _html(
        "Confirma tu correo",
        f"Hola, {escape(name)}. Confirma tu correo para empezar a publicar y conversar "
        f"en {escape(settings.app_name)}.",
        "Confirmar mi correo",
        url,
        "El enlace vence en 24 horas. Si no creaste esta cuenta, ignora este mensaje.",
    )
    return OutgoingEmail(to=to, subject="Confirma tu correo", text=text, html=html)


def reset_password_email(to: str, name: str, token: str) -> OutgoingEmail:
    url = _link(f"/restablecer?token={token}")
    text = (
        f"Hola, {name}:\n\n"
        f"Recibimos una solicitud para restablecer tu contraseña:\n{url}\n\n"
        "El enlace vence en 1 hora. Si no fuiste tú, ignora este mensaje; tu contraseña no cambia."
    )
    html = _html(
        "Restablece tu contraseña",
        f"Hola, {escape(name)}. Recibimos una solicitud para restablecer tu contraseña.",
        "Crear una contraseña nueva",
        url,
        "El enlace vence en 1 hora. Si no fuiste tú, ignora este mensaje; tu contraseña no cambia.",
    )
    return OutgoingEmail(to=to, subject="Restablece tu contraseña", text=text, html=html)


ORDER_EMAILS = {
    "paid": (
        "Recibimos tu pago",
        "Tu pedido {code} está confirmado. Te avisamos cuando salga hacia {city}.",
        "Ver mi pedido",
    ),
    "shipped": (
        "Tu pedido va en camino",
        "Despachamos tu pedido {code}.{tracking} Revisa el estado cuando quieras.",
        "Rastrear mi pedido",
    ),
    "delivered": (
        "Tu pedido fue entregado",
        "Marcamos tu pedido {code} como entregado. ¿Cómo te fue? Califica tus productos.",
        "Calificar mi compra",
    ),
    "cancelled": (
        "Cancelamos tu pedido",
        "Tu pedido {code} fue cancelado. Motivo: {reason}",
        "Ver detalles",
    ),
}


def order_email(
    to: str,
    name: str,
    kind: str,
    code: str,
    *,
    city: str = "",
    tracking: str = "",
    reason: str = "",
) -> OutgoingEmail:
    subject, template, cta = ORDER_EMAILS[kind]
    message = template.format(code=code, city=city, tracking=tracking, reason=reason)
    url = _link(f"/cuenta/pedidos/{code}")
    text = f"Hola, {name}:\n\n{message}\n\n{cta}: {url}\n\n{settings.app_name}"
    html = _html(
        subject,
        f"Hola, {escape(name)}. {escape(message)}",
        cta,
        url,
        f"Pedido {escape(code)} · {escape(settings.app_name)}",
    )
    return OutgoingEmail(to=to, subject=f"{subject} · {code}", text=text, html=html)
