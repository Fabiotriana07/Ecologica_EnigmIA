import type { LucideIcon } from "lucide-react";
import { Heart, KeyRound, LogOut, Package, Shield, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { UserAvatar } from "@/components/common/UserAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/features/auth/auth-context";

interface MenuLink {
  to: string;
  label: string;
  icon: LucideIcon;
}

const USER_MENU_LINKS: MenuLink[] = [
  { to: "/mis-publicaciones", label: "Mis publicaciones", icon: Package },
  { to: "/favoritos", label: "Favoritos", icon: Heart },
  { to: "/cuenta", label: "Mi cuenta", icon: UserRound },
  { to: "/cuenta/seguridad", label: "Seguridad", icon: KeyRound },
];

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        aria-label="Menú de tu cuenta"
      >
        <UserAvatar name={user.display_name} src={user.avatar_url} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-semibold">{user.display_name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {USER_MENU_LINKS.map((item) => (
          <DropdownMenuItem key={item.to} asChild>
            <Link to={item.to}>
              <item.icon aria-hidden="true" />
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
        {user.role === "admin" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/admin">
                <Shield aria-hidden="true" />
                Administración
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await logout();
            toast.success("Cerraste sesión");
            navigate("/");
          }}
        >
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
