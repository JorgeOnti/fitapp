export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          achieved_at: string
          code: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string
          code: string
          user_id: string
        }
        Update: {
          achieved_at?: string
          code?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "achievements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_measurements: {
        Row: {
          arm_cm: number | null
          created_at: string
          date: string
          hip_cm: number | null
          id: string
          thigh_cm: number | null
          user_id: string
          waist_cm: number | null
        }
        ComputedFields: never
        Insert: {
          arm_cm?: number | null
          created_at?: string
          date: string
          hip_cm?: number | null
          id?: string
          thigh_cm?: number | null
          user_id: string
          waist_cm?: number | null
        }
        Update: {
          arm_cm?: number | null
          created_at?: string
          date?: string
          hip_cm?: number | null
          id?: string
          thigh_cm?: number | null
          user_id?: string
          waist_cm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_weights: {
        Row: {
          created_at: string
          date: string
          id: string
          input_unit: Database["public"]["Enums"]["weight_unit"]
          input_value: number
          user_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          input_unit: Database["public"]["Enums"]["weight_unit"]
          input_value: number
          user_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          input_unit?: Database["public"]["Enums"]["weight_unit"]
          input_value?: number
          user_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "body_weights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cardio_logs: {
        Row: {
          cardio_type: Database["public"]["Enums"]["cardio_type"]
          created_at: string
          date: string
          distance_km: number | null
          id: string
          intensity: Database["public"]["Enums"]["cardio_intensity"]
          kcal: number | null
          met: number
          minutes: number
          note: string | null
          photo_path: string | null
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cardio_type: Database["public"]["Enums"]["cardio_type"]
          created_at?: string
          date: string
          distance_km?: number | null
          id?: string
          intensity: Database["public"]["Enums"]["cardio_intensity"]
          kcal?: number | null
          met: number
          minutes: number
          note?: string | null
          photo_path?: string | null
          session_id?: string | null
          user_id: string
        }
        Update: {
          cardio_type?: Database["public"]["Enums"]["cardio_type"]
          created_at?: string
          date?: string
          distance_km?: number | null
          id?: string
          intensity?: Database["public"]["Enums"]["cardio_intensity"]
          kcal?: number | null
          met?: number
          minutes?: number
          note?: string | null
          photo_path?: string | null
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cardio_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cardio_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_food: {
        Row: {
          date: string
          preset: Database["public"]["Enums"]["food_preset"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          preset: Database["public"]["Enums"]["food_preset"]
          updated_at?: string
          user_id: string
        }
        Update: {
          date?: string
          preset?: Database["public"]["Enums"]["food_preset"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkin_food_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_wellbeing: {
        Row: {
          body: Database["public"]["Enums"]["body_state"] | null
          date: string
          energy: Database["public"]["Enums"]["energy_level"] | null
          sleep: Database["public"]["Enums"]["sleep_range"] | null
          updated_at: string
          user_id: string
          water_ml: number
        }
        ComputedFields: never
        Insert: {
          body?: Database["public"]["Enums"]["body_state"] | null
          date: string
          energy?: Database["public"]["Enums"]["energy_level"] | null
          sleep?: Database["public"]["Enums"]["sleep_range"] | null
          updated_at?: string
          user_id: string
          water_ml?: number
        }
        Update: {
          body?: Database["public"]["Enums"]["body_state"] | null
          date?: string
          energy?: Database["public"]["Enums"]["energy_level"] | null
          sleep?: Database["public"]["Enums"]["sleep_range"] | null
          updated_at?: string
          user_id?: string
          water_ml?: number
        }
        Relationships: [
          {
            foreignKeyName: "checkin_wellbeing_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      couples: {
        Row: {
          created_at: string
          id: string
          name: string
          timezone: string
          wildcards_per_month: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          timezone?: string
          wildcards_per_month?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          timezone?: string
          wildcards_per_month?: number
        }
        Relationships: []
      }
      daily_visits: {
        Row: {
          created_at: string
          date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_visits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_dislikes: {
        Row: {
          created_at: string
          exercise_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_dislikes_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_dislikes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          increment_kg: number | null
          increment_lb: number | null
          library_number: number | null
          load_type: Database["public"]["Enums"]["load_type"]
          min_equipment: Database["public"]["Enums"]["equipment_level"]
          name: string
          owner_id: string | null
          pattern: Database["public"]["Enums"]["movement_pattern"]
          primary_muscle: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles: Database["public"]["Enums"]["muscle_group"][]
          stress: NonNullable<Json>
          technique_tips: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          increment_kg?: number | null
          increment_lb?: number | null
          library_number?: number | null
          load_type: Database["public"]["Enums"]["load_type"]
          min_equipment: Database["public"]["Enums"]["equipment_level"]
          name: string
          owner_id?: string | null
          pattern: Database["public"]["Enums"]["movement_pattern"]
          primary_muscle: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles?: Database["public"]["Enums"]["muscle_group"][]
          stress?: NonNullable<Json>
          technique_tips?: string[]
        }
        Update: {
          created_at?: string
          id?: string
          increment_kg?: number | null
          increment_lb?: number | null
          library_number?: number | null
          load_type?: Database["public"]["Enums"]["load_type"]
          min_equipment?: Database["public"]["Enums"]["equipment_level"]
          name?: string
          owner_id?: string | null
          pattern?: Database["public"]["Enums"]["movement_pattern"]
          primary_muscle?: Database["public"]["Enums"]["muscle_group"]
          secondary_muscles?: Database["public"]["Enums"]["muscle_group"][]
          stress?: NonNullable<Json>
          technique_tips?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "exercises_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          exercise_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_events: {
        Row: {
          actor_id: string
          couple_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          ref_id: string | null
          type: Database["public"]["Enums"]["feed_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          couple_id: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          ref_id?: string | null
          type: Database["public"]["Enums"]["feed_type"]
        }
        Update: {
          actor_id?: string
          couple_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          ref_id?: string | null
          type?: Database["public"]["Enums"]["feed_type"]
        }
        Relationships: [
          {
            foreignKeyName: "feed_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      health_notes: {
        Row: {
          date: string
          note: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          note: string
          updated_at?: string
          user_id: string
        }
        Update: {
          date?: string
          note?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_notes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_views: {
        Row: {
          message_id: string
          recipient_id: string
          shown_on: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          recipient_id: string
          shown_on: string
        }
        Update: {
          message_id?: string
          recipient_id?: string
          shown_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_views_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "motivation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_views_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      motivation_messages: {
        Row: {
          author_id: string
          body: string
          context: Database["public"]["Enums"]["message_context"]
          couple_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          context?: Database["public"]["Enums"]["message_context"]
          couple_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string
          body?: string
          context?: Database["public"]["Enums"]["message_context"]
          couple_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "motivation_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "motivation_messages_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      nudges: {
        Row: {
          body: string
          couple_id: string
          created_at: string
          from_id: string
          id: string
          to_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          couple_id: string
          created_at?: string
          from_id: string
          id?: string
          to_id: string
        }
        Update: {
          body?: string
          couple_id?: string
          created_at?: string
          from_id?: string
          id?: string
          to_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nudges_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_settings: {
        Row: {
          kcal_goal: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kcal_goal?: number | null
          user_id: string
        }
        Update: {
          kcal_goal?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_records: {
        Row: {
          achieved_at: string
          exercise_id: string
          id: string
          kind: Database["public"]["Enums"]["pr_kind"]
          session_id: string
          set_id: string | null
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          achieved_at: string
          exercise_id: string
          id?: string
          kind: Database["public"]["Enums"]["pr_kind"]
          session_id: string
          set_id?: string | null
          user_id: string
          value: number
        }
        Update: {
          achieved_at?: string
          exercise_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["pr_kind"]
          session_id?: string
          set_id?: string | null
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "personal_records_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_records_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_cardio_blocks: {
        Row: {
          auto_added: boolean
          cardio_type: Database["public"]["Enums"]["cardio_type"]
          distance_km: number | null
          id: string
          intensity: Database["public"]["Enums"]["cardio_intensity"]
          minutes: number
          plan_day_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_added?: boolean
          cardio_type: Database["public"]["Enums"]["cardio_type"]
          distance_km?: number | null
          id?: string
          intensity: Database["public"]["Enums"]["cardio_intensity"]
          minutes: number
          plan_day_id: string
          user_id: string
        }
        Update: {
          auto_added?: boolean
          cardio_type?: Database["public"]["Enums"]["cardio_type"]
          distance_km?: number | null
          id?: string
          intensity?: Database["public"]["Enums"]["cardio_intensity"]
          minutes?: number
          plan_day_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_cardio_blocks_plan_day_id_fkey"
            columns: ["plan_day_id"]
            isOneToOne: false
            referencedRelation: "plan_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_cardio_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_days: {
        Row: {
          date: string
          estimated_minutes: number | null
          id: string
          kind: Database["public"]["Enums"]["day_kind"]
          manually_edited: boolean
          plan_id: string
          sport_id: string | null
          template: string | null
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          estimated_minutes?: number | null
          id?: string
          kind: Database["public"]["Enums"]["day_kind"]
          manually_edited?: boolean
          plan_id: string
          sport_id?: string | null
          template?: string | null
          title?: string | null
          user_id: string
        }
        Update: {
          date?: string
          estimated_minutes?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["day_kind"]
          manually_edited?: boolean
          plan_id?: string
          sport_id?: string | null
          template?: string | null
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_days_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_days_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_exercises: {
        Row: {
          exercise_id: string
          id: string
          note: string | null
          plan_day_id: string
          position: number
          progression_hint: string | null
          reps_max: number
          reps_min: number
          rest_seconds: number
          sets: number
          slot_pattern: Database["public"]["Enums"]["movement_pattern"] | null
          slot_type: Database["public"]["Enums"]["slot_type"]
          suggested_weight_kg: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          id?: string
          note?: string | null
          plan_day_id: string
          position: number
          progression_hint?: string | null
          reps_max: number
          reps_min: number
          rest_seconds: number
          sets: number
          slot_pattern?: Database["public"]["Enums"]["movement_pattern"] | null
          slot_type: Database["public"]["Enums"]["slot_type"]
          suggested_weight_kg?: number | null
          user_id: string
        }
        Update: {
          exercise_id?: string
          id?: string
          note?: string | null
          plan_day_id?: string
          position?: number
          progression_hint?: string | null
          reps_max?: number
          reps_min?: number
          rest_seconds?: number
          sets?: number
          slot_pattern?: Database["public"]["Enums"]["movement_pattern"] | null
          slot_type?: Database["public"]["Enums"]["slot_type"]
          suggested_weight_kg?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_exercises_plan_day_id_fkey"
            columns: ["plan_day_id"]
            isOneToOne: false
            referencedRelation: "plan_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_settings: {
        Row: {
          share_body: boolean
          share_food: boolean
          share_health_notes: boolean
          share_wellbeing: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          share_body?: boolean
          share_food?: boolean
          share_health_notes?: boolean
          share_wellbeing?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          share_body?: boolean
          share_food?: boolean
          share_health_notes?: boolean
          share_wellbeing?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accent_color: Database["public"]["Enums"]["accent_color"]
          auto_cardio: boolean
          avatar_emoji: string
          avatar_path: string | null
          couple_id: string
          created_at: string
          display_name: string
          id: string
          notify_goals: boolean
          notify_nudges: boolean
          notify_partner_done: boolean
          notify_reactions: boolean
          notify_survey: boolean
          onboarded_at: string | null
          quiet_end: string
          quiet_start: string
          reactions: NonNullable<Json>
          theme: Database["public"]["Enums"]["theme_mode"]
          water_goal_ml: number
          weight_unit: Database["public"]["Enums"]["weight_unit"]
        }
        ComputedFields: never
        Insert: {
          accent_color: Database["public"]["Enums"]["accent_color"]
          auto_cardio?: boolean
          avatar_emoji?: string
          avatar_path?: string | null
          couple_id: string
          created_at?: string
          display_name: string
          id: string
          notify_goals?: boolean
          notify_nudges?: boolean
          notify_partner_done?: boolean
          notify_reactions?: boolean
          notify_survey?: boolean
          onboarded_at?: string | null
          quiet_end?: string
          quiet_start?: string
          reactions?: NonNullable<Json>
          theme?: Database["public"]["Enums"]["theme_mode"]
          water_goal_ml?: number
          weight_unit?: Database["public"]["Enums"]["weight_unit"]
        }
        Update: {
          accent_color?: Database["public"]["Enums"]["accent_color"]
          auto_cardio?: boolean
          avatar_emoji?: string
          avatar_path?: string | null
          couple_id?: string
          created_at?: string
          display_name?: string
          id?: string
          notify_goals?: boolean
          notify_nudges?: boolean
          notify_partner_done?: boolean
          notify_reactions?: boolean
          notify_survey?: boolean
          onboarded_at?: string | null
          quiet_end?: string
          quiet_start?: string
          reactions?: NonNullable<Json>
          theme?: Database["public"]["Enums"]["theme_mode"]
          water_goal_ml?: number
          weight_unit?: Database["public"]["Enums"]["weight_unit"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
        ]
      }
      push_log: {
        Row: {
          delivered: boolean
          id: number
          ref_id: string | null
          sent_at: string
          to_user: string
          type: Database["public"]["Enums"]["push_type"]
        }
        ComputedFields: never
        Insert: {
          delivered?: boolean
          id?: never
          ref_id?: string | null
          sent_at?: string
          to_user: string
          type: Database["public"]["Enums"]["push_type"]
        }
        Update: {
          delivered?: boolean
          id?: never
          ref_id?: string | null
          sent_at?: string
          to_user?: string
          type?: Database["public"]["Enums"]["push_type"]
        }
        Relationships: [
          {
            foreignKeyName: "push_log_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reactions: {
        Row: {
          couple_id: string
          created_at: string
          emoji: string
          event_id: string | null
          id: string
          target_id: string | null
          target_owner: string
          target_type: Database["public"]["Enums"]["reaction_target"] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          couple_id: string
          created_at?: string
          emoji: string
          event_id?: string | null
          id?: string
          target_id?: string | null
          target_owner: string
          target_type?: Database["public"]["Enums"]["reaction_target"] | null
          user_id: string
        }
        Update: {
          couple_id?: string
          created_at?: string
          emoji?: string
          event_id?: string | null
          id?: string
          target_id?: string | null
          target_owner?: string
          target_type?: Database["public"]["Enums"]["reaction_target"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_target_owner_fkey"
            columns: ["target_owner"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rest_timer_alerts: {
        Row: {
          ends_at: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ends_at?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rest_timer_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      session_exercises: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          planned_sets: number
          position: number
          reps_max: number
          reps_min: number
          rest_seconds: number
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id: string
          planned_sets?: number
          position: number
          reps_max: number
          reps_min: number
          rest_seconds: number
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          planned_sets?: number
          position?: number
          reps_max?: number
          reps_min?: number
          rest_seconds?: number
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_exercises_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sets: {
        Row: {
          completed_at: string
          id: string
          input_unit: Database["public"]["Enums"]["weight_unit"] | null
          input_value: number | null
          is_warmup: boolean
          reps: number | null
          seconds: number | null
          session_exercise_id: string
          session_id: string
          set_index: number
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id: string
          input_unit?: Database["public"]["Enums"]["weight_unit"] | null
          input_value?: number | null
          is_warmup?: boolean
          reps?: number | null
          seconds?: number | null
          session_exercise_id: string
          session_id: string
          set_index: number
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          completed_at?: string
          id?: string
          input_unit?: Database["public"]["Enums"]["weight_unit"] | null
          input_value?: number | null
          is_warmup?: boolean
          reps?: number | null
          seconds?: number | null
          session_exercise_id?: string
          session_id?: string
          set_index?: number
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sets_session_exercise_id_fkey"
            columns: ["session_exercise_id"]
            isOneToOne: false
            referencedRelation: "session_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_day_proposals: {
        Row: {
          couple_id: string
          created_at: string
          date: string
          id: string
          proposed_by: string
          responded_by: string | null
          status: Database["public"]["Enums"]["proposal_status"]
          updated_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          couple_id: string
          created_at?: string
          date: string
          id?: string
          proposed_by: string
          responded_by?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
          week_start: string
        }
        Update: {
          couple_id?: string
          created_at?: string
          date?: string
          id?: string
          proposed_by?: string
          responded_by?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_day_proposals_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_day_proposals_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_day_proposals_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sport_logs: {
        Row: {
          created_at: string
          date: string
          effort: number
          id: string
          kcal: number | null
          met: number
          minutes: number
          note: string | null
          photo_path: string | null
          sport_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          effort: number
          id?: string
          kcal?: number | null
          met: number
          minutes: number
          note?: string | null
          photo_path?: string | null
          sport_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          effort?: number
          id?: string
          kcal?: number | null
          met?: number
          minutes?: number
          note?: string | null
          photo_path?: string | null
          sport_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_logs_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sport_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          category: Database["public"]["Enums"]["sport_category"]
          created_at: string
          emoji: string
          id: string
          impact: Database["public"]["Enums"]["sport_impact"]
          met_max: number
          met_min: number
          name: string
          owner_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["sport_category"]
          created_at?: string
          emoji?: string
          id: string
          impact: Database["public"]["Enums"]["sport_impact"]
          met_max: number
          met_min: number
          name: string
          owner_id?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["sport_category"]
          created_at?: string
          emoji?: string
          id?: string
          impact?: Database["public"]["Enums"]["sport_impact"]
          met_max?: number
          met_min?: number
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sports_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_pains: {
        Row: {
          user_id: string
          week_start: string
          zones: Database["public"]["Enums"]["pain_zone"][]
        }
        ComputedFields: never
        Insert: {
          user_id: string
          week_start: string
          zones?: Database["public"]["Enums"]["pain_zone"][]
        }
        Update: {
          user_id?: string
          week_start?: string
          zones?: Database["public"]["Enums"]["pain_zone"][]
        }
        Relationships: [
          {
            foreignKeyName: "survey_pains_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_goals: {
        Row: {
          achieved_at: string | null
          couple_id: string
          created_at: string
          created_by: string
          id: string
          metric: Database["public"]["Enums"]["goal_metric"]
          period_end: string
          period_start: string
          redeemed_at: string | null
          reward: string
          status: Database["public"]["Enums"]["goal_status"]
          target: number
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          couple_id: string
          created_at?: string
          created_by: string
          id?: string
          metric: Database["public"]["Enums"]["goal_metric"]
          period_end: string
          period_start: string
          redeemed_at?: string | null
          reward: string
          status?: Database["public"]["Enums"]["goal_status"]
          target: number
        }
        Update: {
          achieved_at?: string | null
          couple_id?: string
          created_at?: string
          created_by?: string
          id?: string
          metric?: Database["public"]["Enums"]["goal_metric"]
          period_end?: string
          period_start?: string
          redeemed_at?: string | null
          reward?: string
          status?: Database["public"]["Enums"]["goal_status"]
          target?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_goals_couple_id_fkey"
            columns: ["couple_id"]
            isOneToOne: false
            referencedRelation: "couples"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_plans: {
        Row: {
          created_at: string
          generator_version: string
          id: string
          survey_id: string | null
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generator_version: string
          id?: string
          survey_id?: string | null
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          generator_version?: string
          id?: string
          survey_id?: string | null
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_plans_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "weekly_surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_surveys: {
        Row: {
          auto_generated: boolean
          available_days: number[]
          created_at: string
          duration_min: number
          equipment: Database["public"]["Enums"]["equipment_level"]
          day_focuses: string[]
          focus: Database["public"]["Enums"]["training_focus"]
          id: string
          priority_muscles: string[]
          split_mode: string
          sports: NonNullable<Json>
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          auto_generated?: boolean
          available_days: number[]
          created_at?: string
          duration_min: number
          equipment: Database["public"]["Enums"]["equipment_level"]
          day_focuses?: string[]
          focus: Database["public"]["Enums"]["training_focus"]
          id?: string
          priority_muscles?: string[]
          split_mode?: string
          sports?: NonNullable<Json>
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          auto_generated?: boolean
          available_days?: number[]
          created_at?: string
          duration_min?: number
          equipment?: Database["public"]["Enums"]["equipment_level"]
          day_focuses?: string[]
          focus?: Database["public"]["Enums"]["training_focus"]
          id?: string
          priority_muscles?: string[]
          split_mode?: string
          sports?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_surveys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wildcards: {
        Row: {
          created_at: string
          date: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wildcards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          active_minutes: number | null
          created_at: string
          date: string
          effort: Database["public"]["Enums"]["session_effort"] | null
          ended_at: string | null
          id: string
          is_light: boolean
          kcal: number | null
          met: number | null
          note: string | null
          photo_path: string | null
          plan_day_id: string | null
          started_at: string
          status: Database["public"]["Enums"]["session_status"]
          template: string | null
          title: string
          user_id: string
          volume_kg: number | null
        }
        ComputedFields: never
        Insert: {
          active_minutes?: number | null
          created_at?: string
          date: string
          effort?: Database["public"]["Enums"]["session_effort"] | null
          ended_at?: string | null
          id: string
          is_light?: boolean
          kcal?: number | null
          met?: number | null
          note?: string | null
          photo_path?: string | null
          plan_day_id?: string | null
          started_at: string
          status?: Database["public"]["Enums"]["session_status"]
          template?: string | null
          title: string
          user_id: string
          volume_kg?: number | null
        }
        Update: {
          active_minutes?: number | null
          created_at?: string
          date?: string
          effort?: Database["public"]["Enums"]["session_effort"] | null
          ended_at?: string | null
          id?: string
          is_light?: boolean
          kcal?: number | null
          met?: number | null
          note?: string | null
          photo_path?: string | null
          plan_day_id?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          template?: string | null
          title?: string
          user_id?: string
          volume_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_plan_day_id_fkey"
            columns: ["plan_day_id"]
            isOneToOne: false
            referencedRelation: "plan_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_user_id_fkey"
            columns: ["user_id"]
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
      save_week_plan: { Args: { p: Json }; Returns: string }
      toggle_feed_reaction: {
        Args: { p_emoji: string; p_event_id: string }
        Returns: { active: boolean; owner_id: string }[]
      }
    }
    Enums: {
      accent_color: "coral" | "ambar" | "menta" | "cielo" | "lavanda" | "rosa"
      body_state: "fresco" | "cargado" | "muy_cansado"
      cardio_intensity: "suave" | "moderada" | "intensa"
      cardio_type:
        | "caminata"
        | "trote"
        | "bici"
        | "eliptica"
        | "escalera"
        | "remo"
        | "cuerda"
        | "hiit"
      day_kind: "fuerza" | "deporte" | "descanso"
      energy_level: "baja" | "normal" | "a_tope"
      equipment_level: "casa" | "mancuernas_ligas" | "gym"
      feed_type:
        | "session_completed"
        | "sport_logged"
        | "cardio_logged"
        | "pr"
        | "wildcard_used"
        | "goal_created"
        | "goal_achieved"
        | "achievement"
      food_preset: "ligero" | "en_meta" | "extra"
      goal_metric:
        | "sesiones"
        | "dias_activos"
        | "minutos_activos"
        | "km_cardio"
        | "sesiones_juntos"
        | "racha_compartida"
      goal_status: "active" | "achieved" | "redeemed" | "expired" | "archived"
      load_type: "ext" | "corp" | "liga" | "tiempo"
      message_context:
        | "cualquiera"
        | "dia_entreno_pendiente"
        | "pareja_ya_entreno"
        | "ambos_entrenaron"
        | "racha_en_riesgo"
        | "despues_de_pr"
        | "regreso"
        | "dia_descanso"
        | "comodin_usado"
        | "meta_cerca"
      movement_pattern:
        | "rodilla"
        | "cadera"
        | "empuje_h"
        | "empuje_v"
        | "tiron_h"
        | "tiron_v"
        | "hombro_acc"
        | "biceps"
        | "triceps"
        | "gemelos"
        | "core"
      muscle_group:
        | "pecho"
        | "espalda"
        | "hombros"
        | "biceps"
        | "triceps"
        | "cuadriceps"
        | "gluteos_femorales"
        | "gemelos"
        | "core"
      pain_zone: "rodillas" | "espalda_baja" | "hombros" | "munecas"
      pr_kind: "peso" | "e1rm" | "volumen" | "reps" | "tiempo"
      proposal_status: "proposed" | "accepted" | "dismissed"
      push_type:
        | "partner_done"
        | "reaction"
        | "nudge"
        | "goal_achieved"
        | "survey_reminder"
        | "streak_reminder"
      reaction_target: "session" | "sport" | "cardio" | "pr" | "goal"
      session_effort: "suave" | "normal" | "intensa"
      session_status: "in_progress" | "completed" | "auto_closed"
      sleep_range: "menos_6" | "h6_7" | "h7_8" | "mas_8"
      slot_type: "principal" | "secundario" | "accesorio"
      sport_category: "cardio" | "deporte"
      sport_impact: "alto" | "moderado" | "bajo"
      theme_mode: "dark" | "light"
      training_focus: "fuerza" | "hipertrofia" | "mantenerme" | "ligera"
      weight_unit: "kg" | "lb"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      accent_color: ["coral", "ambar", "menta", "cielo", "lavanda", "rosa"],
      body_state: ["fresco", "cargado", "muy_cansado"],
      cardio_intensity: ["suave", "moderada", "intensa"],
      cardio_type: [
        "caminata",
        "trote",
        "bici",
        "eliptica",
        "escalera",
        "remo",
        "cuerda",
        "hiit",
      ],
      day_kind: ["fuerza", "deporte", "descanso"],
      energy_level: ["baja", "normal", "a_tope"],
      equipment_level: ["casa", "mancuernas_ligas", "gym"],
      feed_type: [
        "session_completed",
        "sport_logged",
        "cardio_logged",
        "pr",
        "wildcard_used",
        "goal_created",
        "goal_achieved",
        "achievement",
      ],
      food_preset: ["ligero", "en_meta", "extra"],
      goal_metric: [
        "sesiones",
        "dias_activos",
        "minutos_activos",
        "km_cardio",
        "sesiones_juntos",
        "racha_compartida",
      ],
      goal_status: ["active", "achieved", "redeemed", "expired", "archived"],
      load_type: ["ext", "corp", "liga", "tiempo"],
      message_context: [
        "cualquiera",
        "dia_entreno_pendiente",
        "pareja_ya_entreno",
        "ambos_entrenaron",
        "racha_en_riesgo",
        "despues_de_pr",
        "regreso",
        "dia_descanso",
        "comodin_usado",
        "meta_cerca",
      ],
      movement_pattern: [
        "rodilla",
        "cadera",
        "empuje_h",
        "empuje_v",
        "tiron_h",
        "tiron_v",
        "hombro_acc",
        "biceps",
        "triceps",
        "gemelos",
        "core",
      ],
      muscle_group: [
        "pecho",
        "espalda",
        "hombros",
        "biceps",
        "triceps",
        "cuadriceps",
        "gluteos_femorales",
        "gemelos",
        "core",
      ],
      pain_zone: ["rodillas", "espalda_baja", "hombros", "munecas"],
      pr_kind: ["peso", "e1rm", "volumen", "reps", "tiempo"],
      proposal_status: ["proposed", "accepted", "dismissed"],
      push_type: [
        "partner_done",
        "reaction",
        "nudge",
        "goal_achieved",
        "survey_reminder",
        "streak_reminder",
      ],
      reaction_target: ["session", "sport", "cardio", "pr", "goal"],
      session_effort: ["suave", "normal", "intensa"],
      session_status: ["in_progress", "completed", "auto_closed"],
      sleep_range: ["menos_6", "h6_7", "h7_8", "mas_8"],
      slot_type: ["principal", "secundario", "accesorio"],
      sport_category: ["cardio", "deporte"],
      sport_impact: ["alto", "moderado", "bajo"],
      theme_mode: ["dark", "light"],
      training_focus: ["fuerza", "hipertrofia", "mantenerme", "ligera"],
      weight_unit: ["kg", "lb"],
    },
  },
} as const
