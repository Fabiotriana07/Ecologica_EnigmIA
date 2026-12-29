import { CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router";

import { Logo } from "@/components/common/Logo";
import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useCategories } from "@/features/catalog/api";
import { useSubscribe } from "@/features/marketing/api";
import { errorMessage } from "@/lib/api";
import { APP_NAME, CONTACT_EMAIL, SOCIAL_LINKS, WHATSAPP_NUMBER } from "@/lib/constants";

const COLUMNS = [
  {
    title: "Tu compra",
    links: [
      { to: "/cuenta/pedidos", label: "Mis pedidos" },
      { to: "/rastrear", label: "Rastrear un pedido" },
      { to: "/favoritos", label: "Favoritos" },
      { to: "/comparar", label: "Comparar productos" },
      { to: "/ofertas", label: "Ofertas" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { to: "/ayuda/como-comprar", label: "Cómo comprar" },
      { to: "/ayuda/envios", label: "Envíos y entregas" },
      { to: "/ayuda/pagos", label: "Medios de pago" },
      { to: "/ayuda/garantias", label: "Garantías" },
      { to: "/mensajes", label: "Escríbenos" },
    ],
  },
  {
    title: "Políticas",
    links: [
      { to: "/ayuda/devoluciones", label: "Cambios, devoluciones y retracto" },
      { to: "/terminos", label: "Términos y condiciones" },
      { to: "/privacidad", label: "Política de privacidad" },
    ],
  },
];

const PAYMENT_METHODS = ["Tarjeta crédito", "Tarjeta débito", "PSE", "Nequi", "Bancolombia"];

function NewsletterForm() {
  const subscribe = useSubscribe();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailId = useId();
  const consentId = useId();
  const errorId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Escribe un correo válido.");
      return;
    }
    if (!consent) {
      setError("Marca la casilla para aceptar recibir ofertas.");
      return;
    }
    try {
      await subscribe.mutateAsync(email.trim());
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (subscribe.isSuccess) {
    return (
      <p
        className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-3 font-medium"
        role="status"
      >
        <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
        {subscribe.data.message}
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="w-full max-w-lg space-y-2.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={emailId} className="sr-only">
          Tu correo
        </label>
        <Input
          id={emailId}
          type="email"
          autoComplete="email"
          placeholder="tucorreo@ejemplo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-11 border-white/30 bg-white text-foreground placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="lg"
          disabled={subscribe.isPending}
          className="h-11 shrink-0 bg-foreground text-background hover:bg-foreground/90"
        >
          {subscribe.isPending ? <Spinner label="Enviando" /> : null}
          Suscribirme
        </Button>
      </div>
      <div className="flex items-start gap-2.5 text-sm text-white/90">
        <Checkbox
          id={consentId}
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
          className="mt-0.5 border-white/70 data-[state=checked]:border-white data-[state=checked]:bg-white data-[state=checked]:text-primary"
        />
        <label htmlFor={consentId} className="cursor-pointer">
          Acepto recibir ofertas y novedades por correo. Puedo pedir que me retiren cuando quiera.
          Ver la{" "}
          <Link to="/privacidad" className="font-semibold text-white underline">
            política de privacidad
          </Link>
          .
        </label>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm font-semibold text-white">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function Footer() {
  const { data: tree } = useCategories();
  const whatsapp = WHATSAPP_NUMBER.replace(/\D/g, "");

  return (
    <footer className="mt-16">
      <section className="bg-primary text-primary-foreground" aria-labelledby="newsletter-heading">
        <div className="container-page flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-md gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/15">
              <Mail className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h2 id="newsletter-heading" className="text-xl font-bold text-white md:text-2xl">
                Recibe las ofertas antes que nadie
              </h2>
              <p className="mt-1 text-sm text-white/85">
                Descuentos, productos nuevos y recomendaciones. Sin llenarte el correo.
              </p>
            </div>
          </div>
          <NewsletterForm />
        </div>
      </section>

      <div className="border-t bg-card">
        <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
          <div className="max-w-xs space-y-4">
            <Logo />
            <p className="text-sm text-pretty text-muted-foreground">
              Electrodomésticos nuevos y reacondicionados, revisados por nuestro equipo, con
              garantía y envío a tu casa.
            </p>
            <ul className="space-y-2 text-sm">
              <li>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
                >
                  <Mail className="size-4" aria-hidden="true" /> {CONTACT_EMAIL}
                </a>
              </li>
              {whatsapp ? (
                <li>
                  <a
                    href={`https://wa.me/${whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp
                  </a>
                </li>
              ) : null}
            </ul>
            {SOCIAL_LINKS.length ? (
              <div>
                <p className="text-sm font-semibold">Síguenos</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {SOCIAL_LINKS.map((s) => (
                    <li key={s.name}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex rounded-full border px-3 py-1 text-xs font-medium hover:border-primary/40 hover:text-primary"
                      >
                        {s.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <nav aria-label="Categorías">
            <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">
              Categorías
            </h2>
            <ul className="mt-3 space-y-2.5">
              {tree?.slice(0, 7).map((group) => (
                <li key={group.id}>
                  <Link
                    to={`/categoria/${group.slug}`}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {group.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/explorar" className="text-sm font-semibold text-primary hover:underline">
                  Ver todas
                </Link>
              </li>
            </ul>
          </nav>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">
                {col.title}
              </h2>
              <ul className="mt-3 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="container-page flex flex-col gap-3 border-t py-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Medios de pago</p>
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Medios de pago">
              {PAYMENT_METHODS.map((m) => (
                <li
                  key={m}
                  className="rounded-md border bg-background px-2.5 py-1 text-xs font-medium"
                >
                  {m}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-muted-foreground md:text-right">
            Pagos procesados de forma segura por Wompi.
            <br />
            <a
              href="https://www.sic.gov.co"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Superintendencia de Industria y Comercio
            </a>
          </p>
        </div>
      </div>

      <div className="bg-foreground text-background">
        {/* TODO legal: agregar razón social y NIT de la empresa antes de producción. */}
        <div className="container-page flex flex-col gap-1 py-4 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. Todos los derechos reservados.
          </p>
          <p>Hecho en Colombia.</p>
        </div>
      </div>
    </footer>
  );
}
