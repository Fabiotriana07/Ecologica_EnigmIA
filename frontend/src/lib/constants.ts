export const APP_NAME = "Ecológica";
// TODO legal: reemplazar por el correo real de atención antes de producción.
export const CONTACT_EMAIL = "contacto@ecologica.example";
export const API_BASE = "/api/v1";

export const CONDITION_LABELS = {
  like_new: "Como nuevo",
  good: "Buen estado",
  fair: "Con detalles de uso",
  for_parts: "Para repuestos",
} as const;

export const CONDITION_DESCRIPTIONS = {
  like_new: "Sin marcas de uso visibles, funciona como el primer día.",
  good: "Marcas de uso leves, todo funciona.",
  fair: "Rayones, golpes o piezas desgastadas; se explican en la descripción.",
  for_parts: "No funciona o le faltan piezas; sirve para reparar o aprovechar partes.",
} as const;

export const FUNCTIONAL_LABELS = {
  working: "Funciona perfectamente",
  partially_working: "Funciona con fallas",
  not_working: "No funciona",
} as const;

export const FUNCTIONAL_SHORT_LABELS = {
  working: "Funciona",
  partially_working: "Con fallas",
  not_working: "No funciona",
} as const;

export const DELIVERY_LABELS = {
  pickup: "Recoger en el sitio",
  seller_delivers: "El vendedor lo lleva",
  shipping_agreed: "Envío a convenir",
} as const;

export const LISTING_STATUS_LABELS = {
  draft: "Borrador",
  active: "Activa",
  paused: "Pausada",
  reserved: "Reservada",
  sold: "Vendida",
  expired: "Vencida",
  hidden: "Oculta por moderación",
  deleted: "Eliminada",
} as const;

export const REPORT_REASON_LABELS = {
  prohibited_item: "Artículo prohibido o robado",
  fraud: "Posible estafa",
  wrong_info: "Información falsa o engañosa",
  offensive: "Contenido ofensivo",
  spam: "Spam o publicación repetida",
  other: "Otro motivo",
} as const;

export const SORT_LABELS = {
  relevance: "Más relevantes",
  recent: "Más recientes",
  price_asc: "Menor precio",
  price_desc: "Mayor precio",
  popular: "Más populares",
} as const;

export type Condition = keyof typeof CONDITION_LABELS;
export type FunctionalStatus = keyof typeof FUNCTIONAL_LABELS;
export type DeliveryOption = keyof typeof DELIVERY_LABELS;
export type ListingStatus = keyof typeof LISTING_STATUS_LABELS;
export type ReportReason = keyof typeof REPORT_REASON_LABELS;
export type SortOption = keyof typeof SORT_LABELS;

export const QUICK_REPLIES = [
  "Hola, ¿sigue disponible?",
  "¿Cuál es el último precio?",
  "¿Dónde lo puedo ver funcionando?",
  "¿Tiene alguna falla que deba saber?",
];

export const SAFETY_NOTICE =
  "Por tu seguridad: revisa el aparato funcionando antes de pagar y nunca hagas pagos por adelantado.";
