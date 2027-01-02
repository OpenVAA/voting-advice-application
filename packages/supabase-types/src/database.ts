export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      admin_audit_log: {
        Row: {
          account_id: string | null;
          action: string;
          actor_id: string | null;
          actor_scope: string | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: Database['public']['Enums']['entity_type'] | null;
          fields: string[];
          id: number;
          program_client_id: string | null;
          program_name: string | null;
          project_id: string | null;
          subject_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          action: string;
          actor_id?: string | null;
          actor_scope?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: Database['public']['Enums']['entity_type'] | null;
          fields?: string[];
          id?: never;
          program_client_id?: string | null;
          program_name?: string | null;
          project_id?: string | null;
          subject_user_id?: string | null;
        };
        Update: {
          account_id?: string | null;
          action?: string;
          actor_id?: string | null;
          actor_scope?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: Database['public']['Enums']['entity_type'] | null;
          fields?: string[];
          id?: never;
          program_client_id?: string | null;
          program_name?: string | null;
          project_id?: string | null;
          subject_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_audit_log_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'admin_audit_log_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      admin_jobs: {
        Row: {
          author: string;
          created_at: string;
          election_id: string | null;
          end_status: string;
          end_time: string | null;
          heartbeat_at: string;
          id: string;
          input: Json | null;
          job_id: string;
          job_type: string;
          messages: Json | null;
          metadata: Json | null;
          output: Json | null;
          progress: number;
          project_id: string;
          start_time: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          author?: string;
          created_at?: string;
          election_id?: string | null;
          end_status: string;
          end_time?: string | null;
          heartbeat_at?: string;
          id?: string;
          input?: Json | null;
          job_id: string;
          job_type: string;
          messages?: Json | null;
          metadata?: Json | null;
          output?: Json | null;
          progress?: number;
          project_id: string;
          start_time?: string | null;
          updated_at?: string;
        };
        Update: {
          author?: string;
          created_at?: string;
          election_id?: string | null;
          end_status?: string;
          end_time?: string | null;
          heartbeat_at?: string;
          id?: string;
          input?: Json | null;
          job_id?: string;
          job_type?: string;
          messages?: Json | null;
          metadata?: Json | null;
          output?: Json | null;
          progress?: number;
          project_id?: string;
          start_time?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_jobs_election_id_fkey';
            columns: ['election_id'];
            isOneToOne: false;
            referencedRelation: 'elections';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'admin_jobs_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      alliances: {
        Row: {
          color: Json | null;
          confirmed: boolean;
          created_at: string;
          custom_data: Json | null;
          external_id: string;
          id: string;
          image: Json | null;
          info: Json | null;
          name: Json | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alliances_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      app_settings: {
        Row: {
          created_at: string;
          customization: Json | null;
          external_id: string | null;
          id: string;
          project_id: string;
          settings: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customization?: Json | null;
          external_id?: string | null;
          id?: string;
          project_id: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          customization?: Json | null;
          external_id?: string | null;
          id?: string;
          project_id?: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'app_settings_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: true;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      candidates: {
        Row: {
          answers: Json | null;
          color: Json | null;
          confirmed: boolean;
          created_at: string;
          custom_data: Json | null;
          external_id: string;
          first_name: string;
          id: string;
          image: Json | null;
          info: Json | null;
          is_test: boolean;
          last_name: string;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: Json | null;
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          first_name: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          last_name: string;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          answers?: Json | null;
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          first_name?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          last_name?: string;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'candidates_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      constituencies: {
        Row: {
          color: Json | null;
          created_at: string;
          custom_data: Json | null;
          external_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          keywords: Json | null;
          name: Json | null;
          parent_id: string | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          keywords?: Json | null;
          name?: Json | null;
          parent_id?: string | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          keywords?: Json | null;
          name?: Json | null;
          parent_id?: string | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'constituencies_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'constituencies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'constituencies_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      constituency_group_constituencies: {
        Row: {
          constituency_group_id: string;
          constituency_id: string;
        };
        ComputedFields: never;
        Insert: {
          constituency_group_id: string;
          constituency_id: string;
        };
        Update: {
          constituency_group_id?: string;
          constituency_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'constituency_group_constituencies_constituency_group_id_fkey';
            columns: ['constituency_group_id'];
            isOneToOne: false;
            referencedRelation: 'constituency_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'constituency_group_constituencies_constituency_id_fkey';
            columns: ['constituency_id'];
            isOneToOne: false;
            referencedRelation: 'constituencies';
            referencedColumns: ['id'];
          }
        ];
      };
      constituency_groups: {
        Row: {
          color: Json | null;
          created_at: string;
          custom_data: Json | null;
          external_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          name: Json | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'constituency_groups_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      contestant_requests: {
        Row: {
          alliance_id: string | null;
          batch_id: string | null;
          candidate_id: string | null;
          created_at: string;
          created_by: string | null;
          decided_at: string | null;
          decided_by: string | null;
          details: NonNullable<Json>;
          dismissed_at: string | null;
          entity_id: string;
          entity_type: Database['public']['Enums']['entity_type'];
          faction_id: string | null;
          id: string;
          kind: string;
          mailed_at: string | null;
          nomination_id: string | null;
          organization_id: string | null;
          project_id: string;
          reason: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          alliance_id?: string | null;
          batch_id?: string | null;
          candidate_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          details: NonNullable<Json>;
          dismissed_at?: string | null;
          entity_id?: never;
          entity_type?: never;
          faction_id?: string | null;
          id?: string;
          kind: string;
          mailed_at?: string | null;
          nomination_id?: string | null;
          organization_id?: string | null;
          project_id: string;
          reason?: string | null;
          status: string;
          updated_at?: string;
        };
        Update: {
          alliance_id?: string | null;
          batch_id?: string | null;
          candidate_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          details?: NonNullable<Json>;
          dismissed_at?: string | null;
          entity_id?: never;
          entity_type?: never;
          faction_id?: string | null;
          id?: string;
          kind?: string;
          mailed_at?: string | null;
          nomination_id?: string | null;
          organization_id?: string | null;
          project_id?: string;
          reason?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'contestant_requests_alliance_id_fkey';
            columns: ['alliance_id'];
            isOneToOne: false;
            referencedRelation: 'alliances';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contestant_requests_candidate_id_fkey';
            columns: ['candidate_id'];
            isOneToOne: false;
            referencedRelation: 'candidates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contestant_requests_faction_id_fkey';
            columns: ['faction_id'];
            isOneToOne: false;
            referencedRelation: 'factions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contestant_requests_nomination_id_fkey';
            columns: ['nomination_id'];
            isOneToOne: false;
            referencedRelation: 'nominations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contestant_requests_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'contestant_requests_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      election_constituency_groups: {
        Row: {
          constituency_group_id: string;
          election_id: string;
        };
        ComputedFields: never;
        Insert: {
          constituency_group_id: string;
          election_id: string;
        };
        Update: {
          constituency_group_id?: string;
          election_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'election_constituency_groups_constituency_group_id_fkey';
            columns: ['constituency_group_id'];
            isOneToOne: false;
            referencedRelation: 'constituency_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'election_constituency_groups_election_id_fkey';
            columns: ['election_id'];
            isOneToOne: false;
            referencedRelation: 'elections';
            referencedColumns: ['id'];
          }
        ];
      };
      elections: {
        Row: {
          color: Json | null;
          created_at: string;
          current_round: number | null;
          custom_data: Json | null;
          election_date: string | null;
          election_start_date: string | null;
          external_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          multiple_rounds: boolean | null;
          name: Json | null;
          nomination_shape: Database['public']['Enums']['nomination_shape'];
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Json | null;
          created_at?: string;
          current_round?: number | null;
          custom_data?: Json | null;
          election_date?: string | null;
          election_start_date?: string | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          multiple_rounds?: boolean | null;
          name?: Json | null;
          nomination_shape?: Database['public']['Enums']['nomination_shape'];
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Json | null;
          created_at?: string;
          current_round?: number | null;
          custom_data?: Json | null;
          election_date?: string | null;
          election_start_date?: string | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          multiple_rounds?: boolean | null;
          name?: Json | null;
          nomination_shape?: Database['public']['Enums']['nomination_shape'];
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'elections_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      factions: {
        Row: {
          color: Json | null;
          confirmed: boolean;
          created_at: string;
          custom_data: Json | null;
          external_id: string;
          id: string;
          image: Json | null;
          info: Json | null;
          name: Json | null;
          organization_id: string;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          organization_id: string;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          organization_id?: string;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'factions_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'factions_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      feedback: {
        Row: {
          created_at: string;
          date: string;
          description: string | null;
          id: string;
          project_id: string | null;
          rating: number | null;
          url: string | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          date?: string;
          description?: string | null;
          id?: string;
          project_id?: string | null;
          rating?: number | null;
          url?: string | null;
          user_agent?: string | null;
        };
        Update: {
          created_at?: string;
          date?: string;
          description?: string | null;
          id?: string;
          project_id?: string | null;
          rating?: number | null;
          url?: string | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      grants: {
        Row: {
          created_at: string;
          id: string;
          role: Database['public']['Enums']['grant_role_type'];
          scope: Database['public']['Enums']['grant_scope_type'];
          target_id: string | null;
          target_type: Database['public']['Enums']['entity_type'] | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database['public']['Enums']['grant_role_type'];
          scope: Database['public']['Enums']['grant_scope_type'];
          target_id?: string | null;
          target_type?: Database['public']['Enums']['entity_type'] | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database['public']['Enums']['grant_role_type'];
          scope?: Database['public']['Enums']['grant_scope_type'];
          target_id?: string | null;
          target_type?: Database['public']['Enums']['entity_type'] | null;
          user_id?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          claimed_at: string | null;
          claimed_by: string | null;
          code_hash: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          expires_at: string | null;
          id: string;
          pending_email: string | null;
          pending_email_at: string | null;
          project_id: string;
          role: Database['public']['Enums']['grant_role_type'];
          scope: Database['public']['Enums']['grant_scope_type'];
          target_id: string | null;
          target_type: Database['public']['Enums']['entity_type'] | null;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          claimed_by?: string | null;
          code_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string;
          pending_email?: string | null;
          pending_email_at?: string | null;
          project_id: string;
          role: Database['public']['Enums']['grant_role_type'];
          scope: Database['public']['Enums']['grant_scope_type'];
          target_id?: string | null;
          target_type?: Database['public']['Enums']['entity_type'] | null;
        };
        Update: {
          claimed_at?: string | null;
          claimed_by?: string | null;
          code_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string;
          pending_email?: string | null;
          pending_email_at?: string | null;
          project_id?: string;
          role?: Database['public']['Enums']['grant_role_type'];
          scope?: Database['public']['Enums']['grant_scope_type'];
          target_id?: string | null;
          target_type?: Database['public']['Enums']['entity_type'] | null;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      nominations: {
        Row: {
          alliance_id: string | null;
          candidate_id: string | null;
          color: Json | null;
          confirmed: boolean;
          constituency_id: string;
          created_at: string;
          created_by: string | null;
          custom_data: Json | null;
          election_id: string;
          election_round: number | null;
          election_symbol: string | null;
          entity_type: Database['public']['Enums']['entity_type'];
          external_id: string | null;
          faction_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          is_test: boolean;
          name: Json | null;
          organization_id: string | null;
          parent_nomination_id: string | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          alliance_id?: string | null;
          candidate_id?: string | null;
          color?: Json | null;
          confirmed?: boolean;
          constituency_id: string;
          created_at?: string;
          created_by?: string | null;
          custom_data?: Json | null;
          election_id: string;
          election_round?: number | null;
          election_symbol?: string | null;
          entity_type?: never;
          external_id?: string | null;
          faction_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          name?: Json | null;
          organization_id?: string | null;
          parent_nomination_id?: string | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          alliance_id?: string | null;
          candidate_id?: string | null;
          color?: Json | null;
          confirmed?: boolean;
          constituency_id?: string;
          created_at?: string;
          created_by?: string | null;
          custom_data?: Json | null;
          election_id?: string;
          election_round?: number | null;
          election_symbol?: string | null;
          entity_type?: never;
          external_id?: string | null;
          faction_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          name?: Json | null;
          organization_id?: string | null;
          parent_nomination_id?: string | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'nominations_alliance_id_fkey';
            columns: ['alliance_id'];
            isOneToOne: false;
            referencedRelation: 'alliances';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_candidate_id_fkey';
            columns: ['candidate_id'];
            isOneToOne: false;
            referencedRelation: 'candidates';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_constituency_id_fkey';
            columns: ['constituency_id'];
            isOneToOne: false;
            referencedRelation: 'constituencies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_election_id_fkey';
            columns: ['election_id'];
            isOneToOne: false;
            referencedRelation: 'elections';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_faction_id_fkey';
            columns: ['faction_id'];
            isOneToOne: false;
            referencedRelation: 'factions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_parent_nomination_id_fkey';
            columns: ['parent_nomination_id'];
            isOneToOne: false;
            referencedRelation: 'nominations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nominations_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      organizations: {
        Row: {
          answers: Json | null;
          color: Json | null;
          confirmed: boolean;
          created_at: string;
          custom_data: Json | null;
          external_id: string;
          id: string;
          image: Json | null;
          info: Json | null;
          is_test: boolean;
          name: Json | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: Json | null;
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          name?: Json | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          answers?: Json | null;
          color?: Json | null;
          confirmed?: boolean;
          created_at?: string;
          custom_data?: Json | null;
          external_id?: string;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          is_test?: boolean;
          name?: Json | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organizations_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      project_domains: {
        Row: {
          created_at: string;
          host: string;
          is_primary: boolean;
          kind: Database['public']['Enums']['project_domain_kind'];
          project_id: string;
          updated_at: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          host: string;
          is_primary?: boolean;
          kind: Database['public']['Enums']['project_domain_kind'];
          project_id: string;
          updated_at?: string;
          verified_at?: string | null;
        };
        Update: {
          created_at?: string;
          host?: string;
          is_primary?: boolean;
          kind?: Database['public']['Enums']['project_domain_kind'];
          project_id?: string;
          updated_at?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'project_domains_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      projects: {
        Row: {
          account_id: string;
          created_at: string;
          default_locale: string;
          features: string[] | null;
          id: string;
          locales: string[] | null;
          marked_steps: string[];
          name: string;
          open_for_voters: boolean;
          status: Database['public']['Enums']['project_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          default_locale?: string;
          features?: string[] | null;
          id?: string;
          locales?: string[] | null;
          marked_steps?: string[];
          name: string;
          open_for_voters?: boolean;
          status?: Database['public']['Enums']['project_status'];
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          default_locale?: string;
          features?: string[] | null;
          id?: string;
          locales?: string[] | null;
          marked_steps?: string[];
          name?: string;
          open_for_voters?: boolean;
          status?: Database['public']['Enums']['project_status'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          }
        ];
      };
      question_categories: {
        Row: {
          category_type: Database['public']['Enums']['category_type'];
          color: Json | null;
          constituency_ids: Json | null;
          created_at: string;
          custom_data: Json | null;
          draft: boolean;
          election_ids: Json | null;
          election_rounds: Json | null;
          entity_type: Json | null;
          external_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          name: Json | null;
          project_id: string;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_type?: Database['public']['Enums']['category_type'];
          color?: Json | null;
          constituency_ids?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          draft?: boolean;
          election_ids?: Json | null;
          election_rounds?: Json | null;
          entity_type?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Update: {
          category_type?: Database['public']['Enums']['category_type'];
          color?: Json | null;
          constituency_ids?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          draft?: boolean;
          election_ids?: Json | null;
          election_rounds?: Json | null;
          entity_type?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id?: string;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'question_categories_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      questions: {
        Row: {
          allow_open: boolean | null;
          category_id: string;
          choices: Json | null;
          color: Json | null;
          constituency_ids: Json | null;
          created_at: string;
          custom_data: Json | null;
          draft: boolean;
          election_ids: Json | null;
          election_rounds: Json | null;
          entity_type: Json | null;
          external_id: string | null;
          id: string;
          image: Json | null;
          info: Json | null;
          name: Json | null;
          project_id: string;
          required: boolean | null;
          settings: Json | null;
          short_name: Json | null;
          sort_order: number | null;
          subtype: string | null;
          type: Database['public']['Enums']['question_type'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_open?: boolean | null;
          category_id: string;
          choices?: Json | null;
          color?: Json | null;
          constituency_ids?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          draft?: boolean;
          election_ids?: Json | null;
          election_rounds?: Json | null;
          entity_type?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id: string;
          required?: boolean | null;
          settings?: Json | null;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          type: Database['public']['Enums']['question_type'];
          updated_at?: string;
        };
        Update: {
          allow_open?: boolean | null;
          category_id?: string;
          choices?: Json | null;
          color?: Json | null;
          constituency_ids?: Json | null;
          created_at?: string;
          custom_data?: Json | null;
          draft?: boolean;
          election_ids?: Json | null;
          election_rounds?: Json | null;
          entity_type?: Json | null;
          external_id?: string | null;
          id?: string;
          image?: Json | null;
          info?: Json | null;
          name?: Json | null;
          project_id?: string;
          required?: boolean | null;
          settings?: Json | null;
          short_name?: Json | null;
          sort_order?: number | null;
          subtype?: string | null;
          type?: Database['public']['Enums']['question_type'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'questions_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'question_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'questions_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      storage_config: {
        Row: {
          key: string;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          value: string;
        };
        Update: {
          key?: string;
          value?: string;
        };
        Relationships: [];
      };
      support_tickets: {
        Row: {
          category: string;
          client_token: string;
          context: NonNullable<Json>;
          created_at: string;
          entity_id: string | null;
          entity_type: Database['public']['Enums']['entity_type'] | null;
          id: string;
          message: string | null;
          notify_claimed_at: string | null;
          notify_state: string | null;
          project_id: string;
          purged_at: string | null;
          reference: string;
          reply_email: string | null;
          reply_verified: boolean;
          reporter_user_id: string | null;
          resolution_note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
          updated_at: string;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          client_token: string;
          context?: NonNullable<Json>;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: Database['public']['Enums']['entity_type'] | null;
          id?: string;
          message?: string | null;
          notify_claimed_at?: string | null;
          notify_state?: string | null;
          project_id: string;
          purged_at?: string | null;
          reference: string;
          reply_email?: string | null;
          reply_verified?: boolean;
          reporter_user_id?: string | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
          updated_at?: string;
          user_agent?: string | null;
        };
        Update: {
          category?: string;
          client_token?: string;
          context?: NonNullable<Json>;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: Database['public']['Enums']['entity_type'] | null;
          id?: string;
          message?: string | null;
          notify_claimed_at?: string | null;
          notify_state?: string | null;
          project_id?: string;
          purged_at?: string | null;
          reference?: string;
          reply_email?: string | null;
          reply_verified?: boolean;
          reporter_user_id?: string | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
          updated_at?: string;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'support_tickets_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
      terms_of_use_acceptances: {
        Row: {
          accepted_at: string;
          project_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          project_id: string;
          user_id?: string;
        };
        Update: {
          accepted_at?: string;
          project_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'terms_of_use_acceptances_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _bulk_upsert_record: { Args: { p_item: Json; p_project_id: string; p_table_name: string }; Returns: boolean };
      access_caller_take: { Args: { p_address: string; p_project_id: string }; Returns: number };
      access_caller_take_central: { Args: { p_address: string }; Returns: number };
      account_access_mail_settings: { Args: { p_project_id: string }; Returns: Json };
      add_project_subdomain: { Args: { p_project_id: string; p_subdomain: string }; Returns: string };
      admin_account_people: { Args: { p_account_id: string }; Returns: Json };
      admin_accounts: {
        Args: { p_account_id?: string; p_limit?: number; p_offset?: number; p_search?: string };
        Returns: Json;
      };
      admin_add_test_contestants: {
        Args: { p_candidates: Json; p_organizations: Json; p_project_id: string };
        Returns: Json;
      };
      admin_address_change_check: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_new_email: string;
          p_project_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_announcement_start: {
        Args: {
          p_actor: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_ids: string[];
          p_limit: number;
          p_project_id: string;
          p_request_id: string;
        };
        Returns: Json;
      };
      admin_apply_official_list: { Args: { p_changes: Json; p_project_id: string }; Returns: Json };
      admin_audit_record: {
        Args: {
          p_action: string;
          p_actor: string;
          p_details?: Json;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_fields: string[];
          p_project_id: string;
        };
        Returns: undefined;
      };
      admin_contestant_account: {
        Args: {
          p_actor: string;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_history_limit: number;
          p_mask: Json;
          p_project_id: string;
        };
        Returns: Json;
      };
      admin_contestant_ids: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_filters: Json;
          p_mask: Json;
          p_project_id: string;
          p_query: string;
        };
        Returns: string[];
      };
      admin_contestant_page: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_filters: Json;
          p_limit: number;
          p_locale: string;
          p_mask: Json;
          p_offset: number;
          p_project_id: string;
          p_query: string;
        };
        Returns: Json;
      };
      admin_continue_mailing: { Args: { p_mailing_id: string; p_project_id: string }; Returns: undefined };
      admin_create_codes: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_existing: string;
          p_ids: string[];
          p_project_id: string;
        };
        Returns: Json;
      };
      admin_create_contestant: {
        Args: { p_collection: string; p_invitation?: Json; p_nomination?: Json; p_project_id: string; p_values: Json };
        Returns: Json;
      };
      admin_create_invitation: {
        Args: {
          p_email: string;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expires_at?: string;
        };
        Returns: Json;
      };
      admin_create_mailing: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_filters: Json;
          p_ids: string[];
          p_project_id: string;
          p_query: string;
        };
        Returns: string;
      };
      admin_create_preview_link: { Args: { p_days: number; p_name: string; p_project_id: string }; Returns: Json };
      admin_delete_entity: {
        Args: { p_collection: string; p_expected: Json; p_id: string; p_project_id: string };
        Returns: undefined;
      };
      admin_delete_mailing: { Args: { p_mailing_id: string; p_project_id: string }; Returns: undefined };
      admin_delete_nomination: {
        Args: { p_expected_version: string; p_id: string; p_project_id: string };
        Returns: undefined;
      };
      admin_delete_structure_row: {
        Args: { p_collection: string; p_expected: Json; p_id: string; p_project_id: string };
        Returns: undefined;
      };
      admin_delete_support_tickets: { Args: { p_ids: string[]; p_project_id: string }; Returns: number };
      admin_detach_entity_editor: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type']; p_user_id: string };
        Returns: undefined;
      };
      admin_entity_deletion: { Args: { p_collection: string; p_id: string; p_project_id: string }; Returns: Json };
      admin_entity_reach: { Args: { p_project_id: string }; Returns: Json };
      admin_get_mailing: { Args: { p_mailing_id: string; p_project_id: string }; Returns: Json };
      admin_get_nomination_panel: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type']; p_project_id: string };
        Returns: Json;
      };
      admin_identifier_reveal: {
        Args: {
          p_actor: string;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_project_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_import_entities: { Args: { p_data: Json; p_project_id: string; p_versions: Json }; Returns: Json };
      admin_import_project: { Args: { p_data: Json; p_project_id: string; p_versions: Json }; Returns: Json };
      admin_import_questions: { Args: { p_data: Json; p_project_id: string; p_versions: Json }; Returns: Json };
      admin_import_structure: { Args: { p_data: Json; p_project_id: string; p_versions: Json }; Returns: Json };
      admin_invitation_counts: {
        Args: { p_entity_type: Database['public']['Enums']['entity_type']; p_ids: string[]; p_project_id: string };
        Returns: Json;
      };
      admin_invitation_mail_request: { Args: { p_invitation_id: string }; Returns: Json };
      admin_link_request: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_invitation_id: string;
          p_kind: string;
          p_project_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_list_mailings: { Args: { p_limit: number; p_offset: number; p_project_id: string }; Returns: Json };
      admin_list_preview_links: { Args: { p_project_id: string }; Returns: Json };
      admin_mailing_audience: { Args: { p_mailing_id: string; p_mask: Json; p_project_id: string }; Returns: Json };
      admin_mailing_start: {
        Args: {
          p_actor: string;
          p_digest: string;
          p_expected_version: string;
          p_incomplete: string[];
          p_limit: number;
          p_mailing_id: string;
          p_mask: Json;
          p_project_id: string;
        };
        Returns: Json;
      };
      admin_match_identifiers: {
        Args: { p_election_id?: string; p_kind: string; p_project_id: string; p_values: string[] };
        Returns: Json;
      };
      admin_nomination_actions: { Args: { p_actions: Json; p_project_id: string }; Returns: Json };
      admin_official_list_data: { Args: { p_election_id?: string; p_project_id: string }; Returns: Json };
      admin_pending_tasks: {
        Args: {
          p_election_id: string;
          p_kind: string;
          p_limit: number;
          p_offset: number;
          p_project_id: string;
          p_search: string;
        };
        Returns: Json;
      };
      admin_pending_tasks_across: {
        Args: { p_kind: string; p_limit: number; p_offset: number; p_project_ids: string[]; p_search: string };
        Returns: Json;
      };
      admin_project_history: { Args: { p_limit?: number; p_offset?: number; p_project_id: string }; Returns: Json };
      admin_project_host: { Args: { p_project_id: string }; Returns: string };
      admin_project_news: { Args: { p_limit?: number; p_offset?: number }; Returns: Json };
      admin_project_people: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_project_id: string;
          p_scope?: Database['public']['Enums']['grant_scope_type'];
        };
        Returns: Json;
      };
      admin_projects: {
        Args: {
          p_account_id?: string;
          p_limit?: number;
          p_offset?: number;
          p_project_id?: string;
          p_search?: string;
          p_status?: Database['public']['Enums']['project_status'];
        };
        Returns: Json;
      };
      admin_question_answer_counts: {
        Args: { p_project_id: string };
        Returns: {
          candidate_count: number;
          organization_count: number;
          question_id: string;
        }[];
      };
      admin_question_answers_fit: {
        Args: { p_project_id: string; p_questions: Json };
        Returns: {
          external_id: string;
          fits: boolean;
        }[];
      };
      admin_recovery_link_release: { Args: { p_email: string }; Returns: undefined };
      admin_recovery_link_request: { Args: { p_email: string }; Returns: Json };
      admin_remove_preview_link: { Args: { p_link_id: string; p_project_id: string }; Returns: boolean };
      admin_remove_test_contestants: { Args: { p_project_id: string }; Returns: number };
      admin_reorder_questions: {
        Args: { p_moved?: Json; p_order: Json; p_order_keys: Json; p_project_id: string };
        Returns: undefined;
      };
      admin_replace_invitation: {
        Args: {
          p_email?: string;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expires_at?: string;
          p_invitation_id: string;
          p_project_id: string;
        };
        Returns: Json;
      };
      admin_request_notice_claim: {
        Args: { p_actor: string; p_batch_id: string; p_limit: number; p_project_id: string };
        Returns: Json;
      };
      admin_resolve_support_tickets: {
        Args: { p_items: Json; p_note: string; p_project_id: string; p_status: string };
        Returns: Json;
      };
      admin_revoke_grant: { Args: { p_grant_id: string; p_project_id: string }; Returns: undefined };
      admin_save_app_settings: {
        Args: { p_changes: Json; p_expected: Json; p_project_id: string };
        Returns: undefined;
      };
      admin_save_entity: {
        Args: { p_collection: string; p_expected_version?: string; p_id: string; p_project_id: string; p_values: Json };
        Returns: Json;
      };
      admin_save_mailing: {
        Args: { p_expected_version: string; p_mailing_id: string; p_project_id: string; p_templates: Json };
        Returns: string;
      };
      admin_save_nomination: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expected_version?: string;
          p_id?: string;
          p_nomination: Json;
          p_project_id: string;
        };
        Returns: Json;
      };
      admin_save_project_settings: {
        Args: { p_changes: Json; p_expected: Json; p_project_id: string };
        Returns: undefined;
      };
      admin_save_questions: { Args: { p_project_id: string; p_questions: Json }; Returns: Json };
      admin_save_settings: {
        Args: {
          p_app_changes: Json;
          p_app_expected: Json;
          p_project_changes: Json;
          p_project_expected: Json;
          p_project_id: string;
        };
        Returns: undefined;
      };
      admin_save_structure_row: {
        Args: { p_collection: string; p_expected_version?: string; p_id: string; p_project_id: string; p_values: Json };
        Returns: Json;
      };
      admin_save_text_overrides: {
        Args: { p_changes: Json; p_expected: Json; p_project_id: string };
        Returns: undefined;
      };
      admin_stop_mailing: { Args: { p_mailing_id: string; p_project_id: string }; Returns: undefined };
      admin_structure_deletion: { Args: { p_collection: string; p_id: string; p_project_id: string }; Returns: Json };
      admin_support_tickets: {
        Args: {
          p_category: string;
          p_limit: number;
          p_offset: number;
          p_project_id: string;
          p_search: string;
          p_status: string;
        };
        Returns: Json;
      };
      admin_support_tickets_across: {
        Args: {
          p_category: string;
          p_limit: number;
          p_offset: number;
          p_project_ids: string[];
          p_search: string;
          p_status: string;
        };
        Returns: Json;
      };
      allow_program: {
        Args: { p_can_change: boolean; p_client_id: string; p_project_ids: string[] };
        Returns: undefined;
      };
      apply_program_preview: { Args: { p_preview_id: string; p_project_id: string }; Returns: Json };
      bulk_delete: { Args: { p_data: Json }; Returns: Json };
      bulk_import: { Args: { p_data: Json }; Returns: Json };
      claim_admin_invitations: { Args: Record<PropertyKey, never>; Returns: Json };
      claim_invitations: { Args: { p_project_id: string }; Returns: Json };
      count_mail: { Args: { p_mail: string; p_project_id: string; p_sent: boolean }; Returns: undefined };
      count_program_call: { Args: Record<PropertyKey, never>; Returns: boolean };
      create_account: { Args: { p_allowed_features?: string[]; p_limits?: Json; p_name: string }; Returns: string };
      create_invitations: {
        Args: { p_confirm_entity: boolean; p_invitations: Json; p_project_id: string };
        Returns: Json;
      };
      create_project: {
        Args: {
          p_account_id: string;
          p_default_locale: string;
          p_locales?: string[];
          p_name: string;
          p_subdomain?: string;
        };
        Returns: string;
      };
      create_test_data: { Args: Record<PropertyKey, never>; Returns: undefined };
      custom_access_token_hook: { Args: { p_event: Json }; Returns: Json };
      delete_account_invitation: { Args: { p_account_id: string; p_invitation_id: string }; Returns: undefined };
      delete_own_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      delete_plan: { Args: { p_key: string }; Returns: undefined };
      delete_storage_object: { Args: { p_bucket: string; p_file_path: string }; Returns: undefined };
      dismiss_contestant_notice: { Args: { p_project_id: string; p_request_id: string }; Returns: undefined };
      effective_contestant_editing: { Args: { p_project_id: string }; Returns: string };
      effective_selection_bounds: {
        Args: { p_choices: Json; p_custom_data: Json; p_default_max: number; p_default_min: number };
        Returns: Record<string, unknown>;
      };
      email_confirmation_release: { Args: { p_email: string }; Returns: undefined };
      email_confirmation_request: {
        Args: { p_email: string; p_project_id: string; p_user_id: string };
        Returns: boolean;
      };
      email_invitation_hold: { Args: { p_email: string; p_project_id: string }; Returns: string };
      fail_stale_admin_jobs: { Args: { p_project_id: string }; Returns: number };
      file_support_ticket: {
        Args: {
          p_category: string;
          p_client_token: string;
          p_context: Json;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_fill_ms: number;
          p_message: string;
          p_project_id: string;
          p_reply_email: string;
          p_trap: string;
          p_user_agent: string;
        };
        Returns: Json;
      };
      get_caller_account_state: { Args: Record<PropertyKey, never>; Returns: Json };
      get_caller_second_factor: { Args: Record<PropertyKey, never>; Returns: Json };
      get_entity_basic_data: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type'] };
        Returns: Json;
      };
      get_entity_nominations: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type']; p_project_id: string };
        Returns: Json;
      };
      get_entity_notices: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type']; p_project_id: string };
        Returns: Json;
      };
      get_entity_user_data: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type']; p_project_id: string };
        Returns: {
          answers: Json;
          color: Json;
          confirmed: boolean;
          custom_data: Json;
          first_name: string;
          id: string;
          image: Json;
          info: Json;
          last_name: string;
          name: Json;
          project_id: string;
          short_name: Json;
          sort_order: number;
          subtype: string;
          updated_at: string;
        }[];
      };
      get_localized: { Args: { p_default_locale?: string; p_locale: string; p_val: Json }; Returns: string };
      get_nomination_parent_options: {
        Args: {
          p_contests: Json;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_project_id: string;
        };
        Returns: Json;
      };
      get_nominations: {
        Args: {
          p_constituency_id?: string;
          p_election_id?: string;
          p_election_round?: number;
          p_include_unconfirmed?: boolean;
          p_project_id: string;
        };
        Returns: {
          alliance_id: string;
          candidate_id: string;
          color: Json;
          constituency_id: string;
          custom_data: Json;
          election_id: string;
          election_round: number;
          election_symbol: string;
          entity_answers: Json;
          entity_color: Json;
          entity_custom_data: Json;
          entity_first_name: string;
          entity_id: string;
          entity_image: Json;
          entity_info: Json;
          entity_last_name: string;
          entity_name: Json;
          entity_short_name: Json;
          entity_sort_order: number;
          entity_subtype: string;
          entity_type: Database['public']['Enums']['entity_type'];
          faction_id: string;
          id: string;
          image: Json;
          info: Json;
          name: Json;
          organization_id: string;
          parent_nomination_id: string;
          short_name: Json;
          sort_order: number;
          subtype: string;
        }[];
      };
      get_public_app_settings: { Args: { p_project_id: string }; Returns: Json };
      get_questions: {
        Args: { p_constituency_id?: string; p_election_id?: string; p_election_round?: number; p_project_id: string };
        Returns: Json;
      };
      get_user_entities: { Args: { p_project_id: string }; Returns: Json };
      get_user_project_grants: { Args: { p_project_id: string }; Returns: Json };
      get_user_projects: { Args: Record<PropertyKey, never>; Returns: Json };
      grant_role_permissions: {
        Args: {
          p_role: Database['public']['Enums']['grant_role_type'];
          p_scope: Database['public']['Enums']['grant_scope_type'];
          p_target_type: Database['public']['Enums']['entity_type'];
        };
        Returns: Database['public']['Enums']['grant_permission'][];
      };
      identity_account_find: { Args: { p_match_value: string; p_placeholder_email: string }; Returns: Json };
      identity_entity_find_or_create: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_first_name: string;
          p_identity_metadata: Json;
          p_last_name: string;
          p_project_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      identity_identifiers_store: {
        Args: { p_identifiers: Json; p_match_value: string; p_user_id: string };
        Returns: undefined;
      };
      identity_provider_entity_types: { Args: { p_project_id: string }; Returns: string[] };
      invitation_code_claimant_email: { Args: { p_code: string; p_project_id: string }; Returns: string };
      invitation_code_status: { Args: { p_code: string; p_project_id: string }; Returns: string };
      invitation_link_release: { Args: { p_code?: string; p_email: string; p_project_id: string }; Returns: undefined };
      invitation_link_request: { Args: { p_code?: string; p_email?: string; p_project_id: string }; Returns: string };
      invitation_link_witness: { Args: { p_id: string; p_outcome?: string }; Returns: string };
      invitation_link_witness_open: { Args: Record<PropertyKey, never>; Returns: string };
      invite_account_admin: { Args: { p_account_id: string; p_email: string }; Returns: string };
      is_image: { Args: { p_val: Json }; Returns: boolean };
      is_localized_string: { Args: { p_val: Json }; Returns: boolean };
      is_valid_choice_id: { Args: { p_valid_choices: Json; p_value: Json }; Returns: boolean };
      jsonb_recursive_merge: { Args: { p_base: Json; p_patch: Json }; Returns: Json };
      limit_notice_claim: { Args: { p_project_id: string }; Returns: Json };
      limit_notice_failed: { Args: { p_project_id: string }; Returns: undefined };
      limit_notice_sent: { Args: { p_project_id: string }; Returns: undefined };
      list_allowed_programs: { Args: Record<PropertyKey, never>; Returns: Json };
      list_program_projects: { Args: Record<PropertyKey, never>; Returns: Json };
      list_question_ai_drafts: { Args: { p_project_id: string }; Returns: Json };
      mail_allowance: { Args: { p_limit: number; p_project_id: string }; Returns: Json };
      mail_allowance_left: { Args: { p_limit: number; p_project_id: string }; Returns: number };
      mail_allowance_take: {
        Args: { p_limit: number; p_mailing_id?: string; p_mails: number; p_project_id: string };
        Returns: boolean;
      };
      mailing_claim: { Args: { p_limit: number; p_mailing_id: string }; Returns: Json };
      mailing_record: { Args: { p_continue: boolean; p_mailing_id: string; p_outcomes: Json }; Returns: undefined };
      mark_project_step: { Args: { p_done: boolean; p_project_id: string; p_step: string }; Returns: undefined };
      merge_jsonb_column: {
        Args: {
          p_column_name: string;
          p_partial_data: Json;
          p_replaced_paths?: string[];
          p_row_id: string;
          p_table_name: string;
        };
        Returns: undefined;
      };
      nomination_requests_parent: { Args: { p_custom_data: Json }; Returns: boolean };
      nomination_shape_rule: {
        Args: {
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_shape: Database['public']['Enums']['nomination_shape'];
        };
        Returns: Database['public']['Enums']['nomination_admission'];
      };
      open_preview_link: { Args: { p_secret: string }; Returns: Json };
      plans: { Args: Record<PropertyKey, never>; Returns: Json };
      previewed_project: { Args: Record<PropertyKey, never>; Returns: string };
      project_admin_contact: { Args: { p_project_id: string }; Returns: Json };
      project_allowed_features: { Args: { p_project_id: string }; Returns: string[] };
      project_default_locale: { Args: { p_project_id: string }; Returns: string };
      project_entitlements: { Args: { p_project_id: string }; Returns: Json };
      project_features: { Args: { p_project_id: string }; Returns: string[] };
      project_for_host: { Args: { p_host: string }; Returns: string };
      project_locale_settings: { Args: { p_project_id: string }; Returns: Json };
      project_open_for_voters: { Args: { p_project_id: string }; Returns: boolean };
      project_open_to_public: { Args: { p_project_id: string }; Returns: boolean };
      project_primary_host: { Args: { p_project_id: string }; Returns: string };
      project_template: { Args: { p_project_id: string }; Returns: Json };
      project_templates: { Args: Record<PropertyKey, never>; Returns: Json };
      publish_project_template: {
        Args: { p_content: Json; p_description: string; p_project_id: string; p_version: number };
        Returns: undefined;
      };
      purge_support_tickets: { Args: Record<PropertyKey, never>; Returns: number };
      recovery_link_request: { Args: { p_email: string; p_project_id: string }; Returns: Json };
      referenced_storage_fields: {
        Args: { p_row: Json };
        Returns: {
          field: string;
          path: string;
        }[];
      };
      referenced_storage_paths: { Args: { p_row: Json }; Returns: string[] };
      remove_allowed_program: { Args: { p_client_id: string }; Returns: undefined };
      request_entity_name_change: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_names: Json;
          p_project_id: string;
        };
        Returns: Json;
      };
      request_upload_slot: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_extension: string;
          p_field: string;
        };
        Returns: Json;
      };
      reset_role: { Args: Record<PropertyKey, never>; Returns: undefined };
      resolve_external_ref: { Args: { p_project_id: string; p_ref: Json; p_target_table: string }; Returns: string };
      resolve_question_ai_drafts: {
        Args: {
          p_decision: string;
          p_expected_version: string;
          p_list: string;
          p_locale: string;
          p_question_id: string;
        };
        Returns: undefined;
      };
      resume_account: { Args: { p_account_id: string; p_reason: string }; Returns: undefined };
      resume_project: { Args: { p_project_id: string; p_reason: string }; Returns: undefined };
      revoke_account_admin: { Args: { p_account_id: string; p_grant_id: string }; Returns: undefined };
      run_retention: { Args: Record<PropertyKey, never>; Returns: Json };
      save_plan: {
        Args: { p_features: string[]; p_is_default: boolean; p_key: string; p_limits: Json; p_name: string };
        Returns: undefined;
      };
      save_program_preview: { Args: { p_arguments: Json; p_change: string; p_project_id: string }; Returns: Json };
      save_question_ai_drafts: {
        Args: { p_drafts: Json; p_locale: string; p_question_id: string };
        Returns: undefined;
      };
      send_email_hook: { Args: { event: Json }; Returns: Json };
      set_account_limits: {
        Args: { p_account_id: string; p_allowed_features: string[]; p_limits: Json };
        Returns: undefined;
      };
      set_admin_contact_opt_in: { Args: { p_opt_in: boolean; p_project_id: string }; Returns: undefined };
      set_entity_nominations: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expected_versions: Json;
          p_nominations: Json;
        };
        Returns: Json;
      };
      set_project_extras: {
        Args: { p_features: string[]; p_key: string; p_limits: Json; p_project_id: string };
        Returns: undefined;
      };
      set_project_features: { Args: { p_features: string[]; p_project_id: string }; Returns: undefined };
      set_project_locales: {
        Args: { p_default_locale: string; p_locales: string[]; p_project_id: string };
        Returns: undefined;
      };
      set_project_plan: { Args: { p_plan_key: string; p_project_id: string }; Returns: undefined };
      set_project_status: {
        Args: { p_project_id: string; p_status: Database['public']['Enums']['project_status'] };
        Returns: undefined;
      };
      set_test_grants: { Args: { p_user_id: string }; Returns: undefined };
      set_test_retired_claim: { Args: { p_user_id: string; p_user_roles: Json }; Returns: undefined };
      set_test_user: { Args: { p_role: string; p_user_grants?: Json; p_user_id?: string }; Returns: undefined };
      set_up_account: {
        Args: {
          p_account_admin_email?: string;
          p_account_name: string;
          p_admin_email?: string;
          p_allowed_features?: string[];
          p_default_locale: string;
          p_key: string;
          p_limits?: Json;
          p_locales?: string[];
          p_project_name: string;
          p_subdomain?: string;
        };
        Returns: Json;
      };
      start_voter_session: { Args: { p_project_id: string }; Returns: boolean };
      storage_has_room: { Args: { p_bytes: number; p_project: string }; Returns: boolean };
      storage_path_can: {
        Args: {
          p_id: string;
          p_project: string;
          p_scope: Database['public']['Enums']['grant_scope_type'];
          p_type: string;
          p_verb: Database['public']['Enums']['storage_verb'];
        };
        Returns: boolean;
      };
      storage_path_is_public: { Args: { p_id: string; p_project: string; p_type: string }; Returns: boolean };
      subdomain_availability: { Args: { p_account_id: string; p_subdomain: string }; Returns: string };
      support_ticket_claim_notification: { Args: { p_ticket_id: string }; Returns: Json };
      support_ticket_notification_failed: { Args: { p_ticket_id: string }; Returns: undefined };
      support_ticket_notification_sent: { Args: { p_ticket_id: string }; Returns: undefined };
      suspend_account: {
        Args: { p_account_id: string; p_reason: string; p_spare_protected?: boolean };
        Returns: undefined;
      };
      suspend_project: { Args: { p_project_id: string; p_reason: string }; Returns: undefined };
      test_backdate_version: { Args: { p_ids: string[]; p_table: string }; Returns: undefined };
      test_create_user: {
        Args: { p_app_meta?: Json; p_confirmed?: boolean; p_email: string; p_id: string; p_user_meta?: Json };
        Returns: undefined;
      };
      test_entity_version: {
        Args: { p_entity_id: string; p_entity_type: Database['public']['Enums']['entity_type'] };
        Returns: string;
      };
      test_grants_claim: { Args: { p_user_id: string }; Returns: Json };
      test_id: { Args: { entity_name: string }; Returns: string };
      test_identity_registrations: {
        Args: { p_user_ids: string[] };
        Returns: {
          entity_id: string;
          entity_type: Database['public']['Enums']['entity_type'];
        }[];
      };
      test_rls_digest: {
        Args: Record<PropertyKey, never>;
        Returns: {
          digest: string;
          tbl: string;
        }[];
      };
      test_seed_fixture_grants: { Args: Record<PropertyKey, never>; Returns: number };
      test_seed_identity_grants: { Args: { p_user_name: string }; Returns: number };
      test_set_aal: { Args: { p_aal: string }; Returns: undefined };
      test_sqlstate_as: { Args: { p_sql: string; p_user: string }; Returns: string };
      test_upload_slot: {
        Args: { p_field?: string; p_max_bytes?: number; p_path: string; p_user_name: string };
        Returns: undefined;
      };
      test_user_grants: { Args: { user_name: string }; Returns: Json };
      test_user_id: { Args: { user_name: string }; Returns: string };
      update_entity_properties: {
        Args: {
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expected_version: string;
          p_properties: Json;
        };
        Returns: Json;
      };
      upsert_answers: {
        Args: {
          p_answers: Json;
          p_entity_id: string;
          p_entity_type: Database['public']['Enums']['entity_type'];
          p_expected_version: string;
          p_overwrite?: boolean;
        };
        Returns: Json;
      };
      user_can: {
        Args: {
          p_permission: Database['public']['Enums']['grant_permission'];
          p_scope: Database['public']['Enums']['grant_scope_type'];
          p_target_id: string;
          p_target_type?: Database['public']['Enums']['entity_type'];
        };
        Returns: boolean;
      };
      user_has_account_grant: { Args: { p_account_id: string }; Returns: boolean };
      validate_answer_value: {
        Args: {
          p_answer_val: Json;
          p_custom_data?: Json;
          p_q_type: Database['public']['Enums']['question_type'];
          p_valid_choices?: Json;
        };
        Returns: undefined;
      };
      validate_image: { Args: { p_val: Json }; Returns: undefined };
      withdraw_project_template: { Args: { p_project_id: string }; Returns: undefined };
    };
    Enums: {
      category_type: 'info' | 'opinion';
      entity_type: 'candidate' | 'organization' | 'faction' | 'alliance';
      grant_permission:
        | 'feedback.read'
        | 'feedback.manage'
        | 'account.edit_settings'
        | 'account.manage_projects'
        | 'account.manage_admins'
        | 'project.manage_editors'
        | 'project.edit_project_settings'
        | 'project.edit_app_settings'
        | 'project.edit_structure'
        | 'project.edit_questions'
        | 'project.read_structure'
        | 'project.edit_entities'
        | 'project.edit_nominations'
        | 'project.read_entities'
        | 'entity.edit_answers'
        | 'entity.read_answers'
        | 'entity.edit_immutable'
        | 'entity.invite_children'
        | 'entity.confirm'
        | 'nomination.edit'
        | 'nomination.read'
        | 'nomination.confirm'
        | 'nomination.create_parent';
      grant_role_type: 'admin' | 'editor';
      grant_scope_type: 'global' | 'account' | 'project' | 'entity';
      identity_identifier_kind: 'identity_code' | 'birth_date' | 'other';
      nomination_admission: 'admitted' | 'parent_required' | 'refused';
      nomination_shape:
        'organization_only' | 'candidate_only' | 'organization_list' | 'organization_list_and_independents';
      project_domain_kind: 'subdomain' | 'custom';
      project_status: 'active' | 'suspended' | 'archived';
      question_type:
        | 'text'
        | 'number'
        | 'boolean'
        | 'image'
        | 'date'
        | 'multipleText'
        | 'singleChoiceOrdinal'
        | 'singleChoiceCategorical'
        | 'multipleChoiceCategorical'
        | 'preferenceOrder';
      storage_verb: 'read' | 'write';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      category_type: ['info', 'opinion'],
      entity_type: ['candidate', 'organization', 'faction', 'alliance'],
      grant_permission: [
        'feedback.read',
        'feedback.manage',
        'account.edit_settings',
        'account.manage_projects',
        'account.manage_admins',
        'project.manage_editors',
        'project.edit_project_settings',
        'project.edit_app_settings',
        'project.edit_structure',
        'project.edit_questions',
        'project.read_structure',
        'project.edit_entities',
        'project.edit_nominations',
        'project.read_entities',
        'entity.edit_answers',
        'entity.read_answers',
        'entity.edit_immutable',
        'entity.invite_children',
        'entity.confirm',
        'nomination.edit',
        'nomination.read',
        'nomination.confirm',
        'nomination.create_parent'
      ],
      grant_role_type: ['admin', 'editor'],
      grant_scope_type: ['global', 'account', 'project', 'entity'],
      identity_identifier_kind: ['identity_code', 'birth_date', 'other'],
      nomination_admission: ['admitted', 'parent_required', 'refused'],
      nomination_shape: [
        'organization_only',
        'candidate_only',
        'organization_list',
        'organization_list_and_independents'
      ],
      project_domain_kind: ['subdomain', 'custom'],
      project_status: ['active', 'suspended', 'archived'],
      question_type: [
        'text',
        'number',
        'boolean',
        'image',
        'date',
        'multipleText',
        'singleChoiceOrdinal',
        'singleChoiceCategorical',
        'multipleChoiceCategorical',
        'preferenceOrder'
      ],
      storage_verb: ['read', 'write']
    }
  }
} as const;
