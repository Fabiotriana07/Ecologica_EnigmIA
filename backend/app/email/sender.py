"""Envío de correos. En desarrollo se imprimen en consola; en producción, SMTP."""

import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("app.email")


@dataclass
class OutgoingEmail:
    to: str
    subject: str
    text: str
    html: str | None = None


# Solo se llena con ENV=test, para que las pruebas lean los enlaces.
OUTBOX: list[OutgoingEmail] = []


def _send_console(email: OutgoingEmail) -> None:
    separator = "=" * 72
    header = f"CORREO PARA: {email.to}\nASUNTO: {email.subject}"
    print(f"\n{separator}\n{header}\n\n{email.text}\n{separator}\n", flush=True)


def _send_smtp(email: OutgoingEmail) -> None:
    msg = EmailMessage()
    msg["From"] = f"{settings.app_name} <{settings.email_from}>"
    msg["To"] = email.to
    msg["Subject"] = email.subject
    msg.set_content(email.text)
    if email.html:
        msg.add_alternative(email.html, subtype="html")
    context = ssl.create_default_context()
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        smtp.starttls(context=context)
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(msg)


def send_email(email: OutgoingEmail) -> None:
    """Nunca lanza: un fallo de correo no debe tumbar la petición."""
    if settings.env == "test":
        OUTBOX.append(email)
        return
    try:
        if settings.email_backend == "smtp":
            _send_smtp(email)
        else:
            _send_console(email)
        logger.info("correo enviado", extra={"subject": email.subject})
    except Exception:
        logger.exception("no se pudo enviar el correo", extra={"subject": email.subject})
