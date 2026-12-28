import type { LucideIcon } from "lucide-react";
import {
  AirVent,
  BrushCleaning,
  ChefHat,
  Coffee,
  CookingPot,
  Fan,
  Flame,
  Gamepad2,
  Heater,
  HousePlug,
  Laptop,
  Microwave,
  Monitor,
  Package,
  Printer,
  Projector,
  Refrigerator,
  Smartphone,
  Snowflake,
  Speaker,
  Tablet,
  Tv,
  WashingMachine,
  Wind,
  Wrench,
} from "lucide-react";

/** Íconos permitidos para categorías (el backend guarda el nombre en kebab-case). */
const ICONS: Record<string, LucideIcon> = {
  "air-vent": AirVent,
  "brush-cleaning": BrushCleaning,
  "chef-hat": ChefHat,
  coffee: Coffee,
  "cooking-pot": CookingPot,
  fan: Fan,
  flame: Flame,
  "gamepad-2": Gamepad2,
  heater: Heater,
  "house-plug": HousePlug,
  laptop: Laptop,
  microwave: Microwave,
  monitor: Monitor,
  package: Package,
  printer: Printer,
  projector: Projector,
  refrigerator: Refrigerator,
  smartphone: Smartphone,
  snowflake: Snowflake,
  speaker: Speaker,
  tablet: Tablet,
  tv: Tv,
  "washing-machine": WashingMachine,
  wind: Wind,
  wrench: Wrench,
};

export const CATEGORY_ICON_NAMES = Object.keys(ICONS);

export function categoryIcon(name: string | null | undefined): LucideIcon {
  return (name && ICONS[name]) || Package;
}
