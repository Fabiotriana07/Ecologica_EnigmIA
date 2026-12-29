export const APP_NAME = "Ecológica";
// TODO legal: reemplazar por el correo real de atención antes de producción.
export const CONTACT_EMAIL = "contacto@ecologica.example";
export const API_BASE = "/api/v1";
/** Número de WhatsApp de la tienda (solo dígitos, con indicativo). Vacío = sin botón. */
export const WHATSAPP_NUMBER = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) ?? "";

/** Redes sociales de la tienda (vacías = no se muestran en el pie de página). */
export const SOCIAL_LINKS = [
  { name: "Facebook", url: (import.meta.env.VITE_FACEBOOK_URL as string | undefined) ?? "" },
  { name: "Instagram", url: (import.meta.env.VITE_INSTAGRAM_URL as string | undefined) ?? "" },
  { name: "TikTok", url: (import.meta.env.VITE_TIKTOK_URL as string | undefined) ?? "" },
  { name: "YouTube", url: (import.meta.env.VITE_YOUTUBE_URL as string | undefined) ?? "" },
].filter((s) => s.url.startsWith("https://"));

/** Mensajes de la barra superior de promociones. */
export const PROMO_MESSAGES = [
  { text: "Envío a domicilio en las principales ciudades", to: "/ayuda/envios" },
  { text: "Paga con tarjeta, PSE o Nequi", to: "/ayuda/pagos" },
  { text: "Garantía en todos nuestros productos", to: "/ayuda/garantias" },
] as const;

export const CONDITION_LABELS = {
  new: "Nuevo",
  like_new: "Como nuevo",
  good: "Buen estado",
  fair: "Con detalles de uso",
  for_parts: "Para repuestos",
} as const;

export const CONDITION_DESCRIPTIONS = {
  new: "Sin uso, en su empaque original.",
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

export const PRODUCT_STATUS_LABELS = {
  draft: "Borrador",
  active: "A la venta",
  archived: "Archivado",
} as const;

export const ORDER_STATUS_LABELS = {
  pending_payment: "Pendiente de pago",
  paid: "Pagado",
  preparing: "En preparación",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
} as const;

export const PAYMENT_STATUS_LABELS = {
  pending: "Pendiente",
  approved: "Aprobado",
  declined: "Rechazado",
  voided: "Anulado",
  error: "Con error",
} as const;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CARD: "Tarjeta",
  PSE: "PSE",
  NEQUI: "Nequi",
  BANCOLOMBIA_TRANSFER: "Botón Bancolombia",
  BANCOLOMBIA_QR: "QR Bancolombia",
  DAVIPLATA: "Daviplata",
  PCOL: "Puntos Colombia",
  SIMULADO: "Pago simulado",
};

export const SORT_LABELS = {
  relevance: "Más relevantes",
  recent: "Más recientes",
  price_asc: "Menor precio",
  price_desc: "Mayor precio",
  popular: "Más vendidos",
  rating: "Mejor calificados",
  discount: "Mayor descuento",
} as const;

export type Condition = keyof typeof CONDITION_LABELS;
export type FunctionalStatus = keyof typeof FUNCTIONAL_LABELS;
export type ProductStatus = keyof typeof PRODUCT_STATUS_LABELS;
export type SortOption = keyof typeof SORT_LABELS;

export const QUICK_QUESTIONS = [
  "¿Tiene garantía?",
  "¿Cuánto tarda en llegar a mi ciudad?",
  "¿Viene con todos sus accesorios?",
  "¿Lo puedo pagar con PSE?",
];

/** Unidades máximas por producto en un pedido (igual que en el backend). */
export const MAX_QUANTITY_PER_ITEM = 10;
