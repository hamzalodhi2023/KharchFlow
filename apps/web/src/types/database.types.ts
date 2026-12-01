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
            "accounts": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"created_at": string,"currency": string,"id": string,"name": string,"opening_balance": number,"opening_date": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type": Database["public"]['Enums']["account_type"],"created_at"?: string,"currency"?: string,"id"?: string,"name": string,"opening_balance"?: number,"opening_date"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"created_at"?: string,"currency"?: string,"id"?: string,"name"?: string,"opening_balance"?: number,"opening_date"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bill_payments": {
                  Row: {
                    "amount": number | null,"bill_id": string,"created_at": string,"due_date": string,"id": string,"idempotency_key": string,"paid_on": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"bill_id": string,"created_at"?: string,"due_date": string,"id"?: string,"idempotency_key": string,"paid_on"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number | null,"bill_id"?: string,"created_at"?: string,"due_date"?: string,"id"?: string,"idempotency_key"?: string,"paid_on"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bill_payments_bill_id_fkey"
      columns: ["bill_id"]
isOneToOne: false
      referencedRelation: "bills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bill_payments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bills": {
                  Row: {
                    "amount": number | null,"category_id": string | null,"created_at": string,"currency": string,"due_date": string,"frequency": Database["public"]['Enums']["bill_frequency"],"id": string,"name": string,"notes": string | null,"reminder_days_before": number,"status": Database["public"]['Enums']["bill_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"category_id"?: string | null,"created_at"?: string,"currency"?: string,"due_date": string,"frequency"?: Database["public"]['Enums']["bill_frequency"],"id"?: string,"name": string,"notes"?: string | null,"reminder_days_before"?: number,"status"?: Database["public"]['Enums']["bill_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number | null,"category_id"?: string | null,"created_at"?: string,"currency"?: string,"due_date"?: string,"frequency"?: Database["public"]['Enums']["bill_frequency"],"id"?: string,"name"?: string,"notes"?: string | null,"reminder_days_before"?: number,"status"?: Database["public"]['Enums']["bill_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bills_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bills_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"budgets": {
                  Row: {
                    "amount": number,"budget_scope_key": string | null,"category_id": string | null,"created_at": string,"end_date": string,"id": string,"name": string,"period": Database["public"]['Enums']["budget_period"],"start_date": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"budget_scope_key"?: never,"category_id"?: string | null,"created_at"?: string,"end_date": string,"id"?: string,"name": string,"period"?: Database["public"]['Enums']["budget_period"],"start_date": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"budget_scope_key"?: never,"category_id"?: string | null,"created_at"?: string,"end_date"?: string,"id"?: string,"name"?: string,"period"?: Database["public"]['Enums']["budget_period"],"start_date"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "color": string,"created_at": string,"icon": string,"id": string,"is_default": boolean,"name": string,"type": Database["public"]['Enums']["category_type"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_default"?: boolean,"name": string,"type": Database["public"]['Enums']["category_type"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"type"?: Database["public"]['Enums']["category_type"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"preferred_currency": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string,"id": string,"preferred_currency"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"preferred_currency"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recurring_transactions": {
                  Row: {
                    "account_id": string,"amount": number,"category_id": string,"created_at": string,"description": string | null,"end_date": string | null,"frequency": Database["public"]['Enums']["recurrence_frequency"],"id": string,"last_run_on": string | null,"next_occurrence_date": string,"payment_method": Database["public"]['Enums']["payment_method"] | null,"start_date": string,"status": Database["public"]['Enums']["recurring_status"],"title": string,"type": Database["public"]['Enums']["transaction_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"category_id": string,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"frequency": Database["public"]['Enums']["recurrence_frequency"],"id"?: string,"last_run_on"?: string | null,"next_occurrence_date": string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"start_date": string,"status"?: Database["public"]['Enums']["recurring_status"],"title": string,"type": Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"category_id"?: string,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"frequency"?: Database["public"]['Enums']["recurrence_frequency"],"id"?: string,"last_run_on"?: string | null,"next_occurrence_date"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"start_date"?: string,"status"?: Database["public"]['Enums']["recurring_status"],"title"?: string,"type"?: Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "recurring_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"savings_contributions": {
                  Row: {
                    "amount": number,"contribution_date": string,"created_at": string,"goal_id": string,"id": string,"idempotency_key": string,"kind": Database["public"]['Enums']["contribution_kind"],"note": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"contribution_date": string,"created_at"?: string,"goal_id": string,"id"?: string,"idempotency_key": string,"kind": Database["public"]['Enums']["contribution_kind"],"note"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"contribution_date"?: string,"created_at"?: string,"goal_id"?: string,"id"?: string,"idempotency_key"?: string,"kind"?: Database["public"]['Enums']["contribution_kind"],"note"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "savings_contributions_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "savings_goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "savings_contributions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"savings_goals": {
                  Row: {
                    "created_at": string,"currency": string,"description": string | null,"id": string,"name": string,"status": Database["public"]['Enums']["goal_status"],"target_amount": number,"target_date": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"description"?: string | null,"id"?: string,"name": string,"status"?: Database["public"]['Enums']["goal_status"],"target_amount": number,"target_date"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"description"?: string | null,"id"?: string,"name"?: string,"status"?: Database["public"]['Enums']["goal_status"],"target_amount"?: number,"target_date"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "savings_goals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "account_id": string,"amount": number,"category_id": string | null,"created_at": string,"description": string | null,"id": string,"notes": string | null,"payment_method": Database["public"]['Enums']["payment_method"] | null,"title": string,"transaction_date": string,"transfer_account_id": string | null,"type": Database["public"]['Enums']["transaction_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"notes"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"title": string,"transaction_date"?: string,"transfer_account_id"?: string | null,"type": Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"notes"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"title"?: string,"transaction_date"?: string,"transfer_account_id"?: string | null,"type"?: Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_transfer_account_id_fkey"
      columns: ["transfer_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "transactions_transfer_account_id_fkey"
      columns: ["transfer_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "account_balances": {
                  Row: {
                    "account_id": string,"account_type": Database["public"]['Enums']["account_type"],"created_at": string,"currency": string,"current_balance": number | null,"expense_total": number | null,"income_total": number | null,"name": string,"opening_balance": number,"opening_date": string,"transaction_count": number | null,"transfer_in_total": number | null,"transfer_out_total": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "accounts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_progress": {
                  Row: {
                    "amount": number,"budget_id": string,"category_color": string | null,"category_icon": string | null,"category_id": string | null,"category_name": string | null,"created_at": string,"end_date": string,"is_current": boolean | null,"is_overspent": boolean | null,"name": string,"period": Database["public"]['Enums']["budget_period"],"remaining": number | null,"spent": number | null,"start_date": string,"updated_at": string,"usage_percentage": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "budgets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "create_transfer":
{ Args: { "p_amount": number,"p_description"?: string,"p_from_account_id": string,"p_notes"?: string,"p_title"?: string,"p_to_account_id": string,"p_transaction_date"?: string }; Returns: {
              "account_id": string,
"amount": number,
"category_id": string | null,
"created_at": string,
"description": string | null,
"id": string,
"notes": string | null,
"payment_method": Database["public"]['Enums']["payment_method"] | null,
"title": string,
"transaction_date": string,
"transfer_account_id": string | null,
"type": Database["public"]['Enums']["transaction_type"],
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "transactions"
        isOneToOne: true
        isSetofReturn: false
      } },
"delete_account_with_data":
{ Args: { "p_account_id": string,"p_transfer_to_account_id"?: string | null }; Returns: {
              "deleted_transactions": number,"moved_transactions": number
            }[]
                           },
"delete_category":
{ Args: { "p_category_id": string,"p_reassign_to_category_id"?: string }; Returns: {
              "budgets_reassigned": number,"transactions_reassigned": number
            }[]
                           },
"delete_own_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_budget_utilization":
{ Args: { "p_as_of"?: string }; Returns: {
              "amount": number,"budget_id": string,"category_color": string,"category_icon": string,"category_id": string,"category_name": string,"end_date": string,"is_current": boolean,"is_overspent": boolean,"name": string,"period": Database["public"]['Enums']["budget_period"],"remaining": number,"spent": number,"start_date": string,"usage_percentage": number
            }[]
                           },
"get_category_breakdown":
{ Args: { "p_end_date": string,"p_start_date": string,"p_type"?: Database["public"]['Enums']["category_type"] }; Returns: {
              "category_color": string,"category_icon": string,"category_id": string,"category_name": string,"share_percentage": number,"total": number,"transaction_count": number
            }[]
                           },
"get_financial_summary":
{ Args: { "p_end_date"?: string,"p_start_date"?: string }; Returns: {
              "expense_count": number,"income_count": number,"net_savings": number,"savings_rate": number,"total_expenses": number,"total_income": number,"transaction_count": number
            }[]
                           },
"get_monthly_trends":
{ Args: { "p_months"?: number }; Returns: {
              "expenses": number,"income": number,"month_label": string,"month_start": string,"net": number
            }[]
                           },
"get_top_spending_categories":
{ Args: { "p_end_date": string,"p_limit"?: number,"p_start_date": string }; Returns: {
              "category_color": string,"category_icon": string,"category_id": string,"category_name": string,"share_percentage": number,"total": number,"transaction_count": number
            }[]
                           },
"get_total_balance":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_category_usable":
{ Args: { "p_category_id": string }; Returns: boolean
                           },
"is_owned_account":
{ Args: { "p_account_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "account_type": "cash"|"bank"|"digital_wallet","bill_frequency": "once"|"weekly"|"monthly"|"yearly","bill_status": "unpaid"|"paid","budget_period": "monthly"|"custom","category_type": "income"|"expense","contribution_kind": "deposit"|"withdrawal","goal_status": "active"|"paused"|"completed"|"archived","payment_method": "cash"|"card"|"bank_transfer"|"mobile_wallet"|"other","recurrence_frequency": "daily"|"weekly"|"monthly"|"yearly","recurring_status": "active"|"paused"|"cancelled","transaction_type": "income"|"expense"|"transfer"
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
            "account_type": ["cash", "bank", "digital_wallet"],"bill_frequency": ["once", "weekly", "monthly", "yearly"],"bill_status": ["unpaid", "paid"],"budget_period": ["monthly", "custom"],"category_type": ["income", "expense"],"contribution_kind": ["deposit", "withdrawal"],"goal_status": ["active", "paused", "completed", "archived"],"payment_method": ["cash", "card", "bank_transfer", "mobile_wallet", "other"],"recurrence_frequency": ["daily", "weekly", "monthly", "yearly"],"recurring_status": ["active", "paused", "cancelled"],"transaction_type": ["income", "expense", "transfer"]
          }
        }
} as const
