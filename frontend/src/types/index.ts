import type { components } from "@/types/api";

export type Schemas = components["schemas"];

export type UserMe = Schemas["UserMe"];
export type TokenOut = Schemas["TokenOut"];

export type Category = Schemas["CategoryOut"];
export type CategoryRef = Schemas["CategoryRef"];
export type City = Schemas["CityOut"];
export type Department = Schemas["DepartmentOut"];

export type OwnerListing = Schemas["OwnerListing"];
export type ListingUpdate = Schemas["ListingUpdate"];
export type ListingImage = Schemas["ImageOut"];
export type MyListingItem = Schemas["MyListingItem"];
export type MyListingsOut = Schemas["MyListingsOut"];

export type PublicListingCard = Schemas["ListingCard"];
export type ListingPage = Schemas["ListingPage"];
export type ListingDetail = Schemas["ListingDetail"];
export type Seller = Schemas["SellerOut"];
export type Impact = Schemas["ImpactOut"];
export type PublicProfile = Schemas["PublicProfile"];
export type Review = Schemas["ReviewOut"];
export type ReviewPage = Schemas["ReviewPage"];

export type ConversationSummary = Schemas["ConversationSummary"];
export type ConversationDetail = Schemas["ConversationDetail"];
export type ConversationPage = Schemas["ConversationPage"];
export type ChatMessage = Schemas["MessageOut"];
export type Offer = Schemas["OfferOut"];
export type InterestedBuyer = Schemas["InterestedBuyer"];
export type AppNotification = Schemas["NotificationOut"];
export type NotificationPage = Schemas["NotificationPage"];
export type Counters = Schemas["Counters"];

export type Sale = Schemas["SaleOut"];
export type SalePage = Schemas["SalePage"];

export type AdminStats = Schemas["AdminStats"];
export type AdminReport = Schemas["AdminReport"];
export type AdminListing = Schemas["AdminListing"];
export type AdminUser = Schemas["AdminUser"];
export type AdminCategory = Schemas["AdminCategory"];
export type AuditEntry = Schemas["AuditOut"];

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

/** Datos mínimos que muestra una tarjeta de publicación. */
export interface ListingCardData {
  id: number;
  slug: string;
  title: string | null;
  price: number | null;
  previous_price?: number | null;
  is_negotiable?: boolean;
  condition?: string | null;
  functional_status?: string | null;
  status?: string;
  cover: { sm: string; md: string; width: number; height: number } | null;
  images_count: number;
  city?: { name: string; department: string } | null;
  published_at?: string | null;
  is_favorite?: boolean;
  category?: { icon: string } | null;
}
