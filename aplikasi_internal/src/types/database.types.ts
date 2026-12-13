// =============================================================
// TutahTitah Ecosystem - Supabase Database Types (Local Blueprint)
// Generated manually from schema snapshot (format follows
// `supabase gen types typescript`). Do NOT run against DB.
// =============================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          id: number
          kas_share: number | null
          profit_share: number | null
        }
        Insert: {
          id: number
          kas_share?: number | null
          profit_share?: number | null
        }
        Update: {
          id?: number
          kas_share?: number | null
          profit_share?: number | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          created_at: string
          id: number
          image_url: string
          is_active: boolean | null
          placement: string
          title: string | null
        }
        Insert: {
          created_at?: string
          id?: never
          image_url: string
          is_active?: boolean | null
          placement: string
          title?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          image_url?: string
          is_active?: boolean | null
          placement?: string
          title?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          auth_id: string
          created_at: string | null
          id: string
          image_url: string | null
          merchant_id: string
          name: string
          price: number
          product_id: string | null
          qty: number
          selected_variants: Json | null
        }
        Insert: {
          auth_id: string
          created_at?: string | null
          id?: string
          image_url?: string | null
          merchant_id: string
          name: string
          price?: number
          product_id?: string | null
          qty?: number
          selected_variants?: Json | null
        }
        Update: {
          auth_id?: string
          created_at?: string | null
          id?: string
          image_url?: string | null
          merchant_id?: string
          name?: string
          price?: number
          product_id?: string | null
          qty?: number
          selected_variants?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          chat_type: string
          created_at: string | null
          customer_id: string | null
          id: string
          initiator_id: string | null
          is_disabled_by_admin: boolean
          is_deleted_by_customer: boolean | null
          is_deleted_by_participant: boolean | null
          order_id: number | null
          participant_id: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          chat_type: string
          created_at?: string | null
          customer_id?: string | null
          id?: string
          initiator_id?: string | null
          is_disabled_by_admin?: boolean
          is_deleted_by_customer?: boolean | null
          is_deleted_by_participant?: boolean | null
          order_id?: number | null
          participant_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          chat_type?: string
          created_at?: string | null
          customer_id?: string | null
          id?: string
          initiator_id?: string | null
          is_disabled_by_admin?: boolean
          is_deleted_by_customer?: boolean | null
          is_deleted_by_participant?: boolean | null
          order_id?: number | null
          participant_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chats_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }

      customer_addresses: {
        Row: {
          auth_id: string | null
          created_at: string | null
          full_address: string
          id: string
          is_default: boolean | null
          label: string
        }
        Insert: {
          auth_id?: string | null
          created_at?: string | null
          full_address: string
          id?: string
          is_default?: boolean | null
          label: string
        }
        Update: {
          auth_id?: string | null
          created_at?: string | null
          full_address?: string
          id?: string
          is_default?: boolean | null
          label?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          auth_id: string | null
          avatar_url: string | null
          created_at: string | null
          default_shift_code: string | null
          email: string | null
          id: string
          name: string
          phone: string
          saved_addresses: Json | null
        }
        Insert: {
          address?: string | null
          auth_id?: string | null
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name: string
          phone: string
          saved_addresses?: Json | null
        }
        Update: {
          address?: string | null
          auth_id?: string | null
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string
          saved_addresses?: Json | null
        }
        Relationships: []
      }
      draft_orders: {
        Row: {
          auth_id: string
          created_at: string | null
          id: string
          items: Json
          merchant_id: string | null
          tipe_layanan: string
        }
        Insert: {
          auth_id: string
          created_at?: string | null
          id?: string
          items?: Json
          merchant_id?: string | null
          tipe_layanan?: string
        }
        Update: {
          auth_id?: string
          created_at?: string | null
          id?: string
          items?: Json
          merchant_id?: string | null
          tipe_layanan?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_orders_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          account_number: string | null
          account_number_2: string | null
          auth_id: string | null
          bank_name: string | null
          bank_name_2: string | null
          created_at: string | null
          email: string | null
          full_name: string
          id: string
          is_online: boolean | null
          is_fine_exempt: boolean | null
          is_attendance_active: boolean | null
          is_super_admin: boolean | null
          phone: string | null
          pin: string
          role: "admin" | "courier"
          warning_points: number | null
        }
        Insert: {
          account_number?: string | null
          account_number_2?: string | null
          auth_id?: string | null
          bank_name?: string | null
          bank_name_2?: string | null
          created_at?: string | null
          default_shift_code?: string | null
          email?: string | null
          full_name: string
          id?: string
          is_online?: boolean | null
          is_fine_exempt?: boolean | null
          is_attendance_active?: boolean | null
          is_super_admin?: boolean | null
          phone?: string | null
          pin: string
          role: "admin" | "courier"
          warning_points?: number | null
        }
        Update: {
          account_number?: string | null
          account_number_2?: string | null
          auth_id?: string | null
          bank_name?: string | null
          bank_name_2?: string | null
          created_at?: string | null
          default_shift_code?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_online?: boolean | null
          is_fine_exempt?: boolean | null
          is_attendance_active?: boolean | null
          is_super_admin?: boolean | null
          phone?: string | null
          pin?: string
          role?: "admin" | "courier"
          warning_points?: number | null
        }
        Relationships: []
      }
      favorite_products: {
        Row: {
          auth_id: string
          created_at: string | null
          id: string
          product_id: string
        }
        Insert: {
          auth_id: string
          created_at?: string | null
          id?: string
          product_id: string
        }
        Update: {
          auth_id?: string
          created_at?: string | null
          id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_followers: {
        Row: {
          created_at: string | null
          customer_id: string
          id: string
          merchant_id: string
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          id?: string
          merchant_id: string
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          id?: string
          merchant_id?: string
        }
        Relationships: []
      }
      merchants: {
        Row: {
          address: string | null
          banner_url: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          is_custom_order: boolean | null
          logo_url: string | null
          name: string
          operating_hours: Json | null
          owner_id: string
          rejection_reason: string | null
          status: string | null
          warning_points: number | null
        }
        Insert: {
          address?: string | null
          banner_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_custom_order?: boolean | null
          logo_url?: string | null
          name: string
          operating_hours?: Json | null
          owner_id: string
          rejection_reason?: string | null
          status?: string | null
          warning_points?: number | null
        }
        Update: {
          address?: string | null
          banner_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_custom_order?: boolean | null
          logo_url?: string | null
          name?: string
          operating_hours?: Json | null
          owner_id?: string
          rejection_reason?: string | null
          status?: string | null
          warning_points?: number | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          chat_id: string
          content: string
          created_at: string | null
          id: string
          is_deleted_by_customer: boolean | null
          is_deleted_by_participant: boolean | null
          is_read: boolean | null
          metadata: Json | null
          sender_id: string
          sender_type: string
        }
        Insert: {
          chat_id: string
          content: string
          created_at?: string | null
          id?: string
          is_deleted_by_customer?: boolean | null
          is_deleted_by_participant?: boolean | null
          is_read?: boolean | null
          metadata?: Json | null
          sender_id: string
          sender_type: string
        }
        Update: {
          chat_id?: string
          content?: string
          created_at?: string | null
          id?: string
          is_deleted_by_customer?: boolean | null
          is_deleted_by_participant?: boolean | null
          is_read?: boolean | null
          metadata?: Json | null
          sender_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          order_id: number
          price_per_item: number
          product_id: string
          quantity: number
          subtotal: number
        }
        Insert: {
          id?: string
          order_id: number
          price_per_item: number
          product_id: string
          quantity: number
          subtotal: number
        }
        Update: {
          id?: string
          order_id?: number
          price_per_item?: number
          product_id?: string
          quantity?: number
          subtotal?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_assignments: {
        Row: {
          id: string
          order_id: number
          courier_id: string
          delivery_fee: number
          status: 'assigned' | 'bill_submitted' | 'completed' | 'cancelled' | 'removed'
          bill_subtotal: number
          bill_details: string | null
          entrusted_items: Json
          bill_submitted_at: string | null
          removed_at: string | null
          removed_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          order_id: number
          courier_id: string
          delivery_fee?: number
          status?: 'assigned' | 'bill_submitted' | 'completed' | 'cancelled' | 'removed'
          bill_subtotal?: number
          bill_details?: string | null
          entrusted_items?: Json
          bill_submitted_at?: string | null
          removed_at?: string | null
          removed_reason?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['order_assignments']['Insert']>
        Relationships: []
      }
      business_payment_profiles: {
        Row: { id: string; provider: string; account_number: string; account_holder_name: string; is_active: boolean; created_by: string | null; updated_by: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; provider: string; account_number: string; account_holder_name: string; is_active?: boolean; created_by?: string | null; updated_by?: string | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['business_payment_profiles']['Insert']>
        Relationships: []
      }
      orders: {
        Row: {
          assigned_courier_id: string | null
          bill_details: string | null
          bill_sent: boolean | null
          completed_at: string | null
          created_at: string | null
          customer_address: string | null
          customer_id: string | null
          customer_name: string | null
          customer_wa: string
          delivery_fee: number | null
          dispatched_at: string | null
          failed_couriers: Json | null
          id: number
          image_url: string | null
          is_deleted: boolean | null
          is_favorite: boolean | null
          items: Json | null
          kendala_info: string | null
          merchant_id: string | null
          raw_order_text: string
          status: string | null
          tipe_layanan: string | null
          total_amount: number | null
          total_price: number | null
          is_group_order: boolean
          group_bill_ready: boolean
          group_bill_sent_at: string | null
        }
        Insert: {
          assigned_courier_id?: string | null
          bill_details?: string | null
          bill_sent?: boolean | null
          completed_at?: string | null
          created_at?: string | null
          customer_address?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_wa: string
          delivery_fee?: number | null
          dispatched_at?: string | null
          failed_couriers?: Json | null
          id?: never
          image_url?: string | null
          is_deleted?: boolean | null
          is_favorite?: boolean | null
          items?: Json | null
          kendala_info?: string | null
          merchant_id?: string | null
          raw_order_text: string
          status?: string | null
          tipe_layanan?: string | null
          total_amount?: number | null
          total_price?: number | null
          is_group_order?: boolean
          group_bill_ready?: boolean
          group_bill_sent_at?: string | null
        }
        Update: {
          assigned_courier_id?: string | null
          bill_details?: string | null
          bill_sent?: boolean | null
          completed_at?: string | null
          created_at?: string | null
          customer_address?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_wa?: string
          delivery_fee?: number | null
          dispatched_at?: string | null
          failed_couriers?: Json | null
          id?: never
          image_url?: string | null
          is_deleted?: boolean | null
          is_favorite?: boolean | null
          items?: Json | null
          kendala_info?: string | null
          merchant_id?: string | null
          raw_order_text?: string
          status?: string | null
          tipe_layanan?: string | null
          total_amount?: number | null
          total_price?: number | null
          is_group_order?: boolean
          group_bill_ready?: boolean
          group_bill_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_assigned_courier_id_fkey"
            columns: ["assigned_courier_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }

      products: {
        Row: {
          badge: string | null
          category: string | null
          created_at: string | null
          favorite_count: number | null
          id: string
          image_url: string | null
          is_available: boolean | null
          merchant_id: string
          name: string
          price: number
          rating_score: number | null
          total_ratings: number | null
          variants: Json | null
        }
        Insert: {
          badge?: string | null
          category?: string | null
          created_at?: string | null
          favorite_count?: number | null
          id?: string
          image_url?: string | null
          is_available?: boolean | null
          merchant_id: string
          name: string
          price: number
          rating_score?: number | null
          total_ratings?: number | null
          variants?: Json | null
        }
        Update: {
          badge?: string | null
          category?: string | null
          created_at?: string | null
          favorite_count?: number | null
          id?: string
          image_url?: string | null
          is_available?: boolean | null
          merchant_id?: string
          name?: string
          price?: number
          rating_score?: number | null
          total_ratings?: number | null
          variants?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "products_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      promos: {
        Row: {
          created_at: string
          id: number
          image_url: string
          is_active: boolean | null
          title: string
        }
        Insert: {
          created_at?: string
          id?: never
          image_url: string
          is_active?: boolean | null
          title: string
        }
        Update: {
          created_at?: string
          id?: never
          image_url?: string
          is_active?: boolean | null
          title?: string
        }
        Relationships: []
      }
      ratings: {
        Row: {
          created_at: string | null
          customer_id: string
          id: string
          order_id: number | null
          rating: number
          review: string | null
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          id?: string
          order_id?: number | null
          rating: number
          review?: string | null
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          id?: string
          order_id?: number | null
          rating?: number
          review?: string | null
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          admin_notes: string | null
          created_at: string | null
          customer_id: string
          feedback_at: string | null
          forwarded_at: string | null
          id: string
          order_id: number | null
          reason: string
          resolution_action: string | null
          status: string | null
          target_feedback: string | null
          target_id: string
          target_type: string
        }
        Insert: {
          admin_notes?: string | null
          created_at?: string | null
          customer_id: string
          feedback_at?: string | null
          forwarded_at?: string | null
          id?: string
          order_id?: number | null
          reason: string
          resolution_action?: string | null
          status?: string | null
          target_feedback?: string | null
          target_id: string
          target_type: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string | null
          customer_id?: string
          feedback_at?: string | null
          forwarded_at?: string | null
          id?: string
          order_id?: number | null
          reason?: string
          resolution_action?: string | null
          status?: string | null
          target_feedback?: string | null
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_settings: {
        Row: {
          id: number
          fine_per_minute: number | null
          weekly_admin_fee_percent: number | null
          grace_period_minutes: number | null
          auto_clockout_time: string | null
          week_start_dow: number | null; part_time_min_hours_per_week: number | null; part_time_fine_per_hour: number | null; daily_min_work_hours: number | null; daily_shortfall_fine_per_hour: number | null; early_clock_in_threshold_minutes: number | null
        }
        Insert: {
          id?: number
          fine_per_minute?: number | null
          weekly_admin_fee_percent?: number | null
          grace_period_minutes?: number | null
          auto_clockout_time?: string | null
          week_start_dow?: number | null; part_time_min_hours_per_week?: number | null; part_time_fine_per_hour?: number | null; daily_min_work_hours?: number | null; daily_shortfall_fine_per_hour?: number | null; early_clock_in_threshold_minutes?: number | null
        }
        Update: {
          id?: number
          fine_per_minute?: number | null
          weekly_admin_fee_percent?: number | null
          grace_period_minutes?: number | null
          auto_clockout_time?: string | null
          week_start_dow?: number | null; part_time_min_hours_per_week?: number | null; part_time_fine_per_hour?: number | null; daily_min_work_hours?: number | null; daily_shortfall_fine_per_hour?: number | null; early_clock_in_threshold_minutes?: number | null
        }
        Relationships: []
      }
      attendance_shifts: {
        Row: { shift_code: string; shift_name: string; max_clock_in_time: string; min_clock_out_time: string | null; is_active: boolean | null }
        Insert: { shift_code: string; shift_name: string; max_clock_in_time: string; min_clock_out_time: string | null; is_active?: boolean | null }
        Update: { shift_code?: string; shift_name?: string; max_clock_in_time?: string; min_clock_out_time?: string | null; is_active?: boolean | null }
        Relationships: []
      }
      courier_shift_overrides: {
        Row: { id: string; courier_id: string; schedule_date: string; shift_code: string; notes: string | null; created_by: string | null }
        Insert: { id?: string; courier_id: string; schedule_date: string; shift_code: string; notes?: string | null; created_by?: string | null }
        Update: { id?: string; courier_id?: string; schedule_date?: string; shift_code?: string; notes?: string | null; created_by?: string | null }
        Relationships: []
      }
      courier_work_schedules: {
        Row: { courier_id: string; works_sunday: boolean; works_monday: boolean; works_tuesday: boolean; works_wednesday: boolean; works_thursday: boolean; works_friday: boolean; works_saturday: boolean; updated_at: string; updated_by: string | null }
        Insert: { courier_id: string; works_sunday?: boolean; works_monday?: boolean; works_tuesday?: boolean; works_wednesday?: boolean; works_thursday?: boolean; works_friday?: boolean; works_saturday?: boolean; updated_at?: string; updated_by?: string | null }
        Update: { courier_id?: string; works_sunday?: boolean; works_monday?: boolean; works_tuesday?: boolean; works_wednesday?: boolean; works_thursday?: boolean; works_friday?: boolean; works_saturday?: boolean; updated_at?: string; updated_by?: string | null }
        Relationships: []
      }
      courier_leave_requests: {
        Row: { id: string; courier_id: string; start_date: string; end_date: string; leave_type: string; reason: string; status: string; reviewed_by: string | null; reviewed_at: string | null; admin_notes: string | null }
        Insert: { id?: string; courier_id: string; start_date: string; end_date: string; leave_type: string; reason: string; status?: string; reviewed_by?: string | null; reviewed_at?: string | null; admin_notes?: string | null }
        Update: { id?: string; courier_id?: string; start_date?: string; end_date?: string; leave_type?: string; reason?: string; status?: string; reviewed_by?: string | null; reviewed_at?: string | null; admin_notes?: string | null }
        Relationships: []
      }
      courier_attendances: {
        Row: { id: string; courier_id: string; attendance_date: string; shift_code: string; scheduled_max_time: string; scheduled_min_clock_out_time: string | null; clock_in_at: string | null; clock_out_at: string | null; is_auto_clocked_out: boolean | null; total_work_minutes: number | null; work_shortfall_minutes: number | null; work_shortfall_fine_amount: number | null; status: string; late_minutes: number | null; late_fine_amount: number | null; calculated_fine_amount: number | null; is_fine_overridden: boolean | null; fine_override_reason: string | null; early_clock_in_reason: string | null; courier_notes: string | null }
        Insert: { id?: string; courier_id: string; attendance_date: string; shift_code: string; scheduled_max_time: string; scheduled_min_clock_out_time: string | null; clock_in_at?: string | null; clock_out_at?: string | null; is_auto_clocked_out?: boolean | null; total_work_minutes?: number | null; work_shortfall_minutes?: number | null; work_shortfall_fine_amount?: number | null; status: string; late_minutes?: number | null; late_fine_amount?: number | null; calculated_fine_amount?: number | null; is_fine_overridden?: boolean | null; fine_override_reason?: string | null; early_clock_in_reason?: string | null; courier_notes?: string | null }
        Update: { id?: string; courier_id?: string; attendance_date?: string; shift_code?: string; scheduled_max_time?: string; scheduled_min_clock_out_time?: string | null; clock_in_at?: string | null; clock_out_at?: string | null; is_auto_clocked_out?: boolean | null; total_work_minutes?: number | null; work_shortfall_minutes?: number | null; work_shortfall_fine_amount?: number | null; status?: string; late_minutes?: number | null; late_fine_amount?: number | null; calculated_fine_amount?: number | null; is_fine_overridden?: boolean | null; fine_override_reason?: string | null; early_clock_in_reason?: string | null; courier_notes?: string | null }
        Relationships: []
      }
      courier_weekly_settlements: {
        Row: { id: string; courier_id: string; week_start_date: string; week_end_date: string; completed_orders_count: number | null; gross_delivery_fee: number | null; admin_fee_percent: number | null; admin_fee_amount: number | null; cash_fund_amount: number | null; total_attendance_days: number | null; total_late_days: number | null; total_late_minutes: number | null; total_late_fines: number | null; total_shortfall_minutes: number | null; total_work_shortfall_fines: number | null; manual_adjustment_amount: number | null; manual_adjustment_notes: string | null; total_deduction_amount: number | null; net_courier_earning: number | null; settlement_status: string }
        Insert: { id?: string; courier_id: string; week_start_date: string; week_end_date: string; completed_orders_count?: number | null; gross_delivery_fee?: number | null; admin_fee_percent?: number | null; admin_fee_amount?: number | null; cash_fund_amount?: number | null; total_attendance_days?: number | null; total_late_days?: number | null; total_late_minutes?: number | null; total_late_fines?: number | null; total_shortfall_minutes?: number | null; total_work_shortfall_fines?: number | null; manual_adjustment_amount?: number | null; manual_adjustment_notes?: string | null; total_deduction_amount?: number | null; net_courier_earning?: number | null; settlement_status?: string }
        Update: { id?: string; courier_id?: string; week_start_date?: string; week_end_date?: string; completed_orders_count?: number | null; gross_delivery_fee?: number | null; admin_fee_percent?: number | null; admin_fee_amount?: number | null; cash_fund_amount?: number | null; total_attendance_days?: number | null; total_late_days?: number | null; total_late_minutes?: number | null; total_late_fines?: number | null; total_shortfall_minutes?: number | null; total_work_shortfall_fines?: number | null; manual_adjustment_amount?: number | null; manual_adjustment_notes?: string | null; total_deduction_amount?: number | null; net_courier_earning?: number | null; settlement_status?: string }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      get_chat_summaries: {
        Args: Record<PropertyKey, never>
        Returns: {
          chat_type: string
          customer_id: string | null
          display_avatar: string | null
          display_name: string
          display_subtitle: string
          id: string
          initiator_id: string | null
          is_disabled_by_admin: boolean
          last_message: string
          last_time: string | null
          participant_id: string | null
          status: string | null
          unread_count: number
        }[]
      }
      get_chat_summary: {
        Args: { p_chat_id: string }
        Returns: {
          chat_type: string
          customer_id: string | null
          display_avatar: string | null
          display_name: string
          display_subtitle: string
          id: string
          initiator_id: string | null
          is_disabled_by_admin: boolean
          last_message: string
          last_time: string | null
          participant_id: string | null
          status: string | null
          unread_count: number
        }[]
      }
      rpc_soft_delete_all_chats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fetch_cctv_chats: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          chat_type: string
          display_name: string
          display_subtitle: string
          id: string
          is_disabled_by_admin: boolean
          last_message: string
          last_time: string | null
          status: string | null
        }[]
      }
      rpc_disable_chat_by_admin: {
        Args: { p_chat_id: string }
        Returns: undefined
      }
      rpc_soft_delete_chat: {
        Args: { p_chat_id: string }
        Returns: undefined
      }
      rpc_soft_delete_message: {
        Args: { p_msg_id: string }
        Returns: undefined
      }
      rpc_courier_clock_in: { Args: { p_courier_id: string; p_notes?: string }; Returns: Json }
      rpc_courier_clock_out: { Args: { p_courier_id: string; p_notes?: string }; Returns: Json }
      rpc_courier_submit_leave: { Args: { p_courier_id: string; p_start_date: string; p_end_date: string; p_leave_type: string; p_reason: string }; Returns: Json }
      rpc_superadmin_update_attendance_config: { Args: { p_admin_id: string; p_fine_per_minute: number; p_weekly_admin_fee_percent: number; p_grace_period_minutes: number; p_pagi_max_time: string; p_siang_max_time: string; p_malam_max_time: string; p_part_time_min_hours_per_week: number; p_part_time_fine_per_hour: number }; Returns: Json }
      rpc_superadmin_override_fine: { Args: { p_admin_id: string; p_attendance_id: string; p_new_fine_amount: number; p_reason: string }; Returns: Json }
      rpc_superadmin_set_courier_config: { Args: { p_admin_id: string; p_courier_id: string; p_default_shift_code: string; p_is_fine_exempt: boolean }; Returns: Json }
      rpc_superadmin_review_leave: { Args: { p_admin_id: string; p_leave_id: string; p_status: string; p_admin_notes?: string }; Returns: Json }
      rpc_superadmin_rollback_leave_date: { Args: { p_admin_id: string; p_leave_id: string; p_rollback_date: string; p_admin_notes: string }; Returns: Json }
      rpc_get_weekly_payroll_summary: { Args: { p_week_start?: string; p_week_end?: string; p_courier_id?: string }; Returns: Json[] }
      rpc_superadmin_get_courier_work_schedules: { Args: { p_admin_id: string }; Returns: Json[] }
      rpc_superadmin_save_courier_work_schedule: { Args: { p_admin_id: string; p_courier_id: string; p_works_sunday: boolean; p_works_monday: boolean; p_works_tuesday: boolean; p_works_wednesday: boolean; p_works_thursday: boolean; p_works_friday: boolean; p_works_saturday: boolean }; Returns: Json }
      rpc_superadmin_get_weekly_attendance_master: { Args: { p_admin_id: string; p_week_start: string; p_week_end: string }; Returns: Json[] }
      rpc_superadmin_get_weekly_approved_leaves: { Args: { p_admin_id: string; p_week_start: string; p_week_end: string }; Returns: Json[] }
      rpc_superadmin_finalize_weekly_settlement: { Args: { p_admin_id: string; p_week_start: string; p_week_end: string; p_courier_ids?: string[] | null; p_notes?: string | null }; Returns: Json }
      rpc_superadmin_mark_weekly_settlement_paid: { Args: { p_admin_id: string; p_week_start: string; p_week_end: string; p_courier_ids?: string[] | null }; Returns: Json }
      admin_update_manual_customer: { Args: { p_customer_id: string; p_name: string; p_phone: string; p_address?: string | null }; Returns: Json }
      admin_create_manual_order_v3: { Args: { p_customer_id?: string | null; p_customer_name?: string | null; p_customer_wa?: string | null; p_customer_address?: string | null; p_raw_order_text?: string | null; p_tipe_layanan?: string; p_status?: string; p_delivery_fee?: number; p_image_url?: string | null; p_assigned_courier_id?: string | null; p_dispatched_at?: string | null; p_inputted_by?: string | null }; Returns: number }
      rpc_courier_get_payslips: { Args: { p_courier_id: string; p_filter_mode: string; p_week_start?: string | null; p_year?: number | null; p_month?: number | null }; Returns: Json[] }
      courier_get_my_group_assignments: { Args: Record<PropertyKey, never>; Returns: {
        assignment_id: string
        order_id: number
        courier_id: string
        delivery_fee: number
        assignment_status: string
        bill_subtotal: number
        bill_details: string | null
        bill_submitted_at: string | null
        assignment_created_at: string
        assignment_updated_at: string
        order_status: string
        is_group_order: boolean
        group_bill_ready: boolean
        customer_name: string | null
        customer_wa: string
        customer_address: string | null
        raw_order_text: string
        tipe_layanan: string | null
        image_url: string | null
        order_created_at: string
        failed_couriers: Json | null
        inputted_by: string | null
        entrusted_items: Json
      }[] }
      courier_get_my_group_history: { Args: { p_search?: string | null; p_start?: string | null; p_end?: string | null; p_limit?: number }; Returns: {
        assignment_id: string
        order_id: number
        customer_name: string | null
        customer_wa: string
        customer_address: string | null
        tipe_layanan: string | null
        raw_order_text: string
        assignment_status: string
        order_status: string
        bill_subtotal: number
        delivery_fee: number
        total_assignment: number
        bill_details: string | null
        entrusted_items: Json
        action_time: string
      }[] }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

// ===== Helper types =====
type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"]

export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"]

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"]

// ===== Convenience aliases =====
export type AppSettings = Tables<"app_settings">
export type Banner = Tables<"banners">
export type CartItem = Tables<"cart_items">
export type Chat = Tables<"chats">
export type Customer = Tables<"customers">
export type CustomerAddress = Tables<"customer_addresses">
export type DraftOrder = Tables<"draft_orders">
export type Employee = Tables<"employees">
export type FavoriteProduct = Tables<"favorite_products">
export type Merchant = Tables<"merchants">
export type MerchantFollower = Tables<"merchant_followers">
export type Message = Tables<"messages">
export type Order = Tables<"orders">
export type OrderItem = Tables<"order_items">
export type Product = Tables<"products">
export type Promo = Tables<"promos">
export type Rating = Tables<"ratings">
export type Report = Tables<"reports">


