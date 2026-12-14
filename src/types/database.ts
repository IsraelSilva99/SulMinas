export interface Promoter {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Chain {
  id: string;
  name: string;
  active: boolean;
  created_at?: string;
}

export interface Store {
  id: string;
  chain_id: string;
  chain_name?: string;
  name: string;
  active: boolean;
  created_at: string;
  updated_at?: string;
  chains?: { id: string; name: string } | null;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  weight_grams: number | null;
  units_per_box: number | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at?: string;
}

export interface ClosingProductSale {
  id: string;
  closing_id: string;
  product_id: string;
  worked: boolean;
  quantity_sold: number | null;
  store_price: number | null;
  initial_stock: number | null;
  final_stock: number | null;
  notes: string | null;
  product?: Product;
}

export interface ClosingCompetitor {
  id: string;
  closing_id: string;
  brand_name: string;
  product_name: string;
  related_product_id: string | null;
  weight_grams: number | null;
  shelf_price: number | null;
  on_promotion: 'Sim' | 'Não' | 'Não identificado' | string | null;
  declared_quantity_sold: number | null;
  sort_order: number;
}

export type PhotoType =
  | 'gondola'
  | 'promoter'
  | 'competitor'
  | 'damaged_expired'
  | 'extra';

export interface ClosingPhoto {
  id: string;
  closing_id: string;
  photo_type: PhotoType;
  storage_path: string;
  signed_url?: string | null;
  caption: string | null;
  created_at: string;
}

export interface Closing {
  id: string;
  promoter_id: string;
  store_id: string;
  action_date: string;
  entry_time: string;
  exit_time: string;
  duration_hours: number;
  store_release_delay: boolean;
  store_release_delay_reason: string | null;
  submitted_at: string;
  possible_duplicate: boolean;
  total_units_sold: number;
  daily_rate: number | null;

  // Etapa 3
  cups_initial: number | null;
  boxes_initial: number | null;
  cups_tasting: number | null;
  tubes_requeijao_used: number | null;
  tubes_cheddar_used: number | null;
  toast_packs_started: number | null;
  had_losses: boolean;
  cups_lost: number | null;
  loss_reasons: string[];
  cups_remaining: number | null;
  boxes_remaining: number | null;
  toasts_leftover: boolean | null;
  toast_packs_leftover: number | null;
  supply_toasts_status: string;
  supply_spoons_status: string;
  supply_napkins_status: string;

  // Etapa 4
  sulminas_exposure: string | null;
  competitor_notes: string | null;

  // Etapa 5
  clients_tasted: number | null;
  clients_bought_after_tasting: number | null;
  promoter_perception: string | null;
  consumer_comments: string[];
  consumer_notes: string | null;

  // Etapa 6
  gondola_status: string;
  pdv_supplies_status: string;
  general_notes: string | null;
  restock_request: string | null;
  has_critical_alert: boolean;

  created_at: string;
  updated_at?: string;

  // Relações populadas na consulta admin
  promoter?: { id: string; name: string } | null;
  store?: {
    id: string;
    name: string;
    chain_id: string;
    chains?: { id: string; name: string } | null;
  } | null;
  product_sales: ClosingProductSale[];
  competitors: ClosingCompetitor[];
  photos: ClosingPhoto[];
}

export interface AuditLog {
  id: string;
  admin_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface GlobalFilters {
  startDate: string;
  endDate: string;
  chainId: string;
  storeId: string;
  promoterId: string;
  productId: string;
}
