import { Link } from "react-router";

import { ContentHeader } from "@/app/layouts/HelpLayout";
import { Spinner } from "@/components/common/States";
import { useShippingCities } from "@/features/shop/api";
import { formatPrice } from "@/lib/format";

export default function ShippingPage() {
  const { data: cities, isPending } = useShippingCities();
  return (
    <>
      <ContentHeader
        eyebrow="Ayuda"
        title="Envíos y entregas"
        lead="Llevamos tu pedido a la dirección que elijas. El costo y el tiempo dependen de la ciudad."
      />
      <div className="mt-8 max-w-[68ch] overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">Ciudades con envío, costo y tiempo estimado</caption>
          <thead className="bg-muted/60 text-left">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Ciudad
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Costo
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Tiempo
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isPending ? (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-primary">
                  <Spinner />
                </td>
              </tr>
            ) : (
              cities?.map((c) => (
                <tr key={c.city.id}>
                  <td className="px-4 py-2.5">
                    {c.city.name}
                    <span className="text-muted-foreground">, {c.city.department}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular">
                    {c.price ? formatPrice(c.price) : "Gratis"}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {c.days_min}–{c.days_max} días hábiles
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="prose-eco mt-8">
        <h2>Cómo funciona</h2>
        <ul>
          <li>El tiempo empieza a contar cuando se confirma el pago.</li>
          <li>
            Te avisamos cuando lo alistamos y cuando sale. Si va por transportadora, verás la guía
            en <Link to="/cuenta/pedidos">Mis pedidos</Link>.
          </li>
          <li>
            Electrodomésticos grandes se entregan en la puerta o en la portería del edificio. Si
            necesitas que lo suban o lo instalen, escríbenos antes.
          </li>
          <li>Revisa el empaque al recibir. Si llega golpeado, déjalo anotado y escríbenos.</li>
        </ul>
        <h2>¿Tu ciudad no está?</h2>
        <p>
          Estamos sumando ciudades. Escríbenos desde <Link to="/mensajes">Mensajes</Link> y te
          contamos si podemos llegar.
        </p>
      </div>
    </>
  );
}
