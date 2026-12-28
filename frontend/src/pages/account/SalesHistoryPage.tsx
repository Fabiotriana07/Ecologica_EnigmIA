import { useLocation } from "react-router";

import { AccountSection } from "@/app/layouts/AccountLayout";
import { SalesList } from "@/features/sales/SalesList";

export default function SalesHistoryPage() {
  const { pathname } = useLocation();
  const role = pathname.endsWith("/ventas") ? "seller" : "buyer";
  return (
    <div>
      <title>{role === "seller" ? "Mis ventas · Ecológica" : "Mis compras · Ecológica"}</title>
      <AccountSection
        title={role === "seller" ? "Ventas" : "Compras"}
        description={
          role === "seller"
            ? "Lo que vendiste en Ecológica. Califica a quien te compró."
            : "Lo que compraste en Ecológica. Califica a quien te vendió."
        }
      >
        <SalesList role={role} />
      </AccountSection>
    </div>
  );
}
