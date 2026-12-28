import { Heart, MessageCircle, Plus, Search } from "lucide-react";
import { Link } from "react-router";

import { Logo } from "@/components/common/Logo";
import { SearchBar } from "@/components/layout/SearchBar";
import { UserMenu } from "@/components/layout/UserMenu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-context";
import { useCounters } from "@/features/notifications/api";
import { CountBadge, NotificationBell } from "@/features/notifications/NotificationBell";

export function Header() {
  const { status } = useAuth();
  const counters = useCounters();
  const unreadMessages = counters.data?.unread_messages ?? 0;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container-page flex h-16 items-center gap-4 md:gap-6">
        <Logo />
        <SearchBar className="hidden max-w-xl md:block" />
        <div className="ml-auto flex items-center gap-1.5 md:gap-2">
          <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Buscar">
            <Link to="/explorar">
              <Search />
            </Link>
          </Button>
          {status === "authenticated" ? (
            <>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="hidden sm:inline-flex"
                aria-label="Mis favoritos"
              >
                <Link to="/favoritos">
                  <Heart />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="relative hidden md:inline-flex"
                aria-label={unreadMessages ? `Mensajes, ${unreadMessages} sin leer` : "Mensajes"}
              >
                <Link to="/mensajes">
                  <MessageCircle />
                  <CountBadge count={unreadMessages} />
                </Link>
              </Button>
              <NotificationBell />
              <Button asChild className="hidden md:inline-flex">
                <Link to="/vender">
                  <Plus aria-hidden="true" />
                  Vender
                </Link>
              </Button>
              <UserMenu />
            </>
          ) : status === "anonymous" ? (
            <>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link to="/ingresar">Ingresar</Link>
              </Button>
              <Button asChild variant="outline" className="sm:hidden">
                <Link to="/ingresar">Ingresar</Link>
              </Button>
              <Button asChild className="hidden md:inline-flex">
                <Link to="/vender">
                  <Plus aria-hidden="true" />
                  Vender
                </Link>
              </Button>
            </>
          ) : (
            <Skeleton className="size-9 rounded-full" />
          )}
        </div>
      </div>
    </header>
  );
}
