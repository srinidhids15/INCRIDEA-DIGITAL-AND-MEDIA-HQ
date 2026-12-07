
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "asset_categories": {
                  Row: {
                    "created_at": string,"group_name": string,"id": string,"is_active": boolean,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_name": string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"group_name"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"asset_collections": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"edition_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"edition_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"edition_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_collections_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_collections_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_links": {
                  Row: {
                    "added_by": string | null,"asset_id": string,"collection_id": string | null,"created_at": string,"edition_id": string,"event_id": string | null,"id": string,"project_id": string | null,"task_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"asset_id": string,"collection_id"?: string | null,"created_at"?: string,"edition_id": string,"event_id"?: string | null,"id"?: string,"project_id"?: string | null,"task_id"?: string | null
                  }
                  Update: {
                    "added_by"?: string | null,"asset_id"?: string,"collection_id"?: string | null,"created_at"?: string,"edition_id"?: string,"event_id"?: string | null,"id"?: string,"project_id"?: string | null,"task_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_links_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_links_asset_id_edition_id_fkey"
      columns: ["asset_id","edition_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "asset_links_collection_id_edition_id_fkey"
      columns: ["collection_id","edition_id"]
isOneToOne: false
      referencedRelation: "asset_collections"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "asset_links_event_id_edition_id_fkey"
      columns: ["event_id","edition_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "asset_links_project_id_edition_id_fkey"
      columns: ["project_id","edition_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "asset_links_task_id_edition_id_fkey"
      columns: ["task_id","edition_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"asset_versions": {
                  Row: {
                    "asset_id": string,"created_at": string,"file_name": string | null,"id": string,"kind": string,"mime_type": string | null,"note": string | null,"size_bytes": number | null,"storage_path": string | null,"submission_id": string | null,"task_id": string | null,"uploaded_by": string,"url": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"created_at"?: string,"file_name"?: string | null,"id"?: string,"kind": string,"mime_type"?: string | null,"note"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"submission_id"?: string | null,"task_id"?: string | null,"uploaded_by"?: string,"url"?: string | null,"version"?: number
                  }
                  Update: {
                    "asset_id"?: string,"created_at"?: string,"file_name"?: string | null,"id"?: string,"kind"?: string,"mime_type"?: string | null,"note"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"submission_id"?: string | null,"task_id"?: string | null,"uploaded_by"?: string,"url"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_versions_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_versions_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "task_submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_versions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_versions_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "category_id": string | null,"clearance": string,"committee_id": string,"created_at": string,"created_by": string | null,"current_version": number,"description": string | null,"edition_id": string,"file_kind": string | null,"file_name": string | null,"id": string,"mime_type": string | null,"name": string,"status": string,"status_before_archive": string | null,"storage_path": string | null,"tags": (string)[],"task_id": string | null,"updated_at": string,"url": string | null,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"clearance"?: string,"committee_id": string,"created_at"?: string,"created_by"?: string | null,"current_version"?: number,"description"?: string | null,"edition_id": string,"file_kind"?: string | null,"file_name"?: string | null,"id"?: string,"mime_type"?: string | null,"name": string,"status"?: string,"status_before_archive"?: string | null,"storage_path"?: string | null,"tags"?: (string)[],"task_id"?: string | null,"updated_at"?: string,"url"?: string | null,"visibility"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"clearance"?: string,"committee_id"?: string,"created_at"?: string,"created_by"?: string | null,"current_version"?: number,"description"?: string | null,"edition_id"?: string,"file_kind"?: string | null,"file_name"?: string | null,"id"?: string,"mime_type"?: string | null,"name"?: string,"status"?: string,"status_before_archive"?: string | null,"storage_path"?: string | null,"tags"?: (string)[],"task_id"?: string | null,"updated_at"?: string,"url"?: string | null,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "asset_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "assets_task_id_edition_id_fkey"
      columns: ["task_id","edition_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"brand_resources": {
                  Row: {
                    "body": string | null,"created_at": string,"created_by": string | null,"file_name": string | null,"id": string,"kind": string,"mime_type": string | null,"published_at": string | null,"sort_order": number,"status": string,"storage_path": string | null,"title": string,"updated_at": string,"updated_by": string | null,"url": string | null,"value": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"id"?: string,"kind": string,"mime_type"?: string | null,"published_at"?: string | null,"sort_order"?: number,"status"?: string,"storage_path"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null,"url"?: string | null,"value"?: string | null,"version"?: number
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"id"?: string,"kind"?: string,"mime_type"?: string | null,"published_at"?: string | null,"sort_order"?: number,"status"?: string,"storage_path"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"url"?: string | null,"value"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_resources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brand_resources_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"collab_activity": {
                  Row: {
                    "action": string,"actor_id": string | null,"asset_id": string | null,"created_at": string,"details": NonNullable<Json>,"edition_id": string,"id": string,"project_id": string | null,"request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"asset_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"edition_id": string,"id"?: string,"project_id"?: string | null,"request_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"asset_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"edition_id"?: string,"id"?: string,"project_id"?: string | null,"request_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "collab_activity_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collab_activity_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collab_activity_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collab_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collab_activity_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "support_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"committees": {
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
                },"coverage_roles": {
                  Row: {
                    "area": string,"committee_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"skill_id": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "area": string,"committee_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"skill_id"?: string | null,"sort_order"?: number
                  }
                  Update: {
                    "area"?: string,"committee_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"skill_id"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "coverage_roles_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coverage_roles_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"deliverable_types": {
                  Row: {
                    "committee_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliverable_types_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    }
                  ]
                },"duty_status": {
                  Row: {
                    "edition_id": string,"profile_id": string,"status": string,"updated_at": string,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "edition_id": string,"profile_id": string,"status": string,"updated_at"?: string,"venue"?: string | null
                  }
                  Update: {
                    "edition_id"?: string,"profile_id"?: string,"status"?: string,"updated_at"?: string,"venue"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "duty_status_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "duty_status_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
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
                },"event_activity": {
                  Row: {
                    "action": string,"actor_id": string | null,"assignment_id": string | null,"committee_id": string | null,"created_at": string,"details": NonNullable<Json>,"event_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"assignment_id"?: string | null,"committee_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"event_id": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"assignment_id"?: string | null,"committee_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"event_id"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_activity_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activity_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "event_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activity_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_activity_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_assignment_requests": {
                  Row: {
                    "assignment_id": string,"created_at": string,"id": string,"kind": string,"message": string,"requested_by": string,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"created_at"?: string,"id"?: string,"kind": string,"message": string,"requested_by"?: string,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "assignment_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"message"?: string,"requested_by"?: string,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_assignment_requests_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "event_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_assignment_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_assignment_requests_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_assignments": {
                  Row: {
                    "assigned_by": string | null,"cancelled_reason": string | null,"committee_id": string,"confirmed_at": string | null,"created_at": string,"edition_id": string,"ends_at": string,"equipment_notes": string | null,"event_id": string,"id": string,"instructions": string | null,"location": string | null,"membership_id": string,"override_reason": string | null,"reporting_at": string | null,"requirement_id": string | null,"responsibility": string,"role_id": string | null,"session_id": string | null,"starts_at": string,"status": string,"team_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"cancelled_reason"?: string | null,"committee_id": string,"confirmed_at"?: string | null,"created_at"?: string,"edition_id": string,"ends_at": string,"equipment_notes"?: string | null,"event_id": string,"id"?: string,"instructions"?: string | null,"location"?: string | null,"membership_id": string,"override_reason"?: string | null,"reporting_at"?: string | null,"requirement_id"?: string | null,"responsibility": string,"role_id"?: string | null,"session_id"?: string | null,"starts_at": string,"status"?: string,"team_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "assigned_by"?: string | null,"cancelled_reason"?: string | null,"committee_id"?: string,"confirmed_at"?: string | null,"created_at"?: string,"edition_id"?: string,"ends_at"?: string,"equipment_notes"?: string | null,"event_id"?: string,"id"?: string,"instructions"?: string | null,"location"?: string | null,"membership_id"?: string,"override_reason"?: string | null,"reporting_at"?: string | null,"requirement_id"?: string | null,"responsibility"?: string,"role_id"?: string | null,"session_id"?: string | null,"starts_at"?: string,"status"?: string,"team_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_assignments_event_id_committee_id_edition_id_fkey"
      columns: ["event_id","committee_id","edition_id"]
isOneToOne: false
      referencedRelation: "event_committees"
      referencedColumns: ["event_id","committee_id","edition_id"]
    },{
      foreignKeyName: "event_assignments_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "event_assignments_requirement_id_event_id_committee_id_fkey"
      columns: ["requirement_id","event_id","committee_id"]
isOneToOne: false
      referencedRelation: "event_requirements"
      referencedColumns: ["id","event_id","committee_id"]
    },{
      foreignKeyName: "event_assignments_role_id_committee_id_fkey"
      columns: ["role_id","committee_id"]
isOneToOne: false
      referencedRelation: "coverage_roles"
      referencedColumns: ["id","committee_id"]
    },{
      foreignKeyName: "event_assignments_session_id_event_id_fkey"
      columns: ["session_id","event_id"]
isOneToOne: false
      referencedRelation: "event_sessions"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "event_assignments_team_id_edition_id_committee_id_fkey"
      columns: ["team_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"event_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"event_committees": {
                  Row: {
                    "added_at": string,"committee_id": string,"edition_id": string,"event_id": string,"responsibilities": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"committee_id": string,"edition_id": string,"event_id": string,"responsibilities"?: string | null
                  }
                  Update: {
                    "added_at"?: string,"committee_id"?: string,"edition_id"?: string,"event_id"?: string,"responsibilities"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_committees_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_committees_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "event_committees_event_id_edition_id_fkey"
      columns: ["event_id","edition_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"event_content_items": {
                  Row: {
                    "committee_id": string,"created_at": string,"created_by": string | null,"edition_id": string,"event_id": string,"id": string,"membership_id": string | null,"notes": string | null,"phase": string,"planned_at": string | null,"reference_url": string | null,"status": string,"task_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"created_by"?: string | null,"edition_id": string,"event_id": string,"id"?: string,"membership_id"?: string | null,"notes"?: string | null,"phase": string,"planned_at"?: string | null,"reference_url"?: string | null,"status"?: string,"task_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"created_by"?: string | null,"edition_id"?: string,"event_id"?: string,"id"?: string,"membership_id"?: string | null,"notes"?: string | null,"phase"?: string,"planned_at"?: string | null,"reference_url"?: string | null,"status"?: string,"task_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_content_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_content_items_event_id_committee_id_edition_id_fkey"
      columns: ["event_id","committee_id","edition_id"]
isOneToOne: false
      referencedRelation: "event_committees"
      referencedColumns: ["event_id","committee_id","edition_id"]
    },{
      foreignKeyName: "event_content_items_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "event_content_items_task_id_edition_id_committee_id_fkey"
      columns: ["task_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"event_deliverables": {
                  Row: {
                    "brief": string | null,"committee_id": string,"created_at": string,"created_by": string | null,"dimensions": string | null,"due_at": string | null,"edition_id": string,"event_id": string,"format": string | null,"id": string,"membership_id": string | null,"name": string,"output_url": string | null,"reference_links": (string)[],"task_id": string | null,"type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brief"?: string | null,"committee_id": string,"created_at"?: string,"created_by"?: string | null,"dimensions"?: string | null,"due_at"?: string | null,"edition_id": string,"event_id": string,"format"?: string | null,"id"?: string,"membership_id"?: string | null,"name": string,"output_url"?: string | null,"reference_links"?: (string)[],"task_id"?: string | null,"type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "brief"?: string | null,"committee_id"?: string,"created_at"?: string,"created_by"?: string | null,"dimensions"?: string | null,"due_at"?: string | null,"edition_id"?: string,"event_id"?: string,"format"?: string | null,"id"?: string,"membership_id"?: string | null,"name"?: string,"output_url"?: string | null,"reference_links"?: (string)[],"task_id"?: string | null,"type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_deliverables_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_deliverables_event_id_committee_id_edition_id_fkey"
      columns: ["event_id","committee_id","edition_id"]
isOneToOne: false
      referencedRelation: "event_committees"
      referencedColumns: ["event_id","committee_id","edition_id"]
    },{
      foreignKeyName: "event_deliverables_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "event_deliverables_task_id_edition_id_committee_id_fkey"
      columns: ["task_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "event_deliverables_type_id_committee_id_fkey"
      columns: ["type_id","committee_id"]
isOneToOne: false
      referencedRelation: "deliverable_types"
      referencedColumns: ["id","committee_id"]
    }
                  ]
                },"event_equipment": {
                  Row: {
                    "assignment_id": string | null,"category": string,"committee_id": string,"created_at": string,"created_by": string | null,"edition_id": string,"event_id": string,"id": string,"item": string,"member_equipment_id": string | null,"notes": string | null,"provider": string | null,"quantity": number,"reserved_from": string | null,"responsible_membership_id": string | null,"return_by": string | null,"source": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id"?: string | null,"category": string,"committee_id": string,"created_at"?: string,"created_by"?: string | null,"edition_id": string,"event_id": string,"id"?: string,"item": string,"member_equipment_id"?: string | null,"notes"?: string | null,"provider"?: string | null,"quantity"?: number,"reserved_from"?: string | null,"responsible_membership_id"?: string | null,"return_by"?: string | null,"source"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "assignment_id"?: string | null,"category"?: string,"committee_id"?: string,"created_at"?: string,"created_by"?: string | null,"edition_id"?: string,"event_id"?: string,"id"?: string,"item"?: string,"member_equipment_id"?: string | null,"notes"?: string | null,"provider"?: string | null,"quantity"?: number,"reserved_from"?: string | null,"responsible_membership_id"?: string | null,"return_by"?: string | null,"source"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_equipment_assignment_id_event_id_fkey"
      columns: ["assignment_id","event_id"]
isOneToOne: false
      referencedRelation: "event_assignments"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "event_equipment_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_equipment_event_id_committee_id_edition_id_fkey"
      columns: ["event_id","committee_id","edition_id"]
isOneToOne: false
      referencedRelation: "event_committees"
      referencedColumns: ["event_id","committee_id","edition_id"]
    },{
      foreignKeyName: "event_equipment_member_equipment_id_fkey"
      columns: ["member_equipment_id"]
isOneToOne: false
      referencedRelation: "member_equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_equipment_responsible_membership_id_edition_id_commi_fkey"
      columns: ["responsible_membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"event_requirements": {
                  Row: {
                    "committee_id": string,"created_at": string,"edition_id": string,"event_id": string,"id": string,"mandatory": boolean,"notes": string | null,"required_count": number,"role_id": string,"session_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"edition_id": string,"event_id": string,"id"?: string,"mandatory"?: boolean,"notes"?: string | null,"required_count": number,"role_id": string,"session_id"?: string | null
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"edition_id"?: string,"event_id"?: string,"id"?: string,"mandatory"?: boolean,"notes"?: string | null,"required_count"?: number,"role_id"?: string,"session_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_requirements_event_id_committee_id_edition_id_fkey"
      columns: ["event_id","committee_id","edition_id"]
isOneToOne: false
      referencedRelation: "event_committees"
      referencedColumns: ["event_id","committee_id","edition_id"]
    },{
      foreignKeyName: "event_requirements_role_id_committee_id_fkey"
      columns: ["role_id","committee_id"]
isOneToOne: false
      referencedRelation: "coverage_roles"
      referencedColumns: ["id","committee_id"]
    },{
      foreignKeyName: "event_requirements_session_id_event_id_fkey"
      columns: ["session_id","event_id"]
isOneToOne: false
      referencedRelation: "event_sessions"
      referencedColumns: ["id","event_id"]
    }
                  ]
                },"event_sessions": {
                  Row: {
                    "created_at": string,"ends_at": string,"event_id": string,"id": string,"starts_at": string,"title": string | null,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"event_id": string,"id"?: string,"starts_at": string,"title"?: string | null,"venue"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"event_id"?: string,"id"?: string,"starts_at"?: string,"title"?: string | null,"venue"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_sessions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "cancelled_reason": string | null,"category_id": string | null,"code": string,"confirmation_required": boolean,"coordinator_name": string | null,"coordinator_profile_id": string | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"description": string | null,"edition_id": string,"ends_at": string | null,"id": string,"instructions": string | null,"name": string,"reference_links": NonNullable<Json>,"requirements": string | null,"starts_at": string | null,"status": Database["public"]['Enums']["event_status"],"updated_at": string,"venue": string | null,"venue_details": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_reason"?: string | null,"category_id"?: string | null,"code": string,"confirmation_required"?: boolean,"coordinator_name"?: string | null,"coordinator_profile_id"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"edition_id": string,"ends_at"?: string | null,"id"?: string,"instructions"?: string | null,"name": string,"reference_links"?: NonNullable<Json>,"requirements"?: string | null,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"updated_at"?: string,"venue"?: string | null,"venue_details"?: string | null
                  }
                  Update: {
                    "cancelled_reason"?: string | null,"category_id"?: string | null,"code"?: string,"confirmation_required"?: boolean,"coordinator_name"?: string | null,"coordinator_profile_id"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"edition_id"?: string,"ends_at"?: string | null,"id"?: string,"instructions"?: string | null,"name"?: string,"reference_links"?: NonNullable<Json>,"requirements"?: string | null,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"updated_at"?: string,"venue"?: string | null,"venue_details"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_coordinator_profile_id_fkey"
      columns: ["coordinator_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    }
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
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"body": string | null,"created_at": string,"dedupe_key": string | null,"event_id": string | null,"id": string,"kind": string,"link": string | null,"profile_id": string,"project_id": string | null,"read_at": string | null,"task_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"event_id"?: string | null,"id"?: string,"kind": string,"link"?: string | null,"profile_id": string,"project_id"?: string | null,"read_at"?: string | null,"task_id"?: string | null,"title": string
                  }
                  Update: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"event_id"?: string | null,"id"?: string,"kind"?: string,"link"?: string | null,"profile_id"?: string,"project_id"?: string | null,"read_at"?: string | null,"task_id"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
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
                },"project_comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"mentions": (string)[],"post_id": string,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"mentions"?: (string)[],"post_id": string,"project_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"mentions"?: (string)[],"post_id"?: string,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "project_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_comments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_committees": {
                  Row: {
                    "committee_id": string,"created_at": string,"edition_id": string,"invited_by": string | null,"project_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"edition_id": string,"invited_by"?: string | null,"project_id": string,"status"?: string
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"edition_id"?: string,"invited_by"?: string | null,"project_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_committees_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_committees_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "project_committees_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_committees_project_id_edition_id_fkey"
      columns: ["project_id","edition_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"project_events": {
                  Row: {
                    "added_by": string | null,"created_at": string,"edition_id": string,"event_id": string,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"edition_id": string,"event_id": string,"project_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"edition_id"?: string,"event_id"?: string,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_events_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_events_event_id_edition_id_fkey"
      columns: ["event_id","edition_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "project_events_project_id_edition_id_fkey"
      columns: ["project_id","edition_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"project_members": {
                  Row: {
                    "added_by": string | null,"committee_id": string,"created_at": string,"edition_id": string,"membership_id": string,"project_id": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"committee_id": string,"created_at"?: string,"edition_id": string,"membership_id": string,"project_id": string,"role"?: string
                  }
                  Update: {
                    "added_by"?: string | null,"committee_id"?: string,"created_at"?: string,"edition_id"?: string,"membership_id"?: string,"project_id"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_members_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "project_members_project_id_committee_id_fkey"
      columns: ["project_id","committee_id"]
isOneToOne: false
      referencedRelation: "project_committees"
      referencedColumns: ["project_id","committee_id"]
    }
                  ]
                },"project_posts": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"edited_at": string | null,"id": string,"kind": string,"links": (string)[],"mentions": (string)[],"pinned": boolean,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"kind"?: string,"links"?: (string)[],"mentions"?: (string)[],"pinned"?: boolean,"project_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"kind"?: string,"links"?: (string)[],"mentions"?: (string)[],"pinned"?: boolean,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_posts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_tasks": {
                  Row: {
                    "added_by": string | null,"created_at": string,"edition_id": string,"project_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"edition_id": string,"project_id": string,"task_id": string
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"edition_id"?: string,"project_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_tasks_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_tasks_project_id_edition_id_fkey"
      columns: ["project_id","edition_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "project_tasks_task_id_edition_id_fkey"
      columns: ["task_id","edition_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "committee_id": string,"cover_path": string | null,"created_at": string,"description": string | null,"edition_id": string,"id": string,"name": string,"owner_id": string,"priority": Database["public"]['Enums']["task_priority"],"starts_on": string | null,"status": string,"target_on": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"edition_id": string,"id"?: string,"name": string,"owner_id": string,"priority"?: Database["public"]['Enums']["task_priority"],"starts_on"?: string | null,"status"?: string,"target_on"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "committee_id"?: string,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"edition_id"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"starts_on"?: string | null,"status"?: string,"target_on"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "projects_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shift_signups": {
                  Row: {
                    "committee_id": string,"confirmed_by": string | null,"created_at": string,"edition_id": string,"membership_id": string,"shift_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"confirmed_by"?: string | null,"created_at"?: string,"edition_id": string,"membership_id": string,"shift_id": string,"status"?: string
                  }
                  Update: {
                    "committee_id"?: string,"confirmed_by"?: string | null,"created_at"?: string,"edition_id"?: string,"membership_id"?: string,"shift_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shift_signups_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_signups_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "shift_signups_shift_id_edition_id_committee_id_fkey"
      columns: ["shift_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"shifts": {
                  Row: {
                    "capacity": number | null,"committee_id": string,"created_at": string,"created_by": string | null,"edition_id": string,"ends_at": string,"id": string,"label": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"committee_id": string,"created_at"?: string,"created_by"?: string | null,"edition_id": string,"ends_at": string,"id"?: string,"label": string,"starts_at": string
                  }
                  Update: {
                    "capacity"?: number | null,"committee_id"?: string,"created_at"?: string,"created_by"?: string | null,"edition_id"?: string,"ends_at"?: string,"id"?: string,"label"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shifts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    }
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
                },"support_request_comments": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"request_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_request_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_request_comments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "support_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"support_request_members": {
                  Row: {
                    "assigned_by": string | null,"committee_id": string,"created_at": string,"edition_id": string,"membership_id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"committee_id": string,"created_at"?: string,"edition_id": string,"membership_id": string,"request_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"committee_id"?: string,"created_at"?: string,"edition_id"?: string,"membership_id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_request_members_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_request_members_membership_id_edition_id_committee_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "support_request_members_request_id_edition_id_committee_id_fkey"
      columns: ["request_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "support_requests"
      referencedColumns: ["id","edition_id","to_committee_id"]
    }
                  ]
                },"support_request_tasks": {
                  Row: {
                    "committee_id": string,"created_at": string,"edition_id": string,"linked_by": string | null,"request_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"edition_id": string,"linked_by"?: string | null,"request_id": string,"task_id": string
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"edition_id"?: string,"linked_by"?: string | null,"request_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_request_tasks_linked_by_fkey"
      columns: ["linked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_request_tasks_request_id_edition_id_committee_id_fkey"
      columns: ["request_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "support_requests"
      referencedColumns: ["id","edition_id","to_committee_id"]
    },{
      foreignKeyName: "support_request_tasks_task_id_edition_id_committee_id_fkey"
      columns: ["task_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"support_requests": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"created_by": string | null,"decided_at": string | null,"decision_note": string | null,"description": string | null,"due_at": string | null,"edition_id": string,"event_id": string | null,"from_committee_id": string,"id": string,"instructions": string | null,"members_needed": number,"priority": Database["public"]['Enums']["task_priority"],"project_id": string | null,"proposed_due_at": string | null,"reference_links": (string)[],"skill_id": string | null,"status": string,"submitted_at": string | null,"title": string,"to_committee_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decision_note"?: string | null,"description"?: string | null,"due_at"?: string | null,"edition_id": string,"event_id"?: string | null,"from_committee_id": string,"id"?: string,"instructions"?: string | null,"members_needed"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string | null,"proposed_due_at"?: string | null,"reference_links"?: (string)[],"skill_id"?: string | null,"status"?: string,"submitted_at"?: string | null,"title": string,"to_committee_id": string,"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decision_note"?: string | null,"description"?: string | null,"due_at"?: string | null,"edition_id"?: string,"event_id"?: string | null,"from_committee_id"?: string,"id"?: string,"instructions"?: string | null,"members_needed"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string | null,"proposed_due_at"?: string | null,"reference_links"?: (string)[],"skill_id"?: string | null,"status"?: string,"submitted_at"?: string | null,"title"?: string,"to_committee_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_requests_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_requests_edition_id_from_committee_id_fkey"
      columns: ["edition_id","from_committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "support_requests_edition_id_to_committee_id_fkey"
      columns: ["edition_id","to_committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "support_requests_event_id_edition_id_fkey"
      columns: ["event_id","edition_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "support_requests_from_committee_id_fkey"
      columns: ["from_committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_requests_project_id_edition_id_fkey"
      columns: ["project_id","edition_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "support_requests_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_requests_to_committee_id_fkey"
      columns: ["to_committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    }
                  ]
                },"task_activity": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"id": number,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"task_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_activity_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_activity_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignments": {
                  Row: {
                    "accepted_at": string | null,"assigned_at": string,"assigned_by": string | null,"committee_id": string,"edition_id": string,"is_primary": boolean,"membership_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"assigned_at"?: string,"assigned_by"?: string | null,"committee_id": string,"edition_id": string,"is_primary"?: boolean,"membership_id": string,"task_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"assigned_at"?: string,"assigned_by"?: string | null,"committee_id"?: string,"edition_id"?: string,"is_primary"?: boolean,"membership_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_membership_id_edition_id_committee_id_fkey"
      columns: ["membership_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id","edition_id","committee_id"]
    },{
      foreignKeyName: "task_assignments_task_id_edition_id_committee_id_fkey"
      columns: ["task_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id","edition_id","committee_id"]
    }
                  ]
                },"task_attachments": {
                  Row: {
                    "added_by": string,"created_at": string,"id": string,"kind": string,"mime_type": string | null,"size_bytes": number | null,"storage_path": string | null,"submission_id": string | null,"task_id": string,"title": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string,"created_at"?: string,"id"?: string,"kind": string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"submission_id"?: string | null,"task_id": string,"title"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "added_by"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"submission_id"?: string | null,"task_id"?: string,"title"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_attachments_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_attachments_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "task_submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_attachments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_categories": {
                  Row: {
                    "committee_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "committee_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_categories_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    }
                  ]
                },"task_comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"edited_at": string | null,"id": string,"mentions": (string)[],"parent_id": string | null,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"mentions"?: (string)[],"parent_id"?: string | null,"task_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"mentions"?: (string)[],"parent_id"?: string | null,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "task_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_comments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_dependencies": {
                  Row: {
                    "created_at": string,"created_by": string | null,"depends_on_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"depends_on_id": string,"task_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"depends_on_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_dependencies_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_dependencies_depends_on_id_fkey"
      columns: ["depends_on_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_dependencies_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_reviews": {
                  Row: {
                    "created_at": string,"decision": string,"feedback": string | null,"id": string,"reviewer_id": string | null,"submission_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decision": string,"feedback"?: string | null,"id"?: string,"reviewer_id"?: string | null,"submission_id": string,"task_id": string
                  }
                  Update: {
                    "created_at"?: string,"decision"?: string,"feedback"?: string | null,"id"?: string,"reviewer_id"?: string | null,"submission_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_reviews_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "task_submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_reviews_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_settings": {
                  Row: {
                    "committee_id": string,"high_from": number,"normal_from": number,"overloaded_from": number
                  }
                  ComputedFields: never
                  Insert: {
                    "committee_id": string,"high_from"?: number,"normal_from"?: number,"overloaded_from"?: number
                  }
                  Update: {
                    "committee_id"?: string,"high_from"?: number,"normal_from"?: number,"overloaded_from"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_settings_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: true
      referencedRelation: "committees"
      referencedColumns: ["id"]
    }
                  ]
                },"task_skills": {
                  Row: {
                    "skill_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "skill_id": string,"task_id": string
                  }
                  Update: {
                    "skill_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_skills_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_status_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"from_status": Database["public"]['Enums']["task_status"] | null,"id": number,"reason": string | null,"task_id": string,"to_status": Database["public"]['Enums']["task_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"from_status"?: Database["public"]['Enums']["task_status"] | null,"id"?: never,"reason"?: string | null,"task_id": string,"to_status": Database["public"]['Enums']["task_status"]
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"from_status"?: Database["public"]['Enums']["task_status"] | null,"id"?: never,"reason"?: string | null,"task_id"?: string,"to_status"?: Database["public"]['Enums']["task_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_status_history_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_submissions": {
                  Row: {
                    "id": string,"links": (string)[],"note": string | null,"submitted_at": string,"submitted_by": string | null,"task_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"links"?: (string)[],"note"?: string | null,"submitted_at"?: string,"submitted_by"?: string | null,"task_id": string,"version": number
                  }
                  Update: {
                    "id"?: string,"links"?: (string)[],"note"?: string | null,"submitted_at"?: string,"submitted_by"?: string | null,"task_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_submissions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_submissions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "approved_at": string | null,"assigned_by": string | null,"blocked_reason": string | null,"cancelled_at": string | null,"category_id": string | null,"committee_id": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"deliverables": string | null,"description": string | null,"due_at": string | null,"edition_id": string,"event_id": string | null,"id": string,"instructions": string | null,"priority": Database["public"]['Enums']["task_priority"],"start_on": string | null,"status": Database["public"]['Enums']["task_status"],"status_changed_at": string,"submitted_at": string | null,"team_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"assigned_by"?: string | null,"blocked_reason"?: string | null,"cancelled_at"?: string | null,"category_id"?: string | null,"committee_id": string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deliverables"?: string | null,"description"?: string | null,"due_at"?: string | null,"edition_id": string,"event_id"?: string | null,"id"?: string,"instructions"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"start_on"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"status_changed_at"?: string,"submitted_at"?: string | null,"team_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"assigned_by"?: string | null,"blocked_reason"?: string | null,"cancelled_at"?: string | null,"category_id"?: string | null,"committee_id"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deliverables"?: string | null,"description"?: string | null,"due_at"?: string | null,"edition_id"?: string,"event_id"?: string | null,"id"?: string,"instructions"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"start_on"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"status_changed_at"?: string,"submitted_at"?: string | null,"team_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_category_id_committee_id_fkey"
      columns: ["category_id","committee_id"]
isOneToOne: false
      referencedRelation: "task_categories"
      referencedColumns: ["id","committee_id"]
    },{
      foreignKeyName: "tasks_committee_id_fkey"
      columns: ["committee_id"]
isOneToOne: false
      referencedRelation: "committees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_edition_id_committee_id_fkey"
      columns: ["edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "edition_committees"
      referencedColumns: ["edition_id","committee_id"]
    },{
      foreignKeyName: "tasks_event_fkey"
      columns: ["event_id","edition_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","edition_id"]
    },{
      foreignKeyName: "tasks_team_id_edition_id_committee_id_fkey"
      columns: ["team_id","edition_id","committee_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id","edition_id","committee_id"]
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
                },"unavailability": {
                  Row: {
                    "created_at": string,"created_by": string | null,"edition_id": string,"ends_at": string,"id": string,"note": string | null,"profile_id": string,"reason": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"edition_id": string,"ends_at": string,"id"?: string,"note"?: string | null,"profile_id": string,"reason"?: string,"starts_at": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"edition_id"?: string,"ends_at"?: string,"id"?: string,"note"?: string | null,"profile_id"?: string,"reason"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "unavailability_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unavailability_edition_id_fkey"
      columns: ["edition_id"]
isOneToOne: false
      referencedRelation: "editions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unavailability_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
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
"activity_feed":
{ Args: { "p_before"?: string,"p_committee"?: string,"p_edition": string,"p_kind"?: string,"p_limit"?: number }; Returns: {
              "action": string,"actor_id": string,"asset_id": string,"at": string,"committee_id": string,"details": Json,"event_id": string,"kind": string,"label": string,"project_id": string,"request_id": string,"task_id": string
            }[]
                           },
"analytics_collab":
{ Args: { "p_committee"?: string,"p_edition": string,"p_from"?: string,"p_to"?: string }; Returns: {
              "category": string,"committee_id": string,"kind": string,"n": number,"status": string
            }[]
                           },
"analytics_events":
{ Args: { "p_committee"?: string,"p_edition": string,"p_event"?: string,"p_from"?: string,"p_to"?: string }; Returns: {
              "committee_id": string,"deliverables": number,"deliverables_done": number,"duties": number,"event_id": string,"filled": number,"mandatory_filled": number,"mandatory_required": number,"required": number
            }[]
                           },
"analytics_members":
{ Args: { "p_committee"?: string,"p_edition": string,"p_from"?: string,"p_team"?: string,"p_to"?: string }; Returns: {
              "active": number,"assigned": number,"committee_id": string,"completed": number,"deliverables": number,"duties": number,"duties_done": number,"membership_id": string,"profile_id": string,"uploads": number
            }[]
                           },
"analytics_skills":
{ Args: { "p_committee"?: string,"p_edition": string }; Returns: {
              "members": number,"members_used": number,"skill_id": string,"tasks": number
            }[]
                           },
"analytics_tasks":
{ Args: { "p_committee"?: string,"p_edition": string,"p_event"?: string,"p_from"?: string,"p_project"?: string,"p_team"?: string,"p_to"?: string }; Returns: {
              "committee_id": string,"late": number,"on_time": number,"overdue": number,"revisions": number,"status": Database["public"]['Enums']["task_status"],"total": number
            }[]
                           },
"can_assign":
{ Args: { "p_membership": string,"p_task": string }; Returns: boolean
                           },
"can_assign_duty":
{ Args: { "p_committee": string,"p_edition": string,"p_membership": string,"p_team": string }; Returns: boolean
                           },
"can_contribute_project":
{ Args: { "p_project": string }; Returns: boolean
                           },
"can_create_events":
{ Args: { "p_edition": string }; Returns: boolean
                           },
"can_edit_asset":
{ Args: { "p_asset": string }; Returns: boolean
                           },
"can_grant_role":
{ Args: { "p_committee": string,"p_edition": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: boolean
                           },
"can_manage_availability":
{ Args: { "p_edition": string,"p_profile": string }; Returns: boolean
                           },
"can_manage_brand":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_manage_coverage":
{ Args: { "p_committee": string,"p_edition": string }; Returns: boolean
                           },
"can_manage_duty":
{ Args: { "p_assignment": string }; Returns: boolean
                           },
"can_manage_event":
{ Args: { "p_event": string }; Returns: boolean
                           },
"can_manage_project":
{ Args: { "p_project": string }; Returns: boolean
                           },
"can_manage_skills":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_manage_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"can_manage_tasks":
{ Args: { "p_committee": string,"p_edition": string,"p_team": string }; Returns: boolean
                           },
"can_participate_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"can_review_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"can_see_private":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"can_staff_request":
{ Args: { "p_membership": string,"p_request": string }; Returns: boolean
                           },
"can_verify_skills":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"can_view_asset":
{ Args: { "p_asset": string }; Returns: boolean
                           },
"can_view_availability":
{ Args: { "p_edition": string,"p_profile": string }; Returns: boolean
                           },
"can_view_project":
{ Args: { "p_project": string }; Returns: boolean
                           },
"can_view_request":
{ Args: { "p_request": string }; Returns: boolean
                           },
"can_view_signup":
{ Args: { "p_edition": string,"p_membership": string }; Returns: boolean
                           },
"can_view_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"can_view_tasks":
{ Args: { "p_committee": string,"p_edition": string }; Returns: boolean
                           },
"committee_manager_profiles":
{ Args: { "p_committee": string,"p_edition": string }; Returns: (string)[]
                           },
"confirm_duty":
{ Args: { "p_assignment": string }; Returns: undefined
                           },
"create_event":
{ Args: { "p_category"?: string,"p_code": string,"p_committees": (string)[],"p_confirmation"?: boolean,"p_coordinator_name"?: string,"p_coordinator_profile"?: string,"p_description"?: string,"p_instructions"?: string,"p_links"?: Json,"p_name": string,"p_requirements"?: string,"p_sessions": Json,"p_status"?: Database["public"]['Enums']["event_status"],"p_venue"?: string,"p_venue_details"?: string }; Returns: string
                           },
"create_project":
{ Args: { "p_committee": string,"p_description"?: string,"p_name": string,"p_priority"?: Database["public"]['Enums']["task_priority"],"p_starts_on"?: string,"p_status"?: string,"p_target_on"?: string }; Returns: string
                           },
"create_task":
{ Args: { "p_assignees"?: (string)[],"p_category"?: string,"p_committee": string,"p_deliverables"?: string,"p_description"?: string,"p_due"?: string,"p_instructions"?: string,"p_links"?: Json,"p_primary"?: string,"p_priority"?: Database["public"]['Enums']["task_priority"],"p_skills"?: (string)[],"p_start"?: string,"p_team"?: string,"p_title": string }; Returns: string
                           },
"curates_assets":
{ Args: { "p_asset": string }; Returns: boolean
                           },
"duty_conflicts":
{ Args: { "p_exclude"?: string,"p_from": string,"p_location"?: string,"p_membership": string,"p_to": string }; Returns: {
              "ends_at": string,"kind": string,"location": string,"ref_id": string,"starts_at": string,"title": string
            }[]
                           },
"event_duty_profiles":
{ Args: { "p_event": string }; Returns: (string)[]
                           },
"event_id_from_path":
{ Args: { "p_name": string }; Returns: string
                           },
"handles_request":
{ Args: { "p_request": string }; Returns: boolean
                           },
"has_role_at_least":
{ Args: { "p_committee": string,"p_edition"?: string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: boolean
                           },
"hook_before_user_created":
{ Args: { "event": Json }; Returns: Json
                           },
"is_duty_assignee":
{ Args: { "p_assignment": string }; Returns: boolean
                           },
"is_edition_member":
{ Args: { "p_edition"?: string }; Returns: boolean
                           },
"is_own_membership":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_task_assignee":
{ Args: { "p_task": string }; Returns: boolean
                           },
"ist_label":
{ Args: { "p_at": string }; Returns: string
                           },
"leads_team":
{ Args: { "p_team": string }; Returns: boolean
                           },
"log_collab":
{ Args: { "p_action": string,"p_asset": string,"p_details"?: Json,"p_edition": string,"p_project": string }; Returns: undefined
                           },
"log_event":
{ Args: { "p_action": string,"p_assignment"?: string,"p_committee"?: string,"p_details"?: Json,"p_event": string }; Returns: undefined
                           },
"log_request":
{ Args: { "p_action": string,"p_details"?: Json,"p_request": string }; Returns: undefined
                           },
"log_task":
{ Args: { "p_action": string,"p_details"?: Json,"p_task": string }; Returns: undefined
                           },
"manages_project_committee":
{ Args: { "p_committee": string,"p_project": string }; Returns: boolean
                           },
"member_workload":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": number,"overdue": number,"profile_id": string
            }[]
                           },
"membership_profile":
{ Args: { "p_membership": string }; Returns: string
                           },
"my_role":
{ Args: { "p_committee": string,"p_edition"?: string }; Returns: Database["public"]['Enums']["member_role"]
                           },
"notify":
{ Args: { "p_body"?: string,"p_dedupe"?: string,"p_kind": string,"p_recipients": (string)[],"p_task": string,"p_title": string }; Returns: undefined
                           },
"notify_collab":
{ Args: { "p_body"?: string,"p_dedupe"?: string,"p_kind": string,"p_link": string,"p_project"?: string,"p_recipients": (string)[],"p_title": string }; Returns: undefined
                           },
"notify_event":
{ Args: { "p_body"?: string,"p_dedupe"?: string,"p_event": string,"p_kind": string,"p_link": string,"p_recipients": (string)[],"p_title": string }; Returns: undefined
                           },
"owns_request":
{ Args: { "p_request": string }; Returns: boolean
                           },
"pin_project_post":
{ Args: { "p_pinned": boolean,"p_post": string }; Returns: undefined
                           },
"profile_visible":
{ Args: { "p_profile": string }; Returns: boolean
                           },
"project_member_profiles":
{ Args: { "p_project": string }; Returns: (string)[]
                           },
"project_mentionable":
{ Args: { "p_people": (string)[],"p_project": string }; Returns: (string)[]
                           },
"project_progress":
{ Args: { "p_edition": string }; Returns: {
              "done": number,"project_id": string,"total": number
            }[]
                           },
"project_role":
{ Args: { "p_project": string }; Returns: string
                           },
"project_task_summaries":
{ Args: { "p_project": string }; Returns: {
              "can_open": boolean,"committee_id": string,"due_at": string,"status": Database["public"]['Enums']["task_status"],"task_id": string,"title": string
            }[]
                           },
"request_recipients":
{ Args: { "p_request": string,"p_to_requesters": boolean }; Returns: (string)[]
                           },
"request_task_summaries":
{ Args: { "p_request": string }; Returns: {
              "can_open": boolean,"due_at": string,"status": Database["public"]['Enums']["task_status"],"task_id": string,"title": string
            }[]
                           },
"resolve_duty_request":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_request": string }; Returns: undefined
                           },
"review_task_submission":
{ Args: { "p_decision": string,"p_feedback"?: string,"p_submission": string }; Returns: undefined
                           },
"send_event_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"send_task_deadline_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"set_asset_status":
{ Args: { "p_asset": string,"p_clearance"?: string,"p_status"?: string }; Returns: undefined
                           },
"set_request_status":
{ Args: { "p_note"?: string,"p_proposed_due"?: string,"p_request": string,"p_status": string }; Returns: undefined
                           },
"set_skill_verified":
{ Args: { "p_profile": string,"p_skill": string,"p_verified": boolean }; Returns: undefined
                           },
"set_task_primary":
{ Args: { "p_membership": string,"p_task": string }; Returns: undefined
                           },
"set_task_status":
{ Args: { "p_reason"?: string,"p_status": Database["public"]['Enums']["task_status"],"p_task": string }; Returns: undefined
                           },
"submit_task_work":
{ Args: { "p_attachments"?: (string)[],"p_links"?: (string)[],"p_note": string,"p_task": string }; Returns: string
                           },
"task_asset_status":
{ Args: { "p_status": Database["public"]['Enums']["task_status"] }; Returns: string
                           },
"task_assignee_profiles":
{ Args: { "p_task": string }; Returns: (string)[]
                           },
"task_id_from_path":
{ Args: { "p_name": string }; Returns: string
                           },
"task_reviewer_profiles":
{ Args: { "p_task": string }; Returns: (string)[]
                           },
"task_transition_allowed":
{ Args: { "p_assignee": boolean,"p_from": Database["public"]['Enums']["task_status"],"p_manager": boolean,"p_reviewer": boolean,"p_to": Database["public"]['Enums']["task_status"] }; Returns: boolean
                           },
"uuid_segment":
{ Args: { "p_index": number,"p_name": string }; Returns: string
                           }
          }
          Enums: {
            "event_status": "draft"|"planning"|"scheduled"|"ongoing"|"completed"|"cancelled","member_role": "member"|"team_leader"|"coordinator"|"head","skill_kind": "skill"|"software","task_priority": "low"|"normal"|"high"|"urgent","task_status": "backlog"|"assigned"|"accepted"|"in_progress"|"blocked"|"submitted"|"under_review"|"revision_required"|"approved"|"completed"|"cancelled"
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
            "event_status": ["draft", "planning", "scheduled", "ongoing", "completed", "cancelled"],"member_role": ["member", "team_leader", "coordinator", "head"],"skill_kind": ["skill", "software"],"task_priority": ["low", "normal", "high", "urgent"],"task_status": ["backlog", "assigned", "accepted", "in_progress", "blocked", "submitted", "under_review", "revision_required", "approved", "completed", "cancelled"]
          }
        }
} as const
