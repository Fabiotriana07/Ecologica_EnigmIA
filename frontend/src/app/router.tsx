import type { ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router";

import { AccountLayout } from "@/app/layouts/AccountLayout";
import { AdminLayout } from "@/app/layouts/AdminLayout";
import { HelpLayout } from "@/app/layouts/HelpLayout";
import { RootLayout } from "@/app/layouts/RootLayout";
import { FullPageSpinner } from "@/components/common/States";
import { GuestOnly, RequireAdmin, RequireAuth } from "@/features/auth/guards";
import NotFoundPage from "@/pages/NotFoundPage";
import RouteErrorPage from "@/pages/RouteErrorPage";

/** Carga diferida de una página con export default. */
function page(load: () => Promise<{ default: ComponentType }>) {
  return async () => ({ Component: (await load()).default });
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <FullPageSpinner />,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, lazy: page(() => import("@/pages/HomePage")) },
          { path: "explorar", lazy: page(() => import("@/pages/browse/ExplorePage")) },
          {
            path: "ofertas",
            element: <Navigate to="/explorar?on_sale=true&sort=discount" replace />,
          },
          { path: "categoria/:slug", lazy: page(() => import("@/pages/browse/ExplorePage")) },
          { path: "p/:id/:slug?", lazy: page(() => import("@/pages/browse/ProductPage")) },
          { path: "comparar", lazy: page(() => import("@/pages/shop/ComparePage")) },
          { path: "carrito", lazy: page(() => import("@/pages/shop/CartPage")) },
          { path: "rastrear", lazy: page(() => import("@/pages/shop/TrackOrderPage")) },
          { path: "pago-simulado", lazy: page(() => import("@/pages/shop/SimulatedPaymentPage")) },
          { path: "verificar", lazy: page(() => import("@/pages/auth/VerifyEmailPage")) },
          { path: "restablecer", lazy: page(() => import("@/pages/auth/ResetPasswordPage")) },

          {
            element: <HelpLayout />,
            children: [
              { path: "ayuda/como-comprar", lazy: page(() => import("@/pages/help/HowToBuyPage")) },
              { path: "ayuda/envios", lazy: page(() => import("@/pages/help/ShippingPage")) },
              { path: "ayuda/pagos", lazy: page(() => import("@/pages/help/PaymentsPage")) },
              { path: "ayuda/garantias", lazy: page(() => import("@/pages/help/WarrantyPage")) },
              { path: "ayuda/devoluciones", lazy: page(() => import("@/pages/help/ReturnsPage")) },
              { path: "terminos", lazy: page(() => import("@/pages/help/TermsPage")) },
              { path: "privacidad", lazy: page(() => import("@/pages/help/PrivacyPage")) },
            ],
          },
          // Enlaces de la versión anterior.
          { path: "ayuda/como-funciona", element: <Navigate to="/ayuda/como-comprar" replace /> },
          { path: "ayuda/seguridad", element: <Navigate to="/ayuda/pagos" replace /> },
          { path: "ayuda/prohibidos", element: <Navigate to="/terminos" replace /> },

          {
            element: <GuestOnly />,
            children: [
              { path: "ingresar", lazy: page(() => import("@/pages/auth/LoginPage")) },
              { path: "registro", lazy: page(() => import("@/pages/auth/RegisterPage")) },
              { path: "recuperar", lazy: page(() => import("@/pages/auth/ForgotPasswordPage")) },
            ],
          },

          {
            element: <RequireAuth />,
            children: [
              { path: "checkout", lazy: page(() => import("@/pages/shop/CheckoutPage")) },
              {
                path: "pedidos/:code/pago",
                lazy: page(() => import("@/pages/shop/PaymentResultPage")),
              },
              { path: "favoritos", lazy: page(() => import("@/pages/FavoritesPage")) },
              { path: "mensajes", lazy: page(() => import("@/pages/MessagesPage")) },
              { path: "mensajes/:id", lazy: page(() => import("@/pages/MessagesPage")) },
              {
                path: "notificaciones",
                lazy: page(() => import("@/pages/NotificationsPage")),
              },
              {
                path: "cuenta",
                element: <AccountLayout />,
                children: [
                  { index: true, lazy: page(() => import("@/pages/account/ProfilePage")) },
                  { path: "seguridad", lazy: page(() => import("@/pages/account/SecurityPage")) },
                  { path: "pedidos", lazy: page(() => import("@/pages/account/OrdersPage")) },
                  {
                    path: "pedidos/:code",
                    lazy: page(() => import("@/pages/account/OrderDetailPage")),
                  },
                  {
                    path: "direcciones",
                    lazy: page(() => import("@/pages/account/AddressesPage")),
                  },
                ],
              },
            ],
          },

          {
            element: <RequireAdmin />,
            children: [
              {
                path: "admin",
                element: <AdminLayout />,
                children: [
                  { index: true, lazy: page(() => import("@/pages/admin/AdminDashboardPage")) },
                  { path: "pedidos", lazy: page(() => import("@/pages/admin/AdminOrdersPage")) },
                  {
                    path: "pedidos/:code",
                    lazy: page(() => import("@/pages/admin/AdminOrderDetailPage")),
                  },
                  {
                    path: "productos",
                    lazy: page(() => import("@/pages/admin/AdminProductsPage")),
                  },
                  {
                    path: "productos/:id",
                    lazy: page(() => import("@/pages/admin/AdminProductEditorPage")),
                  },
                  {
                    path: "clientes",
                    lazy: page(() => import("@/pages/admin/AdminCustomersPage")),
                  },
                  {
                    path: "mensajes",
                    lazy: page(() => import("@/pages/admin/AdminMessagesPage")),
                  },
                  {
                    path: "mensajes/:id",
                    lazy: page(() => import("@/pages/admin/AdminMessagesPage")),
                  },
                  { path: "resenas", lazy: page(() => import("@/pages/admin/AdminReviewsPage")) },
                  { path: "envios", lazy: page(() => import("@/pages/admin/AdminShippingPage")) },
                  { path: "banners", lazy: page(() => import("@/pages/admin/AdminBannersPage")) },
                  {
                    path: "boletin",
                    lazy: page(() => import("@/pages/admin/AdminNewsletterPage")),
                  },
                  {
                    path: "categorias",
                    lazy: page(() => import("@/pages/admin/AdminCategoriesPage")),
                  },
                  { path: "auditoria", lazy: page(() => import("@/pages/admin/AdminAuditPage")) },
                ],
              },
            ],
          },

          { path: "*", Component: NotFoundPage },
        ],
      },
    ],
  },
]);
