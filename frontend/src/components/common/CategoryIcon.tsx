import type { LucideProps } from "lucide-react";
import { createElement } from "react";

import { categoryIcon } from "@/lib/category-icons";

/** Ícono de una categoría a partir del nombre que guarda el backend. */
export function CategoryIcon({
  icon,
  ...props
}: { icon: string | null | undefined } & LucideProps) {
  return createElement(categoryIcon(icon), props);
}
