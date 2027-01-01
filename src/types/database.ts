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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      buying_ideas: {
        Row: {
          created_at: string
          explanation: string
          id: string
          known: Json | null
          mode: string
          note: string
          position: number
          price_levels: string[]
          request_id: string
          user_id: string
          verdict: string | null
          wine: string
          wine_types: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation: string
          id?: string
          known?: Json | null
          mode: string
          note?: string
          position: number
          price_levels?: string[]
          request_id: string
          user_id: string
          verdict?: string | null
          wine: string
          wine_types?: string[]
        }
        Update: {
          created_at?: string
          explanation?: string
          id?: string
          known?: Json | null
          mode?: string
          note?: string
          position?: number
          price_levels?: string[]
          request_id?: string
          user_id?: string
          verdict?: string | null
          wine?: string
          wine_types?: string[]
        }
        Relationships: []
      }
      cellars: {
        Row: {
          created_at: string | null
          id: string
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_turns: {
        Row: {
          answer: string
          conversation_id: string
          created_at: string
          id: string
          images: string[]
          question: string
          sources: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          conversation_id: string
          created_at?: string
          id?: string
          images?: string[]
          question: string
          sources?: NonNullable<Json>
          user_id: string
        }
        Update: {
          answer?: string
          conversation_id?: string
          created_at?: string
          id?: string
          images?: string[]
          question?: string
          sources?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_turns_conversation_id_user_id_fkey"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      pairings: {
        Row: {
          bottles: number
          created_at: string
          id: string
          language: string
          menu: string
          price_levels: string[]
          purchase_suggestions: NonNullable<Json>
          ratings: NonNullable<Json>
          recommendations: NonNullable<Json>
          user_id: string
          wine_ids: string[]
          wine_types: string[]
        }
        ComputedFields: never
        Insert: {
          bottles?: number
          created_at?: string
          id?: string
          language: string
          menu: string
          price_levels?: string[]
          purchase_suggestions?: NonNullable<Json>
          ratings?: NonNullable<Json>
          recommendations?: NonNullable<Json>
          user_id: string
          wine_ids?: string[]
          wine_types?: string[]
        }
        Update: {
          bottles?: number
          created_at?: string
          id?: string
          language?: string
          menu?: string
          price_levels?: string[]
          purchase_suggestions?: NonNullable<Json>
          ratings?: NonNullable<Json>
          recommendations?: NonNullable<Json>
          user_id?: string
          wine_ids?: string[]
          wine_types?: string[]
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          created_at: string | null
          id: string
          import_batch_id: string | null
          movement_date: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          notes: string | null
          quantity: number
          user_id: string
          wine_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          import_batch_id?: string | null
          movement_date?: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          notes?: string | null
          quantity: number
          user_id: string
          wine_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          import_batch_id?: string | null
          movement_date?: string
          movement_type?: Database["public"]["Enums"]["movement_type"]
          notes?: string | null
          quantity?: number
          user_id?: string
          wine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_wine_id_fkey"
            columns: ["wine_id"]
            isOneToOne: false
            referencedRelation: "wines"
            referencedColumns: ["id"]
          },
        ]
      }
      tasting_notes: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          rating: number
          tasted_at: string | null
          user_id: string
          wine_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          rating: number
          tasted_at?: string | null
          user_id: string
          wine_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          rating?: number
          tasted_at?: string | null
          user_id?: string
          wine_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasting_notes_wine_id_fkey"
            columns: ["wine_id"]
            isOneToOne: false
            referencedRelation: "wines"
            referencedColumns: ["id"]
          },
        ]
      }
      user_settings: {
        Row: {
          id: string
          key: string
          updated_at: string | null
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string | null
          user_id: string
          value: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string | null
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      vintage_guide: {
        Row: {
          checked_at: string
          note: string
          preliminary: boolean
          rating: string | null
          rating_red: string | null
          rating_white: string | null
          region: string
          sources: NonNullable<Json>
          vintage: number
        }
        ComputedFields: never
        Insert: {
          checked_at: string
          note?: string
          preliminary?: boolean
          rating?: string | null
          rating_red?: string | null
          rating_white?: string | null
          region: string
          sources?: NonNullable<Json>
          vintage: number
        }
        Update: {
          checked_at?: string
          note?: string
          preliminary?: boolean
          rating?: string | null
          rating_red?: string | null
          rating_white?: string | null
          region?: string
          sources?: NonNullable<Json>
          vintage?: number
        }
        Relationships: []
      }
      vintage_ratings: {
        Row: {
          checked_at: string
          note: string
          rating: string | null
          region: string
          source_title: string | null
          source_url: string | null
          user_id: string
          vintage: number
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          note?: string
          rating?: string | null
          region: string
          source_title?: string | null
          source_url?: string | null
          user_id: string
          vintage: number
        }
        Update: {
          checked_at?: string
          note?: string
          rating?: string | null
          region?: string
          source_title?: string | null
          source_url?: string | null
          user_id?: string
          vintage?: number
        }
        Relationships: []
      }
      wine_locations: {
        Row: {
          cellar_id: string
          column: number
          created_at: string | null
          id: string
          row: number
          shelf: number
          updated_at: string | null
          user_id: string
          wine_id: string | null
        }
        ComputedFields: never
        Insert: {
          cellar_id: string
          column: number
          created_at?: string | null
          id?: string
          row: number
          shelf: number
          updated_at?: string | null
          user_id: string
          wine_id?: string | null
        }
        Update: {
          cellar_id?: string
          column?: number
          created_at?: string | null
          id?: string
          row?: number
          shelf?: number
          updated_at?: string | null
          user_id?: string
          wine_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wine_locations_cellar_id_fkey"
            columns: ["cellar_id"]
            isOneToOne: false
            referencedRelation: "cellars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wine_locations_wine_id_fkey"
            columns: ["wine_id"]
            isOneToOne: false
            referencedRelation: "wines"
            referencedColumns: ["id"]
          },
        ]
      }
      wineries: {
        Row: {
          country_code: string | null
          created_at: string | null
          id: string
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string | null
          id?: string
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          country_code?: string | null
          created_at?: string | null
          id?: string
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wines: {
        Row: {
          bottle_size: string | null
          created_at: string | null
          drink_from_years: number | null
          drink_window_end: number | null
          drink_window_start: number | null
          drink_window_years: number | null
          food_pairings: string | null
          grapes: string[]
          id: string
          import_batch_id: string | null
          name: string
          photo_url: string | null
          price: number | null
          price_source: Json | null
          quantity: number | null
          region: string | null
          updated_at: string | null
          user_id: string
          vintage: number | null
          wine_type: string | null
          winery_id: string | null
        }
        ComputedFields: never
        Insert: {
          bottle_size?: string | null
          created_at?: string | null
          drink_from_years?: number | null
          drink_window_end?: number | null
          drink_window_start?: number | null
          drink_window_years?: number | null
          food_pairings?: string | null
          grapes?: string[]
          id?: string
          import_batch_id?: string | null
          name: string
          photo_url?: string | null
          price?: number | null
          price_source?: Json | null
          quantity?: number | null
          region?: string | null
          updated_at?: string | null
          user_id: string
          vintage?: number | null
          wine_type?: string | null
          winery_id?: string | null
        }
        Update: {
          bottle_size?: string | null
          created_at?: string | null
          drink_from_years?: number | null
          drink_window_end?: number | null
          drink_window_start?: number | null
          drink_window_years?: number | null
          food_pairings?: string | null
          grapes?: string[]
          id?: string
          import_batch_id?: string | null
          name?: string
          photo_url?: string | null
          price?: number | null
          price_source?: Json | null
          quantity?: number | null
          region?: string | null
          updated_at?: string | null
          user_id?: string
          vintage?: number | null
          wine_type?: string | null
          winery_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wines_winery_id_fkey"
            columns: ["winery_id"]
            isOneToOne: false
            referencedRelation: "wineries"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      movement_type: "in" | "out"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      movement_type: ["in", "out"],
    },
  },
} as const
