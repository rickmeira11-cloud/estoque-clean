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
      audit_log: {
        Row: {
          action: string | null
          church_id: string | null
          created_at: string | null
          description: string | null
          entity: string | null
          entity_id: string | null
          id: string
          new_data: Json | null
          old_data: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string | null
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      churches: {
        Row: {
          city: string | null
          created_at: string | null
          id: string
          is_active: boolean
          is_main: boolean
          logo_url: string | null
          name: string
          slug: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          is_main?: boolean
          logo_url?: string | null
          name: string
          slug?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          is_main?: boolean
          logo_url?: string | null
          name?: string
          slug?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cron_runs: {
        Row: {
          error: string | null
          finished_at: string
          http_status: number | null
          id: number
          job: string
          started_at: string
          status: string
          summary: Json | null
          trigger: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          finished_at?: string
          http_status?: number | null
          id?: never
          job: string
          started_at: string
          status: string
          summary?: Json | null
          trigger: string
        }
        Update: {
          error?: string | null
          finished_at?: string
          http_status?: number | null
          id?: never
          job?: string
          started_at?: string
          status?: string
          summary?: Json | null
          trigger?: string
        }
        Relationships: []
      }
      event_attachments: {
        Row: {
          created_at: string
          event_id: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attachments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_field_members: {
        Row: {
          created_at: string
          event_id: string
          field_id: string
          id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          field_id: string
          id?: string
          member_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          field_id?: string
          id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_field_members_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_field_members_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "event_type_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_field_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      event_field_values: {
        Row: {
          created_at: string
          event_id: string
          field_id: string
          id: string
          value_boolean: boolean | null
          value_date: string | null
          value_number: number | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          field_id: string
          id?: string
          value_boolean?: boolean | null
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          field_id?: string
          id?: string
          value_boolean?: boolean | null
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_field_values_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_field_values_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "event_type_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      event_type_fields: {
        Row: {
          created_at: string
          event_type_id: string
          field_key: string
          field_type: string
          id: string
          is_active: boolean
          is_required: boolean
          label: string
          required_after_event: boolean
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type_id: string
          field_key: string
          field_type: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          label: string
          required_after_event?: boolean
          sort_order?: number
        }
        Update: {
          created_at?: string
          event_type_id?: string
          field_key?: string
          field_type?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          label?: string
          required_after_event?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_type_fields_event_type_id_fkey"
            columns: ["event_type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
        ]
      }
      event_types: {
        Row: {
          church_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          church_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_types_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          church_id: string | null
          created_at: string | null
          description: string | null
          event_date: string | null
          event_time: string | null
          event_type_id: string | null
          id: string
          is_active: boolean
          mural_event_id: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          event_date?: string | null
          event_time?: string | null
          event_type_id?: string | null
          id?: string
          is_active?: boolean
          mural_event_id?: string | null
          name: string
        }
        Update: {
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          event_date?: string | null
          event_time?: string | null
          event_type_id?: string | null
          id?: string
          is_active?: boolean
          mural_event_id?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_event_type_id_fkey"
            columns: ["event_type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          church_id: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          church_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          accepts_communication: boolean | null
          address_complement: string | null
          address_street: string | null
          anonymized_at: string | null
          app_locked_fields: string[]
          birth_date: string | null
          birth_state: string | null
          children_info: string | null
          church_id: string
          city: string | null
          created_at: string | null
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          neighborhood: string | null
          phone: string | null
          serves_in_ministry: string | null
          sheet_snapshot: Json | null
          small_group: string | null
          source_row_id: string | null
          spouse_name: string | null
          submitted_at: string | null
          updated_at: string | null
          wants_to_host_group: string | null
          wants_to_serve_other_ministry: string | null
        }
        ComputedFields: never
        Insert: {
          accepts_communication?: boolean | null
          address_complement?: string | null
          address_street?: string | null
          anonymized_at?: string | null
          app_locked_fields?: string[]
          birth_date?: string | null
          birth_state?: string | null
          children_info?: string | null
          church_id: string
          city?: string | null
          created_at?: string | null
          email?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          neighborhood?: string | null
          phone?: string | null
          serves_in_ministry?: string | null
          sheet_snapshot?: Json | null
          small_group?: string | null
          source_row_id?: string | null
          spouse_name?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          wants_to_host_group?: string | null
          wants_to_serve_other_ministry?: string | null
        }
        Update: {
          accepts_communication?: boolean | null
          address_complement?: string | null
          address_street?: string | null
          anonymized_at?: string | null
          app_locked_fields?: string[]
          birth_date?: string | null
          birth_state?: string | null
          children_info?: string | null
          church_id?: string
          city?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          neighborhood?: string | null
          phone?: string | null
          serves_in_ministry?: string | null
          sheet_snapshot?: Json | null
          small_group?: string | null
          source_row_id?: string | null
          spouse_name?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          wants_to_host_group?: string | null
          wants_to_serve_other_ministry?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      members_bloqueados: {
        Row: {
          blocked_at: string
          blocked_by: string | null
          church_id: string
          email_hash: string
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string
          blocked_by?: string | null
          church_id: string
          email_hash: string
          id?: string
        }
        Update: {
          blocked_at?: string
          blocked_by?: string | null
          church_id?: string
          email_hash?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_bloqueados_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      ministries: {
        Row: {
          church_id: string
          cover_image_url: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          location: string | null
          meeting_schedule: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          meeting_schedule?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          church_id?: string
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          meeting_schedule?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ministries_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      ministry_members: {
        Row: {
          bio: string | null
          church_id: string
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          joined_at: string | null
          member_id: string
          ministry_id: string
          name: string
          phone: string | null
          photo_url: string | null
          profile_id: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          church_id: string
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          joined_at?: string | null
          member_id: string
          ministry_id: string
          name: string
          phone?: string | null
          photo_url?: string | null
          profile_id?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          bio?: string | null
          church_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          joined_at?: string | null
          member_id?: string
          ministry_id?: string
          name?: string
          phone?: string | null
          photo_url?: string | null
          profile_id?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ministry_members_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_members_ministry_id_fkey"
            columns: ["ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ministry_schedule_members: {
        Row: {
          confirmed: boolean | null
          created_at: string
          function: string | null
          id: string
          member_id: string
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean | null
          created_at?: string
          function?: string | null
          id?: string
          member_id: string
          schedule_id: string
        }
        Update: {
          confirmed?: boolean | null
          created_at?: string
          function?: string | null
          id?: string
          member_id?: string
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ministry_schedule_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "ministry_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_schedule_members_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "ministry_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      ministry_schedules: {
        Row: {
          church_id: string
          created_at: string
          created_by: string | null
          id: string
          is_published: boolean
          ministry_id: string
          notes: string | null
          scheduled_date: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_published?: boolean
          ministry_id: string
          notes?: string | null
          scheduled_date: string
          title: string
          updated_at?: string
        }
        Update: {
          church_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_published?: boolean
          ministry_id?: string
          notes?: string | null
          scheduled_date?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ministry_schedules_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_schedules_ministry_id_fkey"
            columns: ["ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
        ]
      }
      patrimonio: {
        Row: {
          acquisition_date: string | null
          acquisition_value: number | null
          barcode: string | null
          category: string | null
          church_id: string | null
          created_at: string | null
          depreciation_rate: number | null
          description: string | null
          external_id: string | null
          id: string
          is_active: boolean
          location_id: string | null
          ministry_id: string | null
          name: string
          nfe_file_path: string | null
          nfe_key: string | null
          notes: string | null
          physical_location: string | null
          quantity: number
          serial_number: string | null
          status: string
          supplier: string | null
          updated_at: string | null
          useful_life_years: number | null
        }
        ComputedFields: never
        Insert: {
          acquisition_date?: string | null
          acquisition_value?: number | null
          barcode?: string | null
          category?: string | null
          church_id?: string | null
          created_at?: string | null
          depreciation_rate?: number | null
          description?: string | null
          external_id?: string | null
          id?: string
          is_active?: boolean
          location_id?: string | null
          ministry_id?: string | null
          name: string
          nfe_file_path?: string | null
          nfe_key?: string | null
          notes?: string | null
          physical_location?: string | null
          quantity?: number
          serial_number?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string | null
          useful_life_years?: number | null
        }
        Update: {
          acquisition_date?: string | null
          acquisition_value?: number | null
          barcode?: string | null
          category?: string | null
          church_id?: string | null
          created_at?: string | null
          depreciation_rate?: number | null
          description?: string | null
          external_id?: string | null
          id?: string
          is_active?: boolean
          location_id?: string | null
          ministry_id?: string | null
          name?: string
          nfe_file_path?: string | null
          nfe_key?: string | null
          notes?: string | null
          physical_location?: string | null
          quantity?: number
          serial_number?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string | null
          useful_life_years?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "patrimonio_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "patrimonio_ministry_id_fkey"
            columns: ["ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
        ]
      }
      patrimonio_manutencoes: {
        Row: {
          church_id: string | null
          cost: number | null
          created_at: string | null
          created_by: string | null
          date: string
          description: string
          id: string
          next_maintenance_date: string | null
          patrimonio_id: string | null
          performed_by: string | null
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          cost?: number | null
          created_at?: string | null
          created_by?: string | null
          date: string
          description: string
          id?: string
          next_maintenance_date?: string | null
          patrimonio_id?: string | null
          performed_by?: string | null
        }
        Update: {
          church_id?: string | null
          cost?: number | null
          created_at?: string | null
          created_by?: string | null
          date?: string
          description?: string
          id?: string
          next_maintenance_date?: string | null
          patrimonio_id?: string | null
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patrimonio_manutencoes_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_manutencoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_manutencoes_patrimonio_id_fkey"
            columns: ["patrimonio_id"]
            isOneToOne: false
            referencedRelation: "patrimonio"
            referencedColumns: ["id"]
          },
        ]
      }
      patrimonio_movimentacoes: {
        Row: {
          actual_return_date: string | null
          church_id: string | null
          created_at: string | null
          created_by: string | null
          expected_return_date: string | null
          from_ministry_id: string | null
          id: string
          notes: string | null
          patrimonio_id: string | null
          responsible_person: string | null
          to_ministry_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actual_return_date?: string | null
          church_id?: string | null
          created_at?: string | null
          created_by?: string | null
          expected_return_date?: string | null
          from_ministry_id?: string | null
          id?: string
          notes?: string | null
          patrimonio_id?: string | null
          responsible_person?: string | null
          to_ministry_id?: string | null
          type: string
        }
        Update: {
          actual_return_date?: string | null
          church_id?: string | null
          created_at?: string | null
          created_by?: string | null
          expected_return_date?: string | null
          from_ministry_id?: string | null
          id?: string
          notes?: string | null
          patrimonio_id?: string | null
          responsible_person?: string | null
          to_ministry_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "patrimonio_movimentacoes_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_movimentacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_movimentacoes_from_ministry_id_fkey"
            columns: ["from_ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_movimentacoes_patrimonio_id_fkey"
            columns: ["patrimonio_id"]
            isOneToOne: false
            referencedRelation: "patrimonio"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrimonio_movimentacoes_to_ministry_id_fkey"
            columns: ["to_ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
        ]
      }
      patrimonio_pending_changes: {
        Row: {
          change_type: string
          church_id: string
          created_at: string
          current_data: Json | null
          diff_fields: string[] | null
          external_id: string | null
          id: string
          patrimonio_id: string | null
          proposed_data: Json | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          change_type: string
          church_id: string
          created_at?: string
          current_data?: Json | null
          diff_fields?: string[] | null
          external_id?: string | null
          id?: string
          patrimonio_id?: string | null
          proposed_data?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          change_type?: string
          church_id?: string
          created_at?: string
          current_data?: Json | null
          diff_fields?: string[] | null
          external_id?: string | null
          id?: string
          patrimonio_id?: string | null
          proposed_data?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "patrimonio_pending_changes_patrimonio_id_fkey"
            columns: ["patrimonio_id"]
            isOneToOne: false
            referencedRelation: "patrimonio"
            referencedColumns: ["id"]
          },
        ]
      }
      physical_inventories: {
        Row: {
          church_id: string | null
          closed_at: string | null
          closed_by: string | null
          id: string
          name: string
          notes: string | null
          opened_at: string | null
          opened_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          id?: string
          name: string
          notes?: string | null
          opened_at?: string | null
          opened_by?: string | null
          status?: string
        }
        Update: {
          church_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          opened_at?: string | null
          opened_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "physical_inventories_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "physical_inventories_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "physical_inventories_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      physical_inventory_items: {
        Row: {
          counted_at: string | null
          counted_by: string | null
          counted_qty: number | null
          difference: number | null
          expected_qty: number
          id: string
          inventory_id: string | null
          location_id: string | null
          product_id: string | null
        }
        ComputedFields: never
        Insert: {
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          difference?: never
          expected_qty?: number
          id?: string
          inventory_id?: string | null
          location_id?: string | null
          product_id?: string | null
        }
        Update: {
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          difference?: never
          expected_qty?: number
          id?: string
          inventory_id?: string | null
          location_id?: string | null
          product_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "physical_inventory_items_counted_by_fkey"
            columns: ["counted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "physical_inventory_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "physical_inventories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "physical_inventory_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "physical_inventory_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "physical_inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "physical_inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          church_id: string | null
          color: string | null
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          church_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      product_locations: {
        Row: {
          church_id: string
          id: string
          location_id: string
          product_id: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          id?: string
          location_id: string
          product_id: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          church_id?: string
          id?: string
          location_id?: string
          product_id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_locations_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "product_locations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_locations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          category: string | null
          church_id: string
          container: string | null
          created_at: string | null
          expiration_date: string | null
          id: string
          is_active: boolean
          last_purchase_value: number | null
          min_stock: number | null
          name: string
          notes: string | null
          quantity: number | null
          type: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          category?: string | null
          church_id: string
          container?: string | null
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          is_active?: boolean
          last_purchase_value?: number | null
          min_stock?: number | null
          name: string
          notes?: string | null
          quantity?: number | null
          type?: string
          unit?: string
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category?: string | null
          church_id?: string
          container?: string | null
          created_at?: string | null
          expiration_date?: string | null
          id?: string
          is_active?: boolean
          last_purchase_value?: number | null
          min_stock?: number | null
          name?: string
          notes?: string | null
          quantity?: number | null
          type?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          church_id: string | null
          created_at: string | null
          email: string | null
          id: string
          is_active: boolean
          must_change_password: boolean
          name: string | null
          person_id: string | null
          role: string
          seller_id: string | null
          theme_preference: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          created_at?: string | null
          email?: string | null
          id: string
          is_active?: boolean
          must_change_password?: boolean
          name?: string | null
          person_id?: string | null
          role?: string
          seller_id?: string | null
          theme_preference?: string | null
          updated_at?: string | null
        }
        Update: {
          church_id?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          name?: string | null
          person_id?: string | null
          role?: string
          seller_id?: string | null
          theme_preference?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          church_id: string | null
          id: string
          subscription: NonNullable<Json>
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          id?: string
          subscription: NonNullable<Json>
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          church_id?: string | null
          id?: string
          subscription?: NonNullable<Json>
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_events: {
        Row: {
          anchor_date: string | null
          church_id: string | null
          created_at: string | null
          description: string | null
          event_time: string | null
          event_type_id: string | null
          frequency: string
          id: string
          is_active: boolean
          lead_days: number
          month_week: number | null
          name: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          anchor_date?: string | null
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          event_time?: string | null
          event_type_id?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          lead_days?: number
          month_week?: number | null
          name: string
          weekday: number
        }
        Update: {
          anchor_date?: string | null
          church_id?: string | null
          created_at?: string | null
          description?: string | null
          event_time?: string | null
          event_type_id?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          lead_days?: number
          month_week?: number | null
          name?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "recurring_events_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_events_event_type_id_fkey"
            columns: ["event_type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
        ]
      }
      relatorio_links: {
        Row: {
          acessos: number
          church_id: string
          created_at: string
          created_by: string | null
          escopo: string[]
          expires_at: string
          id: string
          last_access_at: string | null
          nome: string
          renovado_em: string | null
          revoked_at: string | null
          revoked_by: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          acessos?: number
          church_id: string
          created_at?: string
          created_by?: string | null
          escopo: string[]
          expires_at: string
          id?: string
          last_access_at?: string | null
          nome: string
          renovado_em?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          token_hash: string
        }
        Update: {
          acessos?: number
          church_id?: string
          created_at?: string
          created_by?: string | null
          escopo?: string[]
          expires_at?: string
          id?: string
          last_access_at?: string | null
          nome?: string
          renovado_em?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "relatorio_links_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      relatorio_links_acessos: {
        Row: {
          acessado_em: string
          church_id: string
          id: number
          ip_hash: string | null
          link_id: string
          relatorio: string
        }
        ComputedFields: never
        Insert: {
          acessado_em?: string
          church_id: string
          id?: never
          ip_hash?: string | null
          link_id: string
          relatorio: string
        }
        Update: {
          acessado_em?: string
          church_id?: string
          id?: never
          ip_hash?: string | null
          link_id?: string
          relatorio?: string
        }
        Relationships: [
          {
            foreignKeyName: "relatorio_links_acessos_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relatorio_links_acessos_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "relatorio_links"
            referencedColumns: ["id"]
          },
        ]
      }
      relatorio_links_tentativas: {
        Row: {
          chave: string
          falhas: number
          janela: string
          total: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          falhas?: number
          janela: string
          total?: number
        }
        Update: {
          chave?: string
          falhas?: number
          janela?: string
          total?: number
        }
        Relationships: []
      }
      small_group_members: {
        Row: {
          created_at: string
          id: string
          member_id: string
          role: string
          small_group_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          role?: string
          small_group_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          role?: string
          small_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "small_group_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "small_group_members_small_group_id_fkey"
            columns: ["small_group_id"]
            isOneToOne: false
            referencedRelation: "small_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      small_groups: {
        Row: {
          address: string | null
          church_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          time: string
          updated_at: string
          weekday: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          church_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          time: string
          updated_at?: string
          weekday: string
        }
        Update: {
          address?: string | null
          church_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          time?: string
          updated_at?: string
          weekday?: string
        }
        Relationships: [
          {
            foreignKeyName: "small_groups_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          church_id: string
          created_at: string | null
          destination_location_id: string | null
          event_id: string | null
          id: string
          location_id: string | null
          ministry_id: string | null
          nfe_issued_at: string | null
          nfe_item: number | null
          nfe_key: string | null
          nfe_number: string | null
          note: string | null
          product_id: string
          quantity: number
          supplier: string | null
          supplier_cnpj: string | null
          type: string | null
          unit_cost: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string | null
          destination_location_id?: string | null
          event_id?: string | null
          id?: string
          location_id?: string | null
          ministry_id?: string | null
          nfe_issued_at?: string | null
          nfe_item?: number | null
          nfe_key?: string | null
          nfe_number?: string | null
          note?: string | null
          product_id: string
          quantity: number
          supplier?: string | null
          supplier_cnpj?: string | null
          type?: string | null
          unit_cost?: number | null
          user_id?: string | null
        }
        Update: {
          church_id?: string
          created_at?: string | null
          destination_location_id?: string | null
          event_id?: string | null
          id?: string
          location_id?: string | null
          ministry_id?: string | null
          nfe_issued_at?: string | null
          nfe_item?: number | null
          nfe_key?: string | null
          nfe_number?: string | null
          note?: string | null
          product_id?: string
          quantity?: number
          supplier?: string | null
          supplier_cnpj?: string | null
          type?: string | null
          unit_cost?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_destination_location_id_fkey"
            columns: ["destination_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_destination_location_id_fkey"
            columns: ["destination_location_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "stock_movements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "stock_movements_ministry_id_fkey"
            columns: ["ministry_id"]
            isOneToOne: false
            referencedRelation: "ministries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_location_balance"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_account_movements: {
        Row: {
          account_id: string
          amount: number
          category: string | null
          church_id: string
          created_at: string
          description: string
          id: string
          notes: string | null
          payable_id: string | null
          receivable_id: string | null
          reference_date: string
          transfer_to_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          category?: string | null
          church_id: string
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          payable_id?: string | null
          receivable_id?: string | null
          reference_date?: string
          transfer_to_id?: string | null
          type: string
        }
        Update: {
          account_id?: string
          amount?: number
          category?: string | null
          church_id?: string
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          payable_id?: string | null
          receivable_id?: string | null
          reference_date?: string
          transfer_to_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_account_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "store_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_account_movements_payable_id_fkey"
            columns: ["payable_id"]
            isOneToOne: false
            referencedRelation: "store_payables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_account_movements_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "store_receivables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_account_movements_transfer_to_id_fkey"
            columns: ["transfer_to_id"]
            isOneToOne: false
            referencedRelation: "store_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      store_accounts: {
        Row: {
          account_num: string | null
          agency: string | null
          balance: number
          bank: string | null
          bank_id: string | null
          church_id: string
          created_at: string
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          notes: string | null
          number: number | null
          person_id: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_num?: string | null
          agency?: string | null
          balance?: number
          bank?: string | null
          bank_id?: string | null
          church_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          notes?: string | null
          number?: number | null
          person_id?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          account_num?: string | null
          agency?: string | null
          balance?: number
          bank?: string | null
          bank_id?: string | null
          church_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          notes?: string | null
          number?: number | null
          person_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_accounts_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "store_banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_accounts_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_banks: {
        Row: {
          church_id: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          ispb: string | null
          name: string
          short_name: string | null
        }
        ComputedFields: never
        Insert: {
          church_id?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          ispb?: string | null
          name: string
          short_name?: string | null
        }
        Update: {
          church_id?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          ispb?: string | null
          name?: string
          short_name?: string | null
        }
        Relationships: []
      }
      store_card_brands: {
        Row: {
          church_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          church_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_card_rates: {
        Row: {
          brand_id: string
          church_id: string
          created_at: string
          days_to_receive: number
          id: string
          installment_from: number
          installment_to: number
          is_active: boolean
          modality: string
          rate_pct: number
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          church_id: string
          created_at?: string
          days_to_receive?: number
          id?: string
          installment_from?: number
          installment_to?: number
          is_active?: boolean
          modality: string
          rate_pct?: number
        }
        Update: {
          brand_id?: string
          church_id?: string
          created_at?: string
          days_to_receive?: number
          id?: string
          installment_from?: number
          installment_to?: number
          is_active?: boolean
          modality?: string
          rate_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_card_rates_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "store_card_brands"
            referencedColumns: ["id"]
          },
        ]
      }
      store_cash_closing: {
        Row: {
          church_id: string
          created_at: string
          dinheiro_contado: number
          id: string
          notes: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          dinheiro_contado?: number
          id?: string
          notes?: string | null
          session_id: string
        }
        Update: {
          church_id?: string
          created_at?: string
          dinheiro_contado?: number
          id?: string
          notes?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_cash_closing_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "store_cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      store_cash_movements: {
        Row: {
          amount: number
          church_id: string
          created_at: string
          id: string
          reason: string | null
          session_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          church_id: string
          created_at?: string
          id?: string
          reason?: string | null
          session_id: string
          type: string
        }
        Update: {
          amount?: number
          church_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          session_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_cash_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "store_cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      store_cash_sessions: {
        Row: {
          church_id: string
          closed_at: string | null
          created_at: string
          id: string
          opened_at: string
          opening_amount: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          opening_amount?: number
          status?: string
          user_id: string
        }
        Update: {
          church_id?: string
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          opening_amount?: number
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      store_commission_tiers: {
        Row: {
          church_id: string
          commission_pct: number
          created_at: string | null
          id: string
          is_active: boolean | null
          max_amount: number | null
          min_amount: number
          person_id: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          commission_pct: number
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          max_amount?: number | null
          min_amount: number
          person_id: string
        }
        Update: {
          church_id?: string
          commission_pct?: number
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          max_amount?: number | null
          min_amount?: number
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_commission_tiers_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_commission_tiers_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_commissions: {
        Row: {
          church_id: string
          commission_amount: number
          commission_pct: number
          created_at: string | null
          id: string
          paid_at: string | null
          payable_id: string | null
          person_id: string
          sale_id: string
          sale_total: number
          status: string | null
        }
        ComputedFields: never
        Insert: {
          church_id: string
          commission_amount: number
          commission_pct: number
          created_at?: string | null
          id?: string
          paid_at?: string | null
          payable_id?: string | null
          person_id: string
          sale_id: string
          sale_total: number
          status?: string | null
        }
        Update: {
          church_id?: string
          commission_amount?: number
          commission_pct?: number
          created_at?: string | null
          id?: string
          paid_at?: string | null
          payable_id?: string | null
          person_id?: string
          sale_id?: string
          sale_total?: number
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_commissions_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_commissions_payable_id_fkey"
            columns: ["payable_id"]
            isOneToOne: false
            referencedRelation: "store_payables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_commissions_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_commissions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "store_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      store_order_items: {
        Row: {
          church_id: string
          color: string | null
          created_at: string
          discount: number
          id: string
          order_id: string
          product_id: string | null
          quantity: number
          size: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          church_id: string
          color?: string | null
          created_at?: string
          discount?: number
          id?: string
          order_id: string
          product_id?: string | null
          quantity?: number
          size?: string | null
          unit_price?: number
        }
        Update: {
          church_id?: string
          color?: string | null
          created_at?: string
          discount?: number
          id?: string
          order_id?: string
          product_id?: string | null
          quantity?: number
          size?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      store_orders: {
        Row: {
          church_id: string
          created_at: string
          customer_address: string | null
          customer_name: string | null
          customer_phone: string | null
          delivery_type: string
          id: string
          notes: string | null
          order_number: number | null
          payment_method: string | null
          payment_status: string
          person_id: string | null
          product_id: string | null
          product_name: string
          quantity_requested: number
          receivable_id: string | null
          requested_by: string | null
          seller_id: string | null
          status: string
          stock_reserved: boolean | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          customer_address?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_type?: string
          id?: string
          notes?: string | null
          order_number?: number | null
          payment_method?: string | null
          payment_status?: string
          person_id?: string | null
          product_id?: string | null
          product_name: string
          quantity_requested?: number
          receivable_id?: string | null
          requested_by?: string | null
          seller_id?: string | null
          status?: string
          stock_reserved?: boolean | null
          total?: number
          updated_at?: string
        }
        Update: {
          church_id?: string
          created_at?: string
          customer_address?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_type?: string
          id?: string
          notes?: string | null
          order_number?: number | null
          payment_method?: string | null
          payment_status?: string
          person_id?: string | null
          product_id?: string | null
          product_name?: string
          quantity_requested?: number
          receivable_id?: string | null
          requested_by?: string | null
          seller_id?: string | null
          status?: string
          stock_reserved?: boolean | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_orders_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "store_receivables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_payable_items: {
        Row: {
          account_id: string | null
          amount: number
          church_id: string
          created_at: string
          due_date: string
          id: string
          notes: string | null
          number: number
          original_due_date: string | null
          paid_amount: number | null
          paid_at: string | null
          payable_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          church_id: string
          created_at?: string
          due_date: string
          id?: string
          notes?: string | null
          number: number
          original_due_date?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payable_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          church_id?: string
          created_at?: string
          due_date?: string
          id?: string
          notes?: string | null
          number?: number
          original_due_date?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          payable_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_payable_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "store_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_payable_items_payable_id_fkey"
            columns: ["payable_id"]
            isOneToOne: false
            referencedRelation: "store_payables"
            referencedColumns: ["id"]
          },
        ]
      }
      store_payables: {
        Row: {
          category: string | null
          church_id: string
          created_at: string
          description: string
          entry_id: string | null
          id: string
          installments: number
          notes: string | null
          number: number | null
          person_id: string | null
          reference: string | null
          status: string
          supplier_name: string | null
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          church_id: string
          created_at?: string
          description: string
          entry_id?: string | null
          id?: string
          installments?: number
          notes?: string | null
          number?: number | null
          person_id?: string | null
          reference?: string | null
          status?: string
          supplier_name?: string | null
          total_amount: number
          updated_at?: string
        }
        Update: {
          category?: string | null
          church_id?: string
          created_at?: string
          description?: string
          entry_id?: string | null
          id?: string
          installments?: number
          notes?: string | null
          number?: number | null
          person_id?: string | null
          reference?: string | null
          status?: string
          supplier_name?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_payables_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "store_stock_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_payables_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_people: {
        Row: {
          address: string | null
          birthdate: string | null
          church_id: string
          city: string | null
          cnpj: string | null
          commission_pct: number | null
          cpf: string | null
          created_at: string
          credit_balance: number | null
          credit_limit: number | null
          email: string | null
          fantasy_name: string | null
          gender: string | null
          id: string
          is_active: boolean
          is_customer: boolean
          is_representative: boolean
          is_supplier: boolean
          last_purchase_at: string | null
          max_discount_item_pct: number
          max_discount_total_pct: number
          name: string
          notes: string | null
          phone: string | null
          phone2: string | null
          purchase_count: number | null
          segment: string | null
          state: string | null
          total_purchases: number | null
          type: string
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          birthdate?: string | null
          church_id: string
          city?: string | null
          cnpj?: string | null
          commission_pct?: number | null
          cpf?: string | null
          created_at?: string
          credit_balance?: number | null
          credit_limit?: number | null
          email?: string | null
          fantasy_name?: string | null
          gender?: string | null
          id?: string
          is_active?: boolean
          is_customer?: boolean
          is_representative?: boolean
          is_supplier?: boolean
          last_purchase_at?: string | null
          max_discount_item_pct?: number
          max_discount_total_pct?: number
          name: string
          notes?: string | null
          phone?: string | null
          phone2?: string | null
          purchase_count?: number | null
          segment?: string | null
          state?: string | null
          total_purchases?: number | null
          type?: string
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: string | null
          birthdate?: string | null
          church_id?: string
          city?: string | null
          cnpj?: string | null
          commission_pct?: number | null
          cpf?: string | null
          created_at?: string
          credit_balance?: number | null
          credit_limit?: number | null
          email?: string | null
          fantasy_name?: string | null
          gender?: string | null
          id?: string
          is_active?: boolean
          is_customer?: boolean
          is_representative?: boolean
          is_supplier?: boolean
          last_purchase_at?: string | null
          max_discount_item_pct?: number
          max_discount_total_pct?: number
          name?: string
          notes?: string | null
          phone?: string | null
          phone2?: string | null
          purchase_count?: number | null
          segment?: string | null
          state?: string | null
          total_purchases?: number | null
          type?: string
          updated_at?: string
          zip?: string | null
        }
        Relationships: []
      }
      store_product_images: {
        Row: {
          church_id: string
          created_at: string
          id: string
          position: number
          product_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          id?: string
          position?: number
          product_id: string
          url: string
        }
        Update: {
          church_id?: string
          created_at?: string
          id?: string
          position?: number
          product_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      store_product_variants: {
        Row: {
          barcode: string | null
          church_id: string
          color: string | null
          created_at: string
          id: string
          is_active: boolean
          price: number | null
          product_id: string
          quantity: number
          reserved_quantity: number | null
          size: string | null
          sku: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          church_id: string
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          price?: number | null
          product_id: string
          quantity?: number
          reserved_quantity?: number | null
          size?: string | null
          sku?: string | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          church_id?: string
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          price?: number | null
          product_id?: string
          quantity?: number
          reserved_quantity?: number | null
          size?: string | null
          sku?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      store_products: {
        Row: {
          barcode: string | null
          category: string | null
          church_id: string
          cost_price: number | null
          created_at: string
          description: string | null
          gender: string | null
          has_variants: boolean
          id: string
          image_url: string | null
          is_active: boolean
          min_stock: number
          name: string
          price: number
          product_number: number | null
          quantity: number
          reserved_quantity: number | null
          sku: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          category?: string | null
          church_id: string
          cost_price?: number | null
          created_at?: string
          description?: string | null
          gender?: string | null
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          min_stock?: number
          name: string
          price?: number
          product_number?: number | null
          quantity?: number
          reserved_quantity?: number | null
          sku?: string | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category?: string | null
          church_id?: string
          cost_price?: number | null
          created_at?: string
          description?: string | null
          gender?: string | null
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          min_stock?: number
          name?: string
          price?: number
          product_number?: number | null
          quantity?: number
          reserved_quantity?: number | null
          sku?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_products_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
      store_receivable_items: {
        Row: {
          account_id: string | null
          amount: number
          church_id: string
          created_at: string
          due_date: string
          id: string
          notes: string | null
          number: number
          original_due_date: string | null
          paid_amount: number | null
          paid_at: string | null
          receivable_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          church_id: string
          created_at?: string
          due_date: string
          id?: string
          notes?: string | null
          number: number
          original_due_date?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          receivable_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          church_id?: string
          created_at?: string
          due_date?: string
          id?: string
          notes?: string | null
          number?: number
          original_due_date?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          receivable_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_receivable_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "store_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_receivable_items_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "store_receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      store_receivables: {
        Row: {
          church_id: string
          created_at: string
          customer_name: string | null
          description: string
          id: string
          installments: number
          notes: string | null
          number: number | null
          order_id: string | null
          person_id: string | null
          receivable_type: string
          reference: string | null
          sale_id: string | null
          status: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          customer_name?: string | null
          description: string
          id?: string
          installments?: number
          notes?: string | null
          number?: number | null
          order_id?: string | null
          person_id?: string | null
          receivable_type?: string
          reference?: string | null
          sale_id?: string | null
          status?: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          church_id?: string
          created_at?: string
          customer_name?: string | null
          description?: string
          id?: string
          installments?: number
          notes?: string | null
          number?: number | null
          order_id?: string | null
          person_id?: string | null
          receivable_type?: string
          reference?: string | null
          sale_id?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_receivables_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_receivables_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_receivables_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "store_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      store_return_items: {
        Row: {
          church_id: string
          color: string | null
          id: string
          product_id: string
          quantity: number
          reason: string | null
          restock: boolean | null
          return_id: string
          size: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          church_id: string
          color?: string | null
          id?: string
          product_id: string
          quantity: number
          reason?: string | null
          restock?: boolean | null
          return_id: string
          size?: string | null
          unit_price: number
        }
        Update: {
          church_id?: string
          color?: string | null
          id?: string
          product_id?: string
          quantity?: number
          reason?: string | null
          restock?: boolean | null
          return_id?: string
          size?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_return_items_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_return_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "store_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      store_returns: {
        Row: {
          church_id: string
          created_at: string | null
          created_by: string | null
          credit_amount: number | null
          customer_name: string | null
          id: string
          notes: string | null
          person_id: string | null
          return_number: number
          sale_id: string
          status: string
          type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string | null
          created_by?: string | null
          credit_amount?: number | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          person_id?: string | null
          return_number?: number
          sale_id: string
          status?: string
          type: string
          updated_at?: string | null
        }
        Update: {
          church_id?: string
          created_at?: string | null
          created_by?: string | null
          credit_amount?: number | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          person_id?: string | null
          return_number?: number
          sale_id?: string
          status?: string
          type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_returns_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_returns_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_returns_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "store_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sale_installments: {
        Row: {
          amount: number
          church_id: string
          created_at: string
          due_date: string
          id: string
          number: number
          paid_at: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          church_id: string
          created_at?: string
          due_date: string
          id?: string
          number: number
          paid_at?: string | null
          sale_id: string
        }
        Update: {
          amount?: number
          church_id?: string
          created_at?: string
          due_date?: string
          id?: string
          number?: number
          paid_at?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_sale_installments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "store_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sale_items: {
        Row: {
          discount: number
          id: string
          product_id: string
          quantity: number
          sale_id: string
          subtotal: number | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          discount?: number
          id?: string
          product_id: string
          quantity: number
          sale_id: string
          subtotal?: never
          unit_price: number
        }
        Update: {
          discount?: number
          id?: string
          product_id?: string
          quantity?: number
          sale_id?: string
          subtotal?: never
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "store_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sales: {
        Row: {
          card_auth: string | null
          card_brand_id: string | null
          card_nsu: string | null
          church_id: string
          created_at: string
          customer_id: string | null
          customer_name: string | null
          discount: number
          id: string
          installment_amount: number | null
          installments: number
          notes: string | null
          payment_method: string
          person_id: string | null
          seller_id: string | null
          total: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          card_auth?: string | null
          card_brand_id?: string | null
          card_nsu?: string | null
          church_id: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          discount?: number
          id?: string
          installment_amount?: number | null
          installments?: number
          notes?: string | null
          payment_method: string
          person_id?: string | null
          seller_id?: string | null
          total?: number
          user_id?: string | null
        }
        Update: {
          card_auth?: string | null
          card_brand_id?: string | null
          card_nsu?: string | null
          church_id?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          discount?: number
          id?: string
          installment_amount?: number | null
          installments?: number
          notes?: string | null
          payment_method?: string
          person_id?: string | null
          seller_id?: string | null
          total?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_sales_card_brand_id_fkey"
            columns: ["card_brand_id"]
            isOneToOne: false
            referencedRelation: "store_card_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sales_goals: {
        Row: {
          church_id: string
          created_at: string | null
          end_date: string
          id: string
          is_active: boolean | null
          name: string
          person_id: string | null
          start_date: string
          target_amount: number
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string | null
          end_date: string
          id?: string
          is_active?: boolean | null
          name: string
          person_id?: string | null
          start_date: string
          target_amount: number
        }
        Update: {
          church_id?: string
          created_at?: string | null
          end_date?: string
          id?: string
          is_active?: boolean | null
          name?: string
          person_id?: string | null
          start_date?: string
          target_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_sales_goals_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_goals_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          address: string | null
          church_id: string
          city: string | null
          cnpj: string | null
          created_at: string
          footer_msg: string | null
          id: string
          logo_url: string | null
          phone: string | null
          state: string | null
          store_name: string
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          church_id: string
          city?: string | null
          cnpj?: string | null
          created_at?: string
          footer_msg?: string | null
          id?: string
          logo_url?: string | null
          phone?: string | null
          state?: string | null
          store_name?: string
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: string | null
          church_id?: string
          city?: string | null
          cnpj?: string | null
          created_at?: string
          footer_msg?: string | null
          id?: string
          logo_url?: string | null
          phone?: string | null
          state?: string | null
          store_name?: string
          updated_at?: string
          zip?: string | null
        }
        Relationships: []
      }
      store_stock_entries: {
        Row: {
          church_id: string
          created_at: string
          created_by: string | null
          entry_number: number | null
          id: string
          invoice_number: string | null
          invoice_xml: string | null
          nfe_key: string | null
          nfe_number: string | null
          notes: string | null
          payment_status: string
          person_id: string | null
          supplier_cnpj: string | null
          supplier_name: string | null
          total_cost: number
          type: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          created_by?: string | null
          entry_number?: number | null
          id?: string
          invoice_number?: string | null
          invoice_xml?: string | null
          nfe_key?: string | null
          nfe_number?: string | null
          notes?: string | null
          payment_status?: string
          person_id?: string | null
          supplier_cnpj?: string | null
          supplier_name?: string | null
          total_cost?: number
          type: string
        }
        Update: {
          church_id?: string
          created_at?: string
          created_by?: string | null
          entry_number?: number | null
          id?: string
          invoice_number?: string | null
          invoice_xml?: string | null
          nfe_key?: string | null
          nfe_number?: string | null
          notes?: string | null
          payment_status?: string
          person_id?: string | null
          supplier_cnpj?: string | null
          supplier_name?: string | null
          total_cost?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_stock_entries_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "store_people"
            referencedColumns: ["id"]
          },
        ]
      }
      store_stock_entry_items: {
        Row: {
          barcode: string | null
          church_id: string
          color: string | null
          cost_price: number
          created_at: string
          entry_id: string
          id: string
          product_id: string | null
          quantity: number
          size: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          church_id: string
          color?: string | null
          cost_price?: number
          created_at?: string
          entry_id: string
          id?: string
          product_id?: string | null
          quantity?: number
          size?: string | null
        }
        Update: {
          barcode?: string | null
          church_id?: string
          color?: string | null
          cost_price?: number
          created_at?: string
          entry_id?: string
          id?: string
          product_id?: string | null
          quantity?: number
          size?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_stock_entry_items_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "store_stock_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_stock_entry_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      user_churches: {
        Row: {
          church_id: string
          created_at: string
          id: string
          is_active: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          church_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: string
          user_id: string
        }
        Update: {
          church_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_churches_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_churches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      product_location_balance: {
        Row: {
          category: string | null
          church_id: string | null
          location_id: string | null
          location_name: string | null
          location_quantity: number | null
          product_id: string | null
          product_name: string | null
          total_quantity: number | null
          unit: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _relatorio_agrupar: {
        Args: {
          p_min?: number
          p_nomes: string[]
          p_outros?: string
          p_valores: number[]
        }
        Returns: Json
      }
      _relatorio_pode_gerir: {
        Args: { p_church: string; p_user: string }
        Returns: boolean
      }
      anonymize_member: {
        Args: { p_confirm_name: string; p_member_id: string }
        Returns: Json
      }
      can_manage_profile: { Args: { target: string }; Returns: boolean }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      email_block_hash: { Args: { p_email: string }; Returns: string }
      get_my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          church_id: string
          role: string
        }[]
      }
      get_my_role: { Args: Record<PropertyKey, never>; Returns: string }
      integracoes_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          job: string
          started_at: string
          status: string
        }[]
      }
      is_church_admin: { Args: { p_church: string }; Returns: boolean }
      is_church_member: { Args: { p_church: string }; Returns: boolean }
      is_church_operator: { Args: { p_church: string }; Returns: boolean }
      members_anonymize_preview: {
        Args: { p_member_id: string }
        Returns: Json
      }
      my_admin_church_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      pendencias_base: {
        Args: { p_church: string }
        Returns: {
          data: string
          detalhe: string
          faixa: string
          grupo: string
          ref_id: string
          tipo: string
          titulo: string
        }[]
      }
      pendencias_itens: {
        Args: { p_church: string; p_tipo: string }
        Returns: {
          data: string
          detalhe: string
          faixa: string
          grupo: string
          ref_id: string
          tipo: string
          titulo: string
        }[]
      }
      pendencias_resumo: {
        Args: { p_church: string }
        Returns: {
          grupo: string
          qtd: number
          qtd_7d: number
          qtd_hoje: number
          qtd_sem_prazo: number
          qtd_vencido: number
          tipo: string
        }[]
      }
      relatorio_estoque_movimentacoes: {
        Args: { p_church: string; p_fim?: string; p_inicio?: string }
        Returns: Json
      }
      relatorio_estoque_saldo: { Args: { p_church: string }; Returns: Json }
      relatorio_igreja_eventos: {
        Args: { p_church: string; p_fim?: string; p_inicio?: string }
        Returns: Json
      }
      relatorio_igreja_grupos: { Args: { p_church: string }; Returns: Json }
      relatorio_igreja_membros: { Args: { p_church: string }; Returns: Json }
      relatorio_igreja_ministerios: {
        Args: { p_church: string }
        Returns: Json
      }
      relatorio_link_criar: {
        Args: {
          p_church: string
          p_dias: number
          p_escopo: string[]
          p_hash: string
          p_nome: string
          p_user: string
        }
        Returns: string
      }
      relatorio_link_renovar: {
        Args: { p_dias: number; p_id: string; p_user: string }
        Returns: string
      }
      relatorio_link_resolver: {
        Args: { p_hash: string; p_ip_hash: string; p_relatorio: string }
        Returns: {
          o_church_id: string
          o_link_id: string
        }[]
      }
      relatorio_link_revogar: {
        Args: { p_id: string; p_user: string }
        Returns: boolean
      }
      relatorio_patrimonio_resumo: { Args: { p_church: string }; Returns: Json }
      relatorio_presenca_cultos: {
        Args: { p_church: string; p_fim?: string; p_inicio?: string }
        Returns: Json
      }
    }
    Enums: {
      movement_type: "IN" | "OUT" | "ADJUSTMENT"
      user_role: "super_admin" | "admin" | "operator" | "viewer"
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
      movement_type: ["IN", "OUT", "ADJUSTMENT"],
      user_role: ["super_admin", "admin", "operator", "viewer"],
    },
  },
} as const
