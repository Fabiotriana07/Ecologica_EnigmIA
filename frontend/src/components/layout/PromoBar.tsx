import { Link } from "react-router";

import { PROMO_MESSAGES } from "@/lib/constants";

/** Franja superior con los beneficios de la tienda. En el celular se ve el primero. */
export function PromoBar() {
  return (
    <div className="bg-foreground text-background">
      <ul className="container-page flex h-9 items-center justify-center gap-6 text-xs font-medium sm:text-[13px]">
        {PROMO_MESSAGES.map((m, i) => (
          <li key={m.to} className={i === 0 ? "truncate" : "hidden truncate md:block"}>
            <Link to={m.to} className="hover:underline">
              {m.text}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
