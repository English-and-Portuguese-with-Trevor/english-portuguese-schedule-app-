export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_alerts: {
        Row: {
          created_at: string
          email: string | null
          emailed_at: string | null
          id: number
          class_start: string | null
          item: string | null
          kind: "signup" | "subscriber" | "flag" | "report"
          name: string | null
          pushed_at: string | null
          read_at: string | null
          reason: string | null
          user_id: string | null
        }
        Insert: never
        Update: { read_at?: string | null }
        Relationships: []
      }
      availability_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          ends_on: string
          id: string
          starts_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_on: string
          id?: string
          starts_on: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_on?: string
          id?: string
          starts_on?: string
        }
        Relationships: []
      }
      availability_rules: {
        Row: {
          created_at: string
          created_by: string
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean
          slot_duration_minutes: number
          start_time: string
          timezone: string
        }
        Insert: {
          created_at?: string
          created_by: string
          day_of_week: number
          end_time: string
          id?: string
          is_active?: boolean
          slot_duration_minutes?: number
          start_time: string
          timezone?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean
          slot_duration_minutes?: number
          start_time?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing: {
        Row: {
          cancel_at_period_end: boolean
          current_period_end: string | null
          price_id: string | null
          status: string | null
          stripe_customer_id: string
          subscription_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          current_period_end?: string | null
          price_id?: string | null
          status?: string | null
          stripe_customer_id: string
          subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          current_period_end?: string | null
          price_id?: string | null
          status?: string | null
          stripe_customer_id?: string
          subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          flag_reason: string | null
          google_event_id: string | null
          id: string
          is_admin_override: boolean
          late_cancellation: boolean
          lesson_language: string | null
          meet_link: string | null
          notes: string | null
          reminder_sent_at: string | null
          reschedule_of: string | null
          session_slot_id: string
          status: string
          student_id: string
          student_timezone: string | null
          whatsapp: string | null
        }
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          flag_reason?: string | null
          google_event_id?: string | null
          id?: string
          is_admin_override?: boolean
          late_cancellation?: boolean
          lesson_language?: string | null
          meet_link?: string | null
          notes?: string | null
          reminder_sent_at?: string | null
          reschedule_of?: string | null
          session_slot_id: string
          status?: string
          student_id: string
          student_timezone?: string | null
          whatsapp?: string | null
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          flag_reason?: string | null
          google_event_id?: string | null
          id?: string
          is_admin_override?: boolean
          late_cancellation?: boolean
          lesson_language?: string | null
          meet_link?: string | null
          notes?: string | null
          reminder_sent_at?: string | null
          reschedule_of?: string | null
          session_slot_id?: string
          status?: string
          student_id?: string
          student_timezone?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_reschedule_of_fkey"
            columns: ["reschedule_of"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_session_slot_id_fkey"
            columns: ["session_slot_id"]
            isOneToOne: false
            referencedRelation: "session_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_progress: {
        Row: {
          card_id: string
          deck_id: string
          known: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          card_id: string
          deck_id: string
          known?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          card_id?: string
          deck_id?: string
          known?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_progress_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "decks"
            referencedColumns: ["id"]
          },
        ]
      }
      social_calls: {
        Row: {
          calls: number
          day: string
        }
        Insert: {
          calls?: number
          day?: string
        }
        Update: {
          calls?: number
          day?: string
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          ai_label: boolean
          approved_at: string | null
          caption: string
          claimed_at: string | null
          content: Json
          created_at: string
          ending_auto: string | null
          for_day: string | null
          holiday: string | null
          id: string
          kind: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          networks: string[]
          pictures: string[]
          post_at: string | null
          results: Json
          review: Json | null
          starred_at: string | null
          status: "draft" | "banked" | "approved" | "sending" | "sent" | "failed" | "skipped" | "holiday"
          tags: string[]
          updated_at: string
        }
        Insert: {
          ai_label?: boolean
          approved_at?: string | null
          caption: string
          claimed_at?: string | null
          content: Json
          created_at?: string
          ending_auto?: string | null
          for_day?: string | null
          holiday?: string | null
          id?: string
          kind: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          networks: string[]
          pictures?: string[]
          post_at?: string | null
          results?: Json
          review?: Json | null
          starred_at?: string | null
          status?: "draft" | "banked" | "approved" | "sending" | "sent" | "failed" | "skipped" | "holiday"
          tags?: string[]
          updated_at?: string
        }
        Update: {
          ai_label?: boolean
          approved_at?: string | null
          caption?: string
          claimed_at?: string | null
          content?: Json
          created_at?: string
          ending_auto?: string | null
          for_day?: string | null
          holiday?: string | null
          id?: string
          kind?: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          networks?: string[]
          pictures?: string[]
          post_at?: string | null
          results?: Json
          review?: Json | null
          starred_at?: string | null
          status?: "draft" | "banked" | "approved" | "sending" | "sent" | "failed" | "skipped" | "holiday"
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      social_refs: {
        Row: {
          comments: number | null
          created_at: string
          creator: string
          id: string
          kind: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          likes: number | null
          network: string
          note: string
          url: string
          views: number | null
        }
        Insert: {
          comments?: number | null
          created_at?: string
          creator: string
          id?: string
          kind: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          likes?: number | null
          network: string
          note?: string
          url: string
          views?: number | null
        }
        Update: {
          comments?: number | null
          created_at?: string
          creator?: string
          id?: string
          kind?: "words" | "quiz" | "fill" | "verb" | "expression" | "culture" | "question" | "review" | "mistake" | "meaning" | "choice"
          likes?: number | null
          network?: string
          note?: string
          url?: string
          views?: number | null
        }
        Relationships: []
      }
      social_settings: {
        Row: {
          auto_draft: boolean
          bio_ready: boolean
          buffer: Json | null
          early_from: string | null
          fill: Json | null
          holidays: Json | null
          holidays_skipped: string[]
          id: boolean
          networks: string[]
          plan: Json
          planned: Json
          videos: Json
        }
        Insert: {
          auto_draft?: boolean
          bio_ready?: boolean
          buffer?: Json | null
          early_from?: string | null
          fill?: Json | null
          holidays?: Json | null
          holidays_skipped?: string[]
          id?: boolean
          networks?: string[]
          plan?: Json
          planned?: Json
          videos?: Json
        }
        Update: {
          auto_draft?: boolean
          bio_ready?: boolean
          buffer?: Json | null
          early_from?: string | null
          fill?: Json | null
          holidays?: Json | null
          holidays_skipped?: string[]
          id?: boolean
          networks?: string[]
          plan?: Json
          planned?: Json
          videos?: Json
        }
        Relationships: []
      }
      site_files: {
        Row: {
          body: Json
          fetched_at: string
          name: string
        }
        Insert: {
          body: Json
          fetched_at?: string
          name: string
        }
        Update: {
          body?: Json
          fetched_at?: string
          name?: string
        }
        Relationships: []
      }
      class_notes: {
        Row: {
          booking_id: string
          notes: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          booking_id: string
          notes: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          booking_id?: string
          notes?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_notes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      homework: {
        Row: {
          booking_id: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          id: string
          text: string
          user_id: string
        }
        Insert: {
          booking_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          text: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      combos: {
        Row: {
          deck_ids: string[]
          id: string
          is_public: boolean
          labels: Json
          name: string
          owner_id: string | null
        }
        Insert: {
          deck_ids?: string[]
          id?: string
          is_public?: boolean
          labels?: Json
          name: string
          owner_id?: string | null
        }
        Update: {
          deck_ids?: string[]
          id?: string
          is_public?: boolean
          labels?: Json
          name?: string
          owner_id?: string | null
        }
        Relationships: []
      }
      decks: {
        Row: {
          cards: Json
          id: string
          is_public: boolean
          language: string
          name: string
          owner_id: string | null
        }
        Insert: {
          cards?: Json
          id?: string
          is_public?: boolean
          language: string
          name: string
          owner_id?: string | null
        }
        Update: {
          cards?: Json
          id?: string
          is_public?: boolean
          language?: string
          name?: string
          owner_id?: string | null
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          deck_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deck_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          deck_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "decks"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_settings: {
        Row: { id: boolean; enabled: boolean; monthly_cap: number; tools_cap: number; daily_turns: number; updated_at: string }
        Insert: { id?: boolean; enabled?: boolean; monthly_cap?: number; tools_cap?: number; daily_turns?: number; updated_at?: string }
        Update: { id?: boolean; enabled?: boolean; monthly_cap?: number; tools_cap?: number; daily_turns?: number; updated_at?: string }
        Relationships: []
      }
      ai_turns: {
        Row: {
          id: number
          user_id: string
          feature: string
          conversation_id: string
          scene: string | null
          student: string
          reply: string
          off_topic: boolean
          model: string
          input_tokens: number
          cached_tokens: number
          output_tokens: number
          cost: number
          stop_reason: string | null
          created_at: string
        }
        Insert: {
          id?: number
          user_id: string
          feature: string
          conversation_id: string
          scene?: string | null
          student: string
          reply: string
          off_topic?: boolean
          model: string
          input_tokens?: number
          cached_tokens?: number
          output_tokens?: number
          cost?: number
          stop_reason?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          user_id?: string
          feature?: string
          conversation_id?: string
          scene?: string | null
          student?: string
          reply?: string
          off_topic?: boolean
          model?: string
          input_tokens?: number
          cached_tokens?: number
          output_tokens?: number
          cost?: number
          stop_reason?: string | null
          created_at?: string
        }
        Relationships: []
      }
      lesson_content: {
        Row: { account: boolean; audio: string[]; id: string; blocks: Json; drill: Json | null; text: string | null; updated_at: string }
        Insert: { account?: boolean; audio?: string[]; id: string; blocks: Json; drill?: Json | null; text?: string | null; updated_at?: string }
        Update: { account?: boolean; audio?: string[]; id?: string; blocks?: Json; drill?: Json | null; text?: string | null; updated_at?: string }
        Relationships: []
      }
      integration_status: {
        Row: { checked_at: string; message: string | null; ok: boolean; service: string }
        Insert: { checked_at?: string; message?: string | null; ok: boolean; service: string }
        Update: { checked_at?: string; message?: string | null; ok?: boolean; service?: string }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_blocked: boolean
          class_package: number | null
          notes_access: boolean
          created_at: string
          earlier_classes: number
          email: string | null
          full_name: string | null
          id: string
          learning_language: string | null
          start_page: string | null
          app_uses: string[] | null
          site_language: string | null
          lesson_access: string
          phone: string | null
          role: string
          theme: string | null
          timezone: string
          translation_language: string | null
          welcomed_at: string | null
          summary_month: string | null
          article_delivery: string
          summary_delivery: string
          articles_emailed_on: string | null
          class_update_delivery: string
          class_update_week: string | null
        }
        Insert: {
          ai_blocked?: boolean
          class_package?: number | null
          notes_access?: boolean
          created_at?: string
          earlier_classes?: number
          email?: string | null
          full_name?: string | null
          id: string
          learning_language?: string | null
          start_page?: string | null
          app_uses?: string[] | null
          site_language?: string | null
          lesson_access?: string
          phone?: string | null
          role?: string
          theme?: string | null
          timezone?: string
          translation_language?: string | null
          welcomed_at?: string | null
          summary_month?: string | null
          article_delivery?: string
          summary_delivery?: string
          articles_emailed_on?: string | null
          class_update_delivery?: string
          class_update_week?: string | null
        }
        Update: {
          ai_blocked?: boolean
          class_package?: number | null
          notes_access?: boolean
          created_at?: string
          earlier_classes?: number
          email?: string | null
          full_name?: string | null
          id?: string
          learning_language?: string | null
          start_page?: string | null
          app_uses?: string[] | null
          site_language?: string | null
          lesson_access?: string
          phone?: string | null
          role?: string
          theme?: string | null
          timezone?: string
          translation_language?: string | null
          welcomed_at?: string | null
          summary_month?: string | null
          article_delivery?: string
          summary_delivery?: string
          articles_emailed_on?: string | null
          class_update_delivery?: string
          class_update_week?: string | null
        }
        Relationships: []
      }
      session_slots: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          notes: string | null
          start_time: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          notes?: string | null
          start_time: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          notes?: string | null
          start_time?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_alert_pushes: {
        Args: { p_secret: string }
        Returns: Json
      }
      count_social_calls: {
        Args: { p_calls: number; p_networks?: Json }
        Returns: undefined
      }
      social_resources: {
        Args: never
        Returns: Json
      }
      star_social_post: {
        Args: { p_id: string; p_starred: boolean; p_moves?: Json }
        Returns: Database["public"]["Tables"]["social_posts"]["Row"][]
      }
      claim_social_video: {
        Args: { p_secret: string }
        Returns: Json
      }
      save_social_video: {
        Args: { p_secret: string; p_day: string; p_fields: Json; p_planned?: Json }
        Returns: undefined
      }
      fill_social_posts: {
        Args: { p_secret: string; p_fills: Json; p_open: number }
        Returns: number
      }
      claim_social_posts: {
        Args: { p_secret: string }
        Returns: Database["public"]["Tables"]["social_posts"]["Row"][]
      }
      claim_practice_pushes: {
        Args: { p_secret: string }
        Returns: Json
      }
      claim_flag_digest: {
        Args: { p_secret: string }
        Returns: Json
      }
      weekly_summary: {
        Args: { p_secret: string }
        Returns: Json
      }
      pill_stats: {
        Args: { p_secret: string }
        Returns: Json
      }
      claim_welcome_emails: {
        Args: { p_secret: string }
        Returns: Json
      }
      unclaim_welcome_emails: {
        Args: { p_ids: string[]; p_secret: string }
        Returns: undefined
      }
      claim_monthly_summaries: {
        Args: { p_secret: string }
        Returns: Json
      }
      unclaim_monthly_summaries: {
        Args: { p_ids: string[]; p_secret: string }
        Returns: undefined
      }
      claim_article_emails: {
        Args: { p_day: string; p_secret: string }
        Returns: Json
      }
      unclaim_article_emails: {
        Args: { p_ids: string[]; p_secret: string }
        Returns: undefined
      }
      approve_booking: {
        Args: { p_booking_id: string }
        Returns: string
      }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      drop_practice_push: {
        Args: { p_endpoint: string; p_secret: string }
        Returns: undefined
      }
      drop_push_subscription: {
        Args: { p_endpoint: string; p_secret: string }
        Returns: undefined
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string; p_user_agent?: string }
        Returns: undefined
      }
      set_vapid_keys: {
        Args: { p_private: string; p_public: string; p_secret: string }
        Returns: undefined
      }
      vapid_public_key: {
        Args: never
        Returns: string | null
      }
      test_push_target: {
        Args: { p_endpoint: string; p_secret: string }
        Returns: Json
      }
      unclaim_alert_emails: {
        Args: { p_ids: number[]; p_secret: string }
        Returns: undefined
      }
      unclaim_flag_digest: {
        Args: { p_ids: number[]; p_secret: string }
        Returns: undefined
      }
      admin_class_progress: {
        Args: never
        Returns: {
          class_package: number
          completed: number
          eligible: boolean
          needed: number
          user_id: string
        }[]
      }
      admin_agenda: {
        Args: { p_secret: string }
        Returns: {
          booking_id: string
          status: string
          start_time: string
          end_time: string
          student_name: string | null
          student_email: string | null
          student_timezone: string | null
          meet_link: string | null
          lesson_language: string | null
          whatsapp: string | null
          reschedule_from: string | null
        }[]
      }
      admin_timezone: { Args: never; Returns: string }
      cancel_my_booking: { Args: { p_booking_id: string }; Returns: undefined }
      flag_my_class: { Args: { p_booking_id: string; p_reason: string }; Returns: undefined }
      unflag_my_class: { Args: { p_booking_id: string }; Returns: undefined }
      mark_homework: { Args: { p_id: string; p_done: boolean }; Returns: undefined }
      mark_class_done: { Args: { p_booking: string; p_done?: boolean }; Returns: string | null }
      claim_student_reminders: {
        Args: { p_secret: string }
        Returns: {
          booking_id: string
          start_time: string
          end_time: string
          student_name: string | null
          student_email: string | null
          student_timezone: string | null
          meet_link: string | null
        }[]
      }
      my_class_progress: {
        Args: never
        Returns: {
          class_package: number
          completed: number
          eligible: boolean
          needed: number
          user_id: string
        }[]
      }
      my_announcements: {
        Args: { p_learning?: string }
        Returns: { id: number; message: string; created_at: string }[]
      }
      ai_limits: { Args: { p_user: string; p_conversation: string }; Returns: Json }
      ai_pool_cost: { Args: Record<string, never>; Returns: number }
      record_integration_status: {
        Args: { p_message: string; p_ok: boolean; p_secret: string; p_service: string }
        Returns: undefined
      }
      request_reschedule: {
        Args: { p_booking_id: string; p_end: string; p_start: string; p_timezone?: string }
        Returns: string
      }
      move_booking: {
        Args: { p_booking_id: string; p_end: string; p_start: string; p_timezone?: string }
        Returns: { outcome: string; booking_id: string }[]
      }
      set_learning_language: { Args: { lang: string }; Returns: undefined }
      set_start_page: { Args: { page: string }; Returns: undefined }
      set_app_uses: { Args: { p_uses: string[] }; Returns: undefined }
      set_site_language: { Args: { lang: string }; Returns: undefined }
      set_email_choices: { Args: { p_articles: string; p_summary: string; p_class_update: string }; Returns: undefined }
      claim_class_updates: { Args: { p_secret: string; p_week: string }; Returns: Json }
      unclaim_class_updates: { Args: { p_secret: string; p_ids: string[] }; Returns: undefined }
      claim_notes_warnings: { Args: { p_secret: string }; Returns: Json }
      unclaim_notes_warnings: { Args: { p_secret: string; p_ids: string[] }; Returns: undefined }
      delete_stale_notes: { Args: { p_secret: string }; Returns: number }
      set_my_timezone: { Args: { p_timezone: string }; Returns: undefined }
      set_theme: { Args: { theme: string }; Returns: undefined }
      is_admin: { Args: never; Returns: boolean }
      request_individual_booking: {
        Args: { p_end: string; p_language?: string; p_start: string; p_timezone?: string; p_whatsapp?: string }
        Returns: string
      }
      set_booking_meeting: {
        Args: { p_booking_id: string; p_event_id: string; p_meet_link: string; p_secret: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database["public"]

export type Tables<T extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][T]["Update"]
