import type { ComponentType } from "react";
import { createBrowserRouter } from "react-router";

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
          { path: "categoria/:slug", lazy: page(() => import("@/pages/browse/ExplorePage")) },
          { path: "p/:id/:slug?", lazy: page(() => import("@/pages/browse/ListingDetailPage")) },
          { path: "u/:id", lazy: page(() => import("@/pages/PublicProfilePage")) },
          { path: "verificar", lazy: page(() => import("@/pages/auth/VerifyEmailPage")) },
          { path: "restablecer", lazy: page(() => import("@/pages/auth/ResetPasswordPage")) },

          {
            element: <HelpLayout />,
            children: [
              {
                path: "ayuda/como-funciona",
                lazy: page(() => import("@/pages/help/HowItWorksPage")),
              },
              { path: "ayuda/seguridad", lazy: page(() => import("@/pages/help/SafetyPage")) },
              { path: "ayuda/prohibidos", lazy: page(() => import("@/pages/help/ProhibitedPage")) },
              { path: "terminos", lazy: page(() => import("@/pages/help/TermsPage")) },
              { path: "privacidad", lazy: page(() => import("@/pages/help/PrivacyPage")) },
            ],
          },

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
              { path: "vender", lazy: page(() => import("@/pages/sell/SellPage")) },
              { path: "vender/:id", lazy: page(() => import("@/pages/sell/SellPage")) },
              {
                path: "mis-publicaciones",
                lazy: page(() => import("@/pages/sell/MyListingsPage")),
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
                  {
                    path: "compras",
                    lazy: page(() => import("@/pages/account/SalesHistoryPage")),
                  },
                  { path: "ventas", lazy: page(() => import("@/pages/account/SalesHistoryPage")) },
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
                  { path: "reportes", lazy: page(() => import("@/pages/admin/AdminReportsPage")) },
                  {
                    path: "publicaciones",
                    lazy: page(() => import("@/pages/admin/AdminListingsPage")),
                  },
                  { path: "usuarios", lazy: page(() => import("@/pages/admin/AdminUsersPage")) },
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
