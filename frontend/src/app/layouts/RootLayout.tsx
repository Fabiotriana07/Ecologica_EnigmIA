import { Outlet, ScrollRestoration } from "react-router";

import { BottomNav } from "@/components/layout/BottomNav";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { VerifyEmailBanner } from "@/components/layout/VerifyEmailBanner";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { PendingFavorite } from "@/features/favorites/PendingFavorite";
import { useCounters } from "@/features/notifications/api";

export function RootLayout() {
  const counters = useCounters();
  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <Header />
      <VerifyEmailBanner />
      <main id="contenido" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <BottomNav unreadMessages={counters.data?.unread_messages ?? 0} />
      <WhatsAppButton />
      <ScrollRestoration />
      <PendingFavorite />
    </div>
  );
}
