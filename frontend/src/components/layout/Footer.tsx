import { Link } from "react-router";

import { Logo } from "@/components/common/Logo";
import { APP_NAME } from "@/lib/constants";

const columns = [
  {
    title: "Comprar",
    links: [
      { to: "/explorar", label: "Explorar publicaciones" },
      { to: "/categoria/televisores", label: "Televisores" },
      { to: "/categoria/lavadoras", label: "Lavadoras" },
      { to: "/categoria/neveras", label: "Neveras" },
    ],
  },
  {
    title: "Vender",
    links: [
      { to: "/vender", label: "Publicar un aparato" },
      { to: "/mis-publicaciones", label: "Mis publicaciones" },
      { to: "/ayuda/prohibidos", label: "Artículos prohibidos" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { to: "/ayuda/como-funciona", label: "Cómo funciona" },
      { to: "/ayuda/seguridad", label: "Consejos de seguridad" },
      { to: "/terminos", label: "Términos y condiciones" },
      { to: "/privacidad", label: "Política de privacidad" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t bg-card">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm text-pretty text-muted-foreground">
            Dale una segunda vida a tus electrodomésticos. Lo que ya no usas puede ser justo lo que
            alguien necesita.
          </p>
        </div>
        {columns.map((col) => (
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
      <div className="border-t">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. Hecho en Colombia.
          </p>
          <p>Compra y vende de segunda mano, de forma segura y cerca de ti.</p>
        </div>
      </div>
    </footer>
  );
}
