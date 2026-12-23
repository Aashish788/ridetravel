export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      rides: {
        Row: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          created_at?: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id?: string;
          notes?: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision?: number;
          seats_booked?: number;
          seats_left?: never;
          seats_offered: number;
          updated_at?: string;
        };
        Update: {
          cancelled_at?: string | null;
          created_at?: string;
          departure_at?: string;
          destination?: string;
          driver_id?: string;
          id?: string;
          notes?: string | null;
          origin?: string;
          price_per_seat_paise?: number;
          revision?: number;
          seats_booked?: number;
          seats_left?: never;
          seats_offered?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      seat_requests: {
        Row: {
          created_at: string;
          driver_id: string;
          id: string;
          requester_id: string;
          resolved_at: string | null;
          ride_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          driver_id: string;
          id?: string;
          requester_id: string;
          resolved_at?: string | null;
          ride_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          driver_id?: string;
          id?: string;
          requester_id?: string;
          resolved_at?: string | null;
          ride_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seat_requests_ride_id_driver_id_fkey";
            columns: ["ride_id", "driver_id"];
            isOneToOne: false;
            referencedRelation: "rides";
            referencedColumns: ["id", "driver_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      cancel_ride: {
        Args: { p_id: string };
        Returns: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "rides";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      change_seat_request: {
        Args: { p_action: string; p_request_id: string; p_ride_id?: string };
        Returns: {
          created_at: string;
          driver_id: string;
          id: string;
          requester_id: string;
          resolved_at: string | null;
          ride_id: string;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "seat_requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      match_rides: {
        Args: { q: Json };
        Returns: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "rides";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      save_ride: {
        Args: {
          p_departure_at: string;
          p_destination: string;
          p_expected_revision?: number;
          p_id: string;
          p_notes?: string;
          p_origin: string;
          p_price_per_seat_paise: number;
          p_seats_offered: number;
        };
        Returns: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "rides";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_route: {
        Args: { p_input: Json };
        Returns: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "rides";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      search_rides: {
        Args: {
          p_after_departure?: string;
          p_after_id?: string;
          p_destination?: string;
          p_from?: string;
          p_limit?: number;
          p_origin?: string;
          p_until?: string;
        };
        Returns: {
          cancelled_at: string | null;
          created_at: string;
          departure_at: string;
          destination: string;
          driver_id: string;
          id: string;
          notes: string | null;
          origin: string;
          price_per_seat_paise: number;
          revision: number;
          seats_booked: number;
          seats_left: number | null;
          seats_offered: number;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "rides";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
