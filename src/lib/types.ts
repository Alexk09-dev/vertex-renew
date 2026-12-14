export type Currency = 'EUR' | 'USD' | 'CZK' | 'GBP';
export type BillingCycle = 'monthly' | 'annual';
export type ContractStatus = 'active' | 'negotiating' | 'renewed' | 'cancelled' | 'expired';
export type ContractSource = 'manual' | 'invoice' | 'email' | 'csv';
export type NegotiationStatus =
  | 'draft'
  | 'awaiting_approval'
  | 'sent'
  | 'counter_received'
  | 'closed';
export type MessageDirection = 'outbound' | 'inbound';
export type MessageStatus = 'draft' | 'approved' | 'sent';
export type Confidence = 'low' | 'medium' | 'high';
export type Leverage = 'strong' | 'medium' | 'weak';
export type Language = 'sk' | 'en' | 'cz';
export type CompanySizeBucket = '10-50' | '51-200' | '201-1000';

export type TacticId =
  | 'right_sizing_seats'
  | 'competitor_quote'
  | 'multi_year_commit'
  | 'price_increase_cap'
  | 'annual_prepayment'
  | 'end_of_quarter_timing'
  | 'remove_auto_renew';

export interface Company {
  id: string;
  name: string;
  size_employees: number;
  default_language: Language;
  timezone: string;
  alert_lead_days: number[];
  llm_daily_limit: number;
  fee_rate: number;
  created_at: string;
}

export interface Vendor {
  id: string;
  company_id: string;
  name: string;
  website: string | null;
  category: string | null;
}

export interface Contract {
  id: string;
  company_id: string;
  vendor_id: string;
  product: string;
  price_amount: number;
  currency: Currency;
  billing_cycle: BillingCycle;
  seats_purchased: number;
  seats_used: number | null;
  start_date: string;
  end_date: string;
  notice_days: number;
  auto_renew: boolean;
  price_increase_cap_percent: number | null;
  source: ContractSource;
  document_path: string | null;
  document_name: string | null;
  notes: string | null;
  status: ContractStatus;
  created_at: string;
  updated_at: string;
}

export interface Negotiation {
  id: string;
  contract_id: string;
  benchmark_ids: string[];
  status: NegotiationStatus;
  target_price: number | null;
  walkaway_price: number | null;
  tactics: string[];
  original_price: number;
  final_price: number | null;
  savings_amount: number | null;
  leverage: Leverage | null;
  leverage_reason: string | null;
  savings_low: number | null;
  savings_high: number | null;
  strategy_summary: string | null;
  created_at: string;
  closed_at: string | null;
}

export interface NegotiationMessage {
  id: string;
  negotiation_id: string;
  direction: MessageDirection;
  subject: string;
  body: string;
  status: MessageStatus;
  language: Language;
  created_at: string;
}

export interface Benchmark {
  id: string;
  company_id: string;
  product: string;
  tier: string;
  company_size_bucket: CompanySizeBucket;
  price_per_seat: number;
  currency: Currency;
  source: string;
  confidence: Confidence;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Alternative {
  id: string;
  contract_id: string;
  alt_product: string;
  alt_price_per_seat: number;
  notes: string | null;
}

export type EventType =
  | 'contract.created'
  | 'contract.updated'
  | 'contract.imported'
  | 'contract.deleted'
  | 'negotiation.prepared'
  | 'negotiation.closed'
  | 'message.approved'
  | 'message.sent'
  | 'reply.logged'
  | 'reply.analyzed'
  | 'strategy.run'
  | 'draft.generated'
  | 'team.invited'
  | 'alert.created';

export interface AppEvent {
  id: string;
  company_id: string;
  actor_id: string | null;
  type: EventType;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: string;
  company_id: string;
  contract_id: string | null;
  title: string;
  body: string;
  lead_days: number;
  read: boolean;
  created_at: string;
}

export interface TeamMember {
  id: string;
  company_id: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  status: 'invited' | 'active';
  invite_token: string;
  invited_at: string;
  accepted_at: string | null;
}

export interface Database {
  company: Company;
  vendors: Vendor[];
  contracts: Contract[];
  negotiations: Negotiation[];
  messages: NegotiationMessage[];
  benchmarks: Benchmark[];
  alternatives: Alternative[];
  events: AppEvent[];
  notifications: Notification[];
  team: TeamMember[];
}

/** Extraction result from the LLM. Every field can be null: never invented. */
export interface ExtractField<T> {
  value: T | null;
  confidence: Confidence;
  note?: string | null;
}

export interface ExtractedContract {
  vendor_name: ExtractField<string>;
  product: ExtractField<string>;
  price_amount: ExtractField<number>;
  currency: ExtractField<Currency>;
  billing_cycle: ExtractField<BillingCycle>;
  seats_purchased: ExtractField<number>;
  start_date: ExtractField<string>;
  end_date: ExtractField<string>;
  notice_days: ExtractField<number>;
  auto_renew: ExtractField<boolean>;
  price_increase_cap_percent: ExtractField<number>;
  category: ExtractField<string>;
  missing_fields: string[];
}

export interface TacticRecommendation {
  id: TacticId;
  title: string;
  reasoning: string;
  priority: 1 | 2 | 3;
}

export interface Strategy {
  leverage: Leverage;
  leverage_reason: string;
  savings_range_low: number | null;
  savings_range_high: number | null;
  target_price: number | null;
  walkaway_price: number | null;
  tactics: TacticRecommendation[];
  summary: string;
  benchmark_note: string;
  recommended_action: string;
  honest_warning: string | null;
}

export interface DraftMessage {
  subject: string;
  body: string;
  language: Language;
  tactics_used: TacticId[];
}

export interface ReplyAnalysis {
  summary: string;
  vendor_stance: 'accepting' | 'partial' | 'resisting' | 'unclear';
  counter_subject: string;
  counter_body: string;
}
