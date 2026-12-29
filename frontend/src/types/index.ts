import type { components } from "@/types/api";

export type Schemas = components["schemas"];

export type UserMe = Schemas["UserMe"];
export type TokenOut = Schemas["TokenOut"];

export type Category = Schemas["CategoryOut"];
export type CategoryRef = Schemas["CategoryRef"];
export type City = Schemas["CityOut"];
export type Department = Schemas["DepartmentOut"];

// Catálogo
export type ProductCardData = Schemas["ProductCard"];
export type ProductPage = Schemas["ProductPage"];
export type ProductDetail = Schemas["ProductDetail"];
export type ProductImage = Schemas["ImageOut"];
export type Impact = Schemas["ImpactOut"];
export type Review = Schemas["ReviewOut"];
export type ReviewPage = Schemas["ReviewPage"];

// Compra
export type ShippingCity = Schemas["ShippingCityOut"];
export type ShippingOption = Schemas["ShippingOption"];
export type Address = Schemas["AddressOut"];
export type AddressIn = Schemas["AddressIn"];
export type Quote = Schemas["QuoteOut"];
export type QuoteLine = Schemas["QuoteLine"];
export type OrderSummary = Schemas["OrderSummary"];
export type OrderDetail = Schemas["OrderDetail"];
export type OrderItem = Schemas["OrderItemOut"];
export type OrderEvent = Schemas["OrderEventOut"];
export type OrderPage = Schemas["OrderPage"];
export type OrderStatus = Schemas["OrderSummary"]["status"];
export type CheckoutAction = Schemas["CheckoutAction"];
export type OrderCreated = Schemas["OrderCreated"];
export type TrackResult = Schemas["TrackOut"];
export type MyReview = Schemas["MyReviewOut"];

// Contenido comercial
export type Banner = Schemas["BannerOut"];

// Mensajes y avisos
export type ConversationSummary = Schemas["ConversationSummary"];
export type ConversationPage = Schemas["ConversationPage"];
export type ChatMessage = Schemas["MessageOut"];
export type AppNotification = Schemas["NotificationOut"];
export type NotificationPage = Schemas["NotificationPage"];
export type Counters = Schemas["Counters"];

// Panel
export type AdminStats = Schemas["AdminStats"];
export type AdminProduct = Schemas["AdminProduct"];
export type AdminProductRow = Schemas["AdminProductRow"];
export type AdminProductPage = Schemas["AdminProductPage"];
export type ProductUpdate = Schemas["ProductUpdate"];
export type AdminOrderRow = Schemas["AdminOrderRow"];
export type AdminCustomer = Schemas["AdminCustomer"];
export type ShippingRate = Schemas["ShippingRateOut"];
export type AdminReview = Schemas["AdminReview"];
export type AdminCategory = Schemas["AdminCategory"];
export type AuditEntry = Schemas["AuditOut"];
export type AdminBanner = Schemas["AdminBanner"];
export type BannerInput = Schemas["BannerIn"];
export type Subscriber = Schemas["SubscriberOut"];

export interface AdminPage<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

/** Campo de la ficha técnica de una categoría (attribute_schema.fields[]). */
export interface AttributeField {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "boolean";
  required?: boolean;
  filterable?: boolean;
  unit?: string | null;
  min?: number | null;
  max?: number | null;
  integer?: boolean;
  options?: string[] | null;
  max_length?: number | null;
  help?: string | null;
}

export interface AttributeSchema {
  fields: AttributeField[];
}
