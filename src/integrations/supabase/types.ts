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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      channel_stats: {
        Row: {
          average_view_duration: number
          average_view_percentage: number
          channel_id: string
          comments: number
          created_at: string
          date: string
          estimated_minutes_watched: number
          id: string
          likes: number
          shares: number
          subscribers: number
          subscribers_gained: number
          subscribers_lost: number
          user_id: string
          video_count: number
          views: number
        }
        Insert: {
          average_view_duration?: number
          average_view_percentage?: number
          channel_id: string
          comments?: number
          created_at?: string
          date: string
          estimated_minutes_watched?: number
          id?: string
          likes?: number
          shares?: number
          subscribers?: number
          subscribers_gained?: number
          subscribers_lost?: number
          user_id: string
          video_count?: number
          views?: number
        }
        Update: {
          average_view_duration?: number
          average_view_percentage?: number
          channel_id?: string
          comments?: number
          created_at?: string
          date?: string
          estimated_minutes_watched?: number
          id?: string
          likes?: number
          shares?: number
          subscribers?: number
          subscribers_gained?: number
          subscribers_lost?: number
          user_id?: string
          video_count?: number
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "channel_stats_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          accent_color: string
          audience: string
          channel_url: string | null
          clip_style: string
          created_at: string
          handle: string
          id: string
          niche: string
          region: string
          user_id: string
          weekly_target: number
          youtube_channel_id: string | null
        }
        Insert: {
          accent_color?: string
          audience?: string
          channel_url?: string | null
          clip_style?: string
          created_at?: string
          handle: string
          id?: string
          niche?: string
          region?: string
          user_id: string
          weekly_target?: number
          youtube_channel_id?: string | null
        }
        Update: {
          accent_color?: string
          audience?: string
          channel_url?: string | null
          clip_style?: string
          created_at?: string
          handle?: string
          id?: string
          niche?: string
          region?: string
          user_id?: string
          weekly_target?: number
          youtube_channel_id?: string | null
        }
        Relationships: []
      }
      clips: {
        Row: {
          average_view_percentage: number
          channel_id: string
          created_at: string
          id: string
          posted_at: string
          published_at: string | null
          subscribers_gained: number
          title: string
          topic_id: string | null
          user_id: string
          views: number
          youtube_video_id: string | null
        }
        Insert: {
          average_view_percentage?: number
          channel_id: string
          created_at?: string
          id?: string
          posted_at?: string
          published_at?: string | null
          subscribers_gained?: number
          title: string
          topic_id?: string | null
          user_id: string
          views?: number
          youtube_video_id?: string | null
        }
        Update: {
          average_view_percentage?: number
          channel_id?: string
          created_at?: string
          id?: string
          posted_at?: string
          published_at?: string | null
          subscribers_gained?: number
          title?: string
          topic_id?: string | null
          user_id?: string
          views?: number
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clips_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clips_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      insights: {
        Row: {
          channel_id: string
          confidence: Database["public"]["Enums"]["insight_confidence"]
          created_at: string
          finding: string
          id: string
          sample_size: number
          user_id: string
        }
        Insert: {
          channel_id: string
          confidence?: Database["public"]["Enums"]["insight_confidence"]
          created_at?: string
          finding: string
          id?: string
          sample_size?: number
          user_id: string
        }
        Update: {
          channel_id?: string
          confidence?: Database["public"]["Enums"]["insight_confidence"]
          created_at?: string
          finding?: string
          id?: string
          sample_size?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "insights_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          channel_id: string
          created_at: string
          end_time: string | null
          hook: string
          id: string
          position: number
          score: number
          score_error: number | null
          search_term: string
          source: Database["public"]["Enums"]["topic_source"]
          source_url: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["topic_status"]
          target_date: string | null
          title: string
          user_id: string
          why: string
        }
        Insert: {
          channel_id: string
          created_at?: string
          end_time?: string | null
          hook?: string
          id?: string
          position?: number
          score?: number
          score_error?: number | null
          search_term?: string
          source?: Database["public"]["Enums"]["topic_source"]
          source_url?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["topic_status"]
          target_date?: string | null
          title: string
          user_id: string
          why?: string
        }
        Update: {
          channel_id?: string
          created_at?: string
          end_time?: string | null
          hook?: string
          id?: string
          position?: number
          score?: number
          score_error?: number | null
          search_term?: string
          source?: Database["public"]["Enums"]["topic_source"]
          source_url?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["topic_status"]
          target_date?: string | null
          title?: string
          user_id?: string
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      trending_videos: {
        Row: {
          channel_id: string
          channel_title: string
          duration_seconds: number
          fetched_at: string
          id: string
          likes: number
          published_at: string
          title: string
          user_id: string
          views: number
          youtube_video_id: string
        }
        Insert: {
          channel_id: string
          channel_title?: string
          duration_seconds?: number
          fetched_at?: string
          id?: string
          likes?: number
          published_at?: string
          title?: string
          user_id: string
          views?: number
          youtube_video_id: string
        }
        Update: {
          channel_id?: string
          channel_title?: string
          duration_seconds?: number
          fetched_at?: string
          id?: string
          likes?: number
          published_at?: string
          title?: string
          user_id?: string
          views?: number
          youtube_video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trending_videos_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      youtube_connections: {
        Row: {
          access_token: string | null
          channel_id: string
          connected_at: string
          google_channel_id: string
          google_channel_title: string
          has_refresh_token: boolean | null
          id: string
          last_synced_at: string | null
          refresh_token: string | null
          scopes: string
          sync_error: string | null
          token_expires_at: string | null
          user_id: string
        }
        Insert: {
          access_token?: string | null
          channel_id: string
          connected_at?: string
          google_channel_id: string
          google_channel_title: string
          has_refresh_token?: boolean | null
          id?: string
          last_synced_at?: string | null
          refresh_token?: string | null
          scopes?: string
          sync_error?: string | null
          token_expires_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          channel_id?: string
          connected_at?: string
          google_channel_id?: string
          google_channel_title?: string
          has_refresh_token?: boolean | null
          id?: string
          last_synced_at?: string | null
          refresh_token?: string | null
          scopes?: string
          sync_error?: string | null
          token_expires_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "youtube_connections_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: true
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      youtube_oauth_states: {
        Row: {
          channel_id: string
          created_at: string
          expires_at: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Insert: {
          channel_id: string
          created_at?: string
          expires_at?: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Update: {
          channel_id?: string
          created_at?: string
          expires_at?: string
          redirect_uri?: string
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "youtube_oauth_states_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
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
      insight_confidence: "low" | "medium" | "high"
      topic_source: "ai" | "manual"
      topic_status: "idea" | "sourcing" | "edited" | "posted"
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
      insight_confidence: ["low", "medium", "high"],
      topic_source: ["ai", "manual"],
      topic_status: ["idea", "sourcing", "edited", "posted"],
    },
  },
} as const
