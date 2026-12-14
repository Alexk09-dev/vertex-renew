
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "alert_log": {
                  Row: {
                    "channel": string,"company_id": string,"contract_id": string,"id": string,"lead_days": number,"sent_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"company_id": string,"contract_id": string,"id"?: string,"lead_days": number,"sent_on"?: string
                  }
                  Update: {
                    "channel"?: string,"company_id"?: string,"contract_id"?: string,"id"?: string,"lead_days"?: number,"sent_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "alert_log_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alert_log_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "contracts"
      referencedColumns: ["id"]
    }
                  ]
                },"alternatives": {
                  Row: {
                    "alt_price_per_seat": number,"alt_product": string,"contract_id": string,"created_at": string,"id": string,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_price_per_seat"?: number,"alt_product": string,"contract_id": string,"created_at"?: string,"id"?: string,"notes"?: string | null
                  }
                  Update: {
                    "alt_price_per_seat"?: number,"alt_product"?: string,"contract_id"?: string,"created_at"?: string,"id"?: string,"notes"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "alternatives_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "contracts"
      referencedColumns: ["id"]
    }
                  ]
                },"benchmarks": {
                  Row: {
                    "company_id": string,"company_size_bucket": Database["public"]['Enums']["company_size_bucket_t"],"confidence": Database["public"]['Enums']["confidence_t"],"created_at": string,"currency": string,"id": string,"notes": string | null,"price_per_seat": number,"product": string,"source": string,"tier": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"company_size_bucket"?: Database["public"]['Enums']["company_size_bucket_t"],"confidence"?: Database["public"]['Enums']["confidence_t"],"created_at"?: string,"currency"?: string,"id"?: string,"notes"?: string | null,"price_per_seat": number,"product": string,"source": string,"tier"?: string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"company_size_bucket"?: Database["public"]['Enums']["company_size_bucket_t"],"confidence"?: Database["public"]['Enums']["confidence_t"],"created_at"?: string,"currency"?: string,"id"?: string,"notes"?: string | null,"price_per_seat"?: number,"product"?: string,"source"?: string,"tier"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "benchmarks_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "alert_lead_days": (number)[],"created_at": string,"default_language": string,"fee_rate": number,"id": string,"llm_daily_limit": number,"name": string,"size_employees": number,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_lead_days"?: (number)[],"created_at"?: string,"default_language"?: string,"fee_rate"?: number,"id"?: string,"llm_daily_limit"?: number,"name": string,"size_employees"?: number,"timezone"?: string
                  }
                  Update: {
                    "alert_lead_days"?: (number)[],"created_at"?: string,"default_language"?: string,"fee_rate"?: number,"id"?: string,"llm_daily_limit"?: number,"name"?: string,"size_employees"?: number,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"contracts": {
                  Row: {
                    "auto_renew": boolean,"billing_cycle": Database["public"]['Enums']["billing_cycle_t"],"company_id": string,"created_at": string,"currency": string,"document_name": string | null,"document_path": string | null,"end_date": string,"id": string,"notes": string | null,"notice_days": number,"price_amount": number,"price_increase_cap_percent": number | null,"product": string,"seats_purchased": number,"seats_used": number | null,"source": Database["public"]['Enums']["contract_source_t"],"start_date": string,"status": Database["public"]['Enums']["contract_status_t"],"updated_at": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_renew"?: boolean,"billing_cycle"?: Database["public"]['Enums']["billing_cycle_t"],"company_id": string,"created_at"?: string,"currency"?: string,"document_name"?: string | null,"document_path"?: string | null,"end_date": string,"id"?: string,"notes"?: string | null,"notice_days"?: number,"price_amount": number,"price_increase_cap_percent"?: number | null,"product": string,"seats_purchased"?: number,"seats_used"?: number | null,"source"?: Database["public"]['Enums']["contract_source_t"],"start_date": string,"status"?: Database["public"]['Enums']["contract_status_t"],"updated_at"?: string,"vendor_id": string
                  }
                  Update: {
                    "auto_renew"?: boolean,"billing_cycle"?: Database["public"]['Enums']["billing_cycle_t"],"company_id"?: string,"created_at"?: string,"currency"?: string,"document_name"?: string | null,"document_path"?: string | null,"end_date"?: string,"id"?: string,"notes"?: string | null,"notice_days"?: number,"price_amount"?: number,"price_increase_cap_percent"?: number | null,"product"?: string,"seats_purchased"?: number,"seats_used"?: number | null,"source"?: Database["public"]['Enums']["contract_source_t"],"start_date"?: string,"status"?: Database["public"]['Enums']["contract_status_t"],"updated_at"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contracts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contracts_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "actor_id": string | null,"company_id": string,"created_at": string,"id": string,"payload": NonNullable<Json>,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"message": string,"page": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"message": string,"page"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"message"?: string,"page"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"llm_usage": {
                  Row: {
                    "company_id": string,"completion_tokens": number,"created_at": string,"error": string | null,"function_name": string,"id": string,"model": string,"ok": boolean,"prompt_tokens": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"completion_tokens"?: number,"created_at"?: string,"error"?: string | null,"function_name": string,"id"?: string,"model": string,"ok"?: boolean,"prompt_tokens"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"completion_tokens"?: number,"created_at"?: string,"error"?: string | null,"function_name"?: string,"id"?: string,"model"?: string,"ok"?: boolean,"prompt_tokens"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "llm_usage_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"negotiation_messages": {
                  Row: {
                    "body": string,"created_at": string,"direction": Database["public"]['Enums']["message_direction_t"],"id": string,"language": string,"negotiation_id": string,"status": Database["public"]['Enums']["message_status_t"],"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"direction": Database["public"]['Enums']["message_direction_t"],"id"?: string,"language"?: string,"negotiation_id": string,"status"?: Database["public"]['Enums']["message_status_t"],"subject": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"direction"?: Database["public"]['Enums']["message_direction_t"],"id"?: string,"language"?: string,"negotiation_id"?: string,"status"?: Database["public"]['Enums']["message_status_t"],"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "negotiation_messages_negotiation_id_fkey"
      columns: ["negotiation_id"]
isOneToOne: false
      referencedRelation: "negotiations"
      referencedColumns: ["id"]
    }
                  ]
                },"negotiations": {
                  Row: {
                    "benchmark_ids": (string)[],"closed_at": string | null,"contract_id": string,"created_at": string,"final_price": number | null,"id": string,"leverage": Database["public"]['Enums']["leverage_t"] | null,"leverage_reason": string | null,"original_price": number,"savings_amount": number | null,"savings_high": number | null,"savings_low": number | null,"status": Database["public"]['Enums']["negotiation_status_t"],"strategy_summary": string | null,"tactics": NonNullable<Json>,"target_price": number | null,"walkaway_price": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "benchmark_ids"?: (string)[],"closed_at"?: string | null,"contract_id": string,"created_at"?: string,"final_price"?: number | null,"id"?: string,"leverage"?: Database["public"]['Enums']["leverage_t"] | null,"leverage_reason"?: string | null,"original_price": number,"savings_amount"?: number | null,"savings_high"?: number | null,"savings_low"?: number | null,"status"?: Database["public"]['Enums']["negotiation_status_t"],"strategy_summary"?: string | null,"tactics"?: NonNullable<Json>,"target_price"?: number | null,"walkaway_price"?: number | null
                  }
                  Update: {
                    "benchmark_ids"?: (string)[],"closed_at"?: string | null,"contract_id"?: string,"created_at"?: string,"final_price"?: number | null,"id"?: string,"leverage"?: Database["public"]['Enums']["leverage_t"] | null,"leverage_reason"?: string | null,"original_price"?: number,"savings_amount"?: number | null,"savings_high"?: number | null,"savings_low"?: number | null,"status"?: Database["public"]['Enums']["negotiation_status_t"],"strategy_summary"?: string | null,"tactics"?: NonNullable<Json>,"target_price"?: number | null,"walkaway_price"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "negotiations_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "contracts"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"company_id": string,"contract_id": string | null,"created_at": string,"id": string,"lead_days": number,"read": boolean,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"company_id": string,"contract_id"?: string | null,"created_at"?: string,"id"?: string,"lead_days": number,"read"?: boolean,"title": string
                  }
                  Update: {
                    "body"?: string,"company_id"?: string,"contract_id"?: string | null,"created_at"?: string,"id"?: string,"lead_days"?: number,"read"?: boolean,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_contract_id_fkey"
      columns: ["contract_id"]
isOneToOne: false
      referencedRelation: "contracts"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string,"id": string,"role": Database["public"]['Enums']["team_role_t"]
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"email": string,"id": string,"role"?: Database["public"]['Enums']["team_role_t"]
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string,"id"?: string,"role"?: Database["public"]['Enums']["team_role_t"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "accepted_at": string | null,"company_id": string,"email": string,"id": string,"invite_token": string,"invited_at": string,"role": Database["public"]['Enums']["team_role_t"],"status": Database["public"]['Enums']["team_status_t"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"company_id": string,"email": string,"id"?: string,"invite_token"?: string,"invited_at"?: string,"role"?: Database["public"]['Enums']["team_role_t"],"status"?: Database["public"]['Enums']["team_status_t"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"company_id"?: string,"email"?: string,"id"?: string,"invite_token"?: string,"invited_at"?: string,"role"?: Database["public"]['Enums']["team_role_t"],"status"?: Database["public"]['Enums']["team_status_t"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"vendors": {
                  Row: {
                    "category": string | null,"company_id": string,"created_at": string,"id": string,"name": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"name": string,"website"?: string | null
                  }
                  Update: {
                    "category"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendors_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "current_company_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["team_role_t"]
                           },
"delete_my_company":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"llm_calls_today":
{ Args: { "target_company": string }; Returns: number
                           },
"mark_expired_contracts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"shares_company_of_contract":
{ Args: { "target_contract": string }; Returns: boolean
                           },
"shares_company_of_negotiation":
{ Args: { "target_negotiation": string }; Returns: boolean
                           }
          }
          Enums: {
            "billing_cycle_t": "monthly"|"annual","company_size_bucket_t": "10-50"|"51-200"|"201-1000","confidence_t": "low"|"medium"|"high","contract_source_t": "manual"|"invoice"|"email"|"csv","contract_status_t": "active"|"negotiating"|"renewed"|"cancelled"|"expired","leverage_t": "strong"|"medium"|"weak","message_direction_t": "outbound"|"inbound","message_status_t": "draft"|"approved"|"sent","negotiation_status_t": "draft"|"awaiting_approval"|"sent"|"counter_received"|"closed","team_role_t": "owner"|"admin"|"member","team_status_t": "invited"|"active"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "billing_cycle_t": ["monthly", "annual"],"company_size_bucket_t": ["10-50", "51-200", "201-1000"],"confidence_t": ["low", "medium", "high"],"contract_source_t": ["manual", "invoice", "email", "csv"],"contract_status_t": ["active", "negotiating", "renewed", "cancelled", "expired"],"leverage_t": ["strong", "medium", "weak"],"message_direction_t": ["outbound", "inbound"],"message_status_t": ["draft", "approved", "sent"],"negotiation_status_t": ["draft", "awaiting_approval", "sent", "counter_received", "closed"],"team_role_t": ["owner", "admin", "member"],"team_status_t": ["invited", "active"]
          }
        }
} as const
