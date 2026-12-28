import { Plus, Search } from "lucide-react";
import { Link } from "react-router";

import { Logo } from "@/components/common/Logo";
import { SearchBar } from "@/components/layout/SearchBar";
import { Button } from "@/components/ui/button";

export function Header() {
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
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link to="/ingresar">Ingresar</Link>
          </Button>
          <Button asChild className="hidden md:inline-flex">
            <Link to="/vender">
              <Plus aria-hidden="true" />
              Vender
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
