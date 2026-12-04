
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "committees": {
                  Row: {
                    "color": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"short_name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"short_name": string,"slug": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"short_name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"edition_committees": {
                  Row: {
                    "committee_id": string,"edition_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"edition_id": string
                  }
                  Update: {
                    "committee_id"?: string,"edition_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "edition_committees_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "edition_committees_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    }
                  ]
                },"editions": {
                  Row: {
                    "created_at": string,"ends_on": string | null,"id": string,"is_active": boolean,"name": string,"starts_on": string | null,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"starts_on"?: string | null,"year": number
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"starts_on"?: string | null,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invites": {
                  Row: {
                    "accepted_at": string | null,"committee_id": string,"created_at": string,"edition_id": string,"email": string,"expires_at": string,"full_name": string | null,"id": string,"invited_by": string | null,"last_sent_at": string | null,"revoked_at": string | null,"revoked_by": string | null,"role": Database["public"]['Enums']["member_role"],"send_count": number,"team_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"committee_id": string,"created_at"?: string,"edition_id": string,"email": string,"expires_at"?: string,"full_name"?: string | null,"id"?: string,"invited_by"?: string | null,"last_sent_at"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"send_count"?: number,"team_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"committee_id"?: string,"created_at"?: string,"edition_id"?: string,"email"?: string,"expires_at"?: string,"full_name"?: string | null,"id"?: string,"invited_by"?: string | null,"last_sent_at"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"send_count"?: number,"team_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invites_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "invites_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invites_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invites_team_id_edition_id_committee_id_fkey"
      columns: ["team_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"member_equipment": {
                  Row: {
                    "availability": string,"category": string,"created_at": string,"id": string,"name": string,"notes": string | null,"ownership": string,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: string,"category": string,"created_at"?: string,"id"?: string,"name": string,"notes"?: string | null,"ownership"?: string,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "availability"?: string,"category"?: string,"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"ownership"?: string,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_equipment_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"member_skills": {
                  Row: {
                    "available": boolean,"is_learning": boolean,"is_preferred": boolean,"proficiency": number | null,"profile_id": string,"skill_id": string,"updated_at": string,"verified_at": string | null,"verified_by": string | null,"wants_to_learn": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "available"?: boolean,"is_learning"?: boolean,"is_preferred"?: boolean,"proficiency"?: number | null,"profile_id": string,"skill_id": string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null,"wants_to_learn"?: boolean
                  }
                  Update: {
                    "available"?: boolean,"is_learning"?: boolean,"is_preferred"?: boolean,"proficiency"?: number | null,"profile_id"?: string,"skill_id"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null,"wants_to_learn"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_skills_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_skills_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "committee_id": string,"created_at": string,"edition_id": string,"id": string,"joined_on": string,"profile_id": string,"role": Database["public"]['Enums']["member_role"],"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"edition_id": string,"id"?: string,"joined_on"?: string,"profile_id": string,"role"?: Database["public"]['Enums']["member_role"],"status"?: string
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"edition_id"?: string,"id"?: string,"joined_on"?: string,"profile_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "memberships_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolio_items": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"platform": string,"profile_id": string,"storage_path": string | null,"title": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"platform"?: string,"profile_id": string,"storage_path"?: string | null,"title"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"platform"?: string,"profile_id"?: string,"storage_path"?: string | null,"title"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_items_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_private": {
                  Row: {
                    "date_of_birth": string | null,"dietary": string | null,"emergency_name": string | null,"emergency_phone": string | null,"phone": string | null,"profile_id": string,"updated_at": string,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "date_of_birth"?: string | null,"dietary"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"phone"?: string | null,"profile_id": string,"updated_at"?: string,"whatsapp"?: string | null
                  }
                  Update: {
                    "date_of_birth"?: string | null,"dietary"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"phone"?: string | null,"profile_id"?: string,"updated_at"?: string,"whatsapp"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"created_at": string,"department": string | null,"email": string,"full_name": string | null,"id": string,"is_super_admin": boolean,"links": NonNullable<Json>,"onboarded_at": string | null,"section": string | null,"tshirt_size": string | null,"updated_at": string,"usn": string | null,"work_preferences": (string)[],"year_of_study": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"department"?: string | null,"email": string,"full_name"?: string | null,"id": string,"is_super_admin"?: boolean,"links"?: NonNullable<Json>,"onboarded_at"?: string | null,"section"?: string | null,"tshirt_size"?: string | null,"updated_at"?: string,"usn"?: string | null,"work_preferences"?: (string)[],"year_of_study"?: number | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string,"full_name"?: string | null,"id"?: string,"is_super_admin"?: boolean,"links"?: NonNullable<Json>,"onboarded_at"?: string | null,"section"?: string | null,"tshirt_size"?: string | null,"updated_at"?: string,"usn"?: string | null,"work_preferences"?: (string)[],"year_of_study"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"skill_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["skill_kind"],"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["skill_kind"],"name": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["skill_kind"],"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"skill_committees": {
                  Row: {
                    "committee_id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"skill_id": string
                  }
                  Update: {
                    "committee_id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skill_committees_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_committees_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"skill_suggestions": {
                  Row: {
                    "category_id": string | null,"committee_id": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["skill_kind"],"name": string,"note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"skill_id": string | null,"status": string,"suggested_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"committee_id"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["skill_kind"],"name": string,"note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"skill_id"?: string | null,"status"?: string,"suggested_by"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"committee_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["skill_kind"],"name"?: string,"note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"skill_id"?: string | null,"status"?: string,"suggested_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skill_suggestions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "skill_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_suggestions_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_suggestions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_suggestions_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skill_suggestions_suggested_by_fkey"
      columns: ["suggested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"skills": {
                  Row: {
                    "aliases": (string)[],"category_id": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"category_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "aliases"?: (string)[],"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skills_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "skill_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "skills_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "added_at": string,"committee_id": string,"edition_id": string,"membership_id": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"committee_id": string,"edition_id": string,"membership_id": string,"team_id": string
                  }
                  Update: {
                    "added_at"?: string,"committee_id"?: string,"edition_id"?: string,"membership_id"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "team_members_team_id_edition_id_committee_id_fkey"
      columns: ["team_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "committee_id": string,"created_at": string,"description": string | null,"edition_id": string,"id": string,"is_active": boolean,"lead_membership_id": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"description"?: string | null,"edition_id": string,"id"?: string,"is_active"?: boolean,"lead_membership_id"?: string | null,"name": string
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"description"?: string | null,"edition_id"?: string,"id"?: string,"is_active"?: boolean,"lead_membership_id"?: string | null,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "teams_lead_membership_fkey"
      columns: ["lead_membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_my_invites":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"active_edition_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"can_grant_role":
{ Args: { "p_committee": string,"p_edition": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: boolean
                           },
"can_manage_skills":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_see_private":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"can_verify_skills":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"has_role_at_least":
{ Args: { "p_committee": string,"p_edition"?: string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: boolean
                           },
"is_edition_member":
{ Args: { "p_edition"?: string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"leads_team":
{ Args: { "p_team": string }; Returns: boolean
                           },
"my_role":
{ Args: { "p_committee": string,"p_edition"?: string }; Returns: Database["public"]['Enums']["member_role"]
                           },
"profile_visible":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"set_skill_verified":
{ Args: { "p_profile": string,"p_skill": string,"p_verified": boolean }; Returns: undefined
                           }
          }
          Enums: {
            "member_role": "member"|"team_leader"|"coordinator"|"head","skill_kind": "skill"|"software"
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
  "public": {
          Enums: {
            "member_role": ["member", "team_leader", "coordinator", "head"],"skill_kind": ["skill", "software"]
          }
        }
} as const
