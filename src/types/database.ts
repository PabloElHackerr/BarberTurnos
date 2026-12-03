
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "barbershop_members": {
                  Row: {
                    "barbershop_id": string,"created_at": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"created_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "barbershop_id"?: string,"created_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "barbershop_members_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "barbershop_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"barbershops": {
                  Row: {
                    "address": string | null,"allow_customer_cancellation": boolean,"auto_confirm": boolean,"buffer_min": number,"cancellation_min_notice_min": number,"city": string | null,"created_at": string,"currency": string,"description": string | null,"email": string | null,"id": string,"instagram_url": string | null,"is_active": boolean,"locale": string,"logo_url": string | null,"max_active_bookings_per_phone": number,"max_bookings_per_ip_hour": number,"max_days_ahead": number,"min_notice_min": number,"name": string,"phone": string | null,"plan": string,"slot_interval_min": number,"slug": string,"timezone": string,"updated_at": string,"whatsapp_notifications_enabled": boolean,"whatsapp_phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"allow_customer_cancellation"?: boolean,"auto_confirm"?: boolean,"buffer_min"?: number,"cancellation_min_notice_min"?: number,"city"?: string | null,"created_at"?: string,"currency"?: string,"description"?: string | null,"email"?: string | null,"id"?: string,"instagram_url"?: string | null,"is_active"?: boolean,"locale"?: string,"logo_url"?: string | null,"max_active_bookings_per_phone"?: number,"max_bookings_per_ip_hour"?: number,"max_days_ahead"?: number,"min_notice_min"?: number,"name": string,"phone"?: string | null,"plan"?: string,"slot_interval_min"?: number,"slug": string,"timezone"?: string,"updated_at"?: string,"whatsapp_notifications_enabled"?: boolean,"whatsapp_phone"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"allow_customer_cancellation"?: boolean,"auto_confirm"?: boolean,"buffer_min"?: number,"cancellation_min_notice_min"?: number,"city"?: string | null,"created_at"?: string,"currency"?: string,"description"?: string | null,"email"?: string | null,"id"?: string,"instagram_url"?: string | null,"is_active"?: boolean,"locale"?: string,"logo_url"?: string | null,"max_active_bookings_per_phone"?: number,"max_bookings_per_ip_hour"?: number,"max_days_ahead"?: number,"min_notice_min"?: number,"name"?: string,"phone"?: string | null,"plan"?: string,"slot_interval_min"?: number,"slug"?: string,"timezone"?: string,"updated_at"?: string,"whatsapp_notifications_enabled"?: boolean,"whatsapp_phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"booking_events": {
                  Row: {
                    "actor": Database["public"]['Enums']["actor_type"],"actor_user_id": string | null,"barbershop_id": string,"booking_id": string,"created_at": string,"data": NonNullable<Json>,"event_type": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor": Database["public"]['Enums']["actor_type"],"actor_user_id"?: string | null,"barbershop_id": string,"booking_id": string,"created_at"?: string,"data"?: NonNullable<Json>,"event_type": string,"id"?: never
                  }
                  Update: {
                    "actor"?: Database["public"]['Enums']["actor_type"],"actor_user_id"?: string | null,"barbershop_id"?: string,"booking_id"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"event_type"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_events_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_events_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_events_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "barbershop_id": string,"blocked_until": string,"cancel_reason": string | null,"cancel_token_hash": string | null,"cancelled_at": string | null,"cancelled_by": Database["public"]['Enums']["actor_type"] | null,"code": string,"completed_at": string | null,"confirmed_at": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_name": string,"customer_notes": string | null,"duration_min": number,"ends_at": string,"id": string,"internal_notes": string | null,"price": number,"service_id": string,"service_name": string,"source": Database["public"]['Enums']["booking_source"],"staff_id": string,"starts_at": string,"status": Database["public"]['Enums']["booking_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"blocked_until": string,"cancel_reason"?: string | null,"cancel_token_hash"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["actor_type"] | null,"code": string,"completed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"customer_name": string,"customer_notes"?: string | null,"duration_min": number,"ends_at": string,"id"?: string,"internal_notes"?: string | null,"price": number,"service_id": string,"service_name": string,"source"?: Database["public"]['Enums']["booking_source"],"staff_id": string,"starts_at": string,"status"?: Database["public"]['Enums']["booking_status"],"updated_at"?: string
                  }
                  Update: {
                    "barbershop_id"?: string,"blocked_until"?: string,"cancel_reason"?: string | null,"cancel_token_hash"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["actor_type"] | null,"code"?: string,"completed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"customer_name"?: string,"customer_notes"?: string | null,"duration_min"?: number,"ends_at"?: string,"id"?: string,"internal_notes"?: string | null,"price"?: number,"service_id"?: string,"service_name"?: string,"source"?: Database["public"]['Enums']["booking_source"],"staff_id"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["booking_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_customer_id_barbershop_id_fkey"
      columns: ["customer_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "customer_overview"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "bookings_customer_id_barbershop_id_fkey"
      columns: ["customer_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "bookings_service_id_barbershop_id_fkey"
      columns: ["service_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "bookings_staff_id_barbershop_id_fkey"
      columns: ["staff_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","barbershop_id"]
    }
                  ]
                },"customer_consents": {
                  Row: {
                    "accepted_at": string,"barbershop_id": string,"booking_id": string,"customer_id": string,"id": string,"notice_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"barbershop_id": string,"booking_id": string,"customer_id": string,"id"?: string,"notice_version": string
                  }
                  Update: {
                    "accepted_at"?: string,"barbershop_id"?: string,"booking_id"?: string,"customer_id"?: string,"id"?: string,"notice_version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_consents_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_consents_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_consents_customer_id_barbershop_id_fkey"
      columns: ["customer_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "customer_overview"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "customer_consents_customer_id_barbershop_id_fkey"
      columns: ["customer_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "customer_consents_notice_version_fkey"
      columns: ["notice_version"]
isOneToOne: false
      referencedRelation: "privacy_notices"
      referencedColumns: ["version"]
    }
                  ]
                },"customers": {
                  Row: {
                    "barbershop_id": string,"created_at": string,"email": string | null,"full_name": string,"id": string,"notes": string | null,"phone_e164": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"notes"?: string | null,"phone_e164": string,"updated_at"?: string
                  }
                  Update: {
                    "barbershop_id"?: string,"created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"notes"?: string | null,"phone_e164"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_outbox": {
                  Row: {
                    "attempts": number,"barbershop_id": string,"booking_id": string | null,"channel": string,"created_at": string,"id": string,"last_error": string | null,"payload": NonNullable<Json>,"recipient": string,"scheduled_for": string,"sent_at": string | null,"status": string,"template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"barbershop_id": string,"booking_id"?: string | null,"channel": string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"payload"?: NonNullable<Json>,"recipient": string,"scheduled_for"?: string,"sent_at"?: string | null,"status"?: string,"template": string
                  }
                  Update: {
                    "attempts"?: number,"barbershop_id"?: string,"booking_id"?: string | null,"channel"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"payload"?: NonNullable<Json>,"recipient"?: string,"scheduled_for"?: string,"sent_at"?: string | null,"status"?: string,"template"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_outbox_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_outbox_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "barbershop_id": string,"body": string | null,"booking_id": string | null,"created_at": string,"id": string,"read_at": string | null,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"body"?: string | null,"booking_id"?: string | null,"created_at"?: string,"id"?: string,"read_at"?: string | null,"title": string,"type": string
                  }
                  Update: {
                    "barbershop_id"?: string,"body"?: string | null,"booking_id"?: string | null,"created_at"?: string,"id"?: string,"read_at"?: string | null,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"privacy_notices": {
                  Row: {
                    "body": string,"checkbox_text": string,"published_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"checkbox_text": string,"published_at"?: string,"version": string
                  }
                  Update: {
                    "body"?: string,"checkbox_text"?: string,"published_at"?: string,"version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"full_name": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"schedule_overrides": {
                  Row: {
                    "barbershop_id": string,"created_at": string,"date": string,"end_time": string | null,"id": string,"is_closed": boolean,"reason": string | null,"staff_id": string | null,"start_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"created_at"?: string,"date": string,"end_time"?: string | null,"id"?: string,"is_closed"?: boolean,"reason"?: string | null,"staff_id"?: string | null,"start_time"?: string | null
                  }
                  Update: {
                    "barbershop_id"?: string,"created_at"?: string,"date"?: string,"end_time"?: string | null,"id"?: string,"is_closed"?: boolean,"reason"?: string | null,"staff_id"?: string | null,"start_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_overrides_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "schedule_overrides_staff_id_barbershop_id_fkey"
      columns: ["staff_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","barbershop_id"]
    }
                  ]
                },"schedule_revisions": {
                  Row: {
                    "barbershop_id": string,"revision": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"revision"?: number,"updated_at"?: string
                  }
                  Update: {
                    "barbershop_id"?: string,"revision"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_revisions_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: true
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "archived_at": string | null,"barbershop_id": string,"created_at": string,"description": string | null,"duration_min": number,"id": string,"is_active": boolean,"name": string,"price": number,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"barbershop_id": string,"created_at"?: string,"description"?: string | null,"duration_min": number,"id"?: string,"is_active"?: boolean,"name": string,"price": number,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"barbershop_id"?: string,"created_at"?: string,"description"?: string | null,"duration_min"?: number,"id"?: string,"is_active"?: boolean,"name"?: string,"price"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "barbershop_id": string,"bio": string | null,"created_at": string,"display_name": string,"id": string,"is_active": boolean,"photo_url": string | null,"sort_order": number,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"bio"?: string | null,"created_at"?: string,"display_name": string,"id"?: string,"is_active"?: boolean,"photo_url"?: string | null,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "barbershop_id"?: string,"bio"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"is_active"?: boolean,"photo_url"?: string | null,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_services": {
                  Row: {
                    "barbershop_id": string,"service_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"service_id": string,"staff_id": string
                  }
                  Update: {
                    "barbershop_id"?: string,"service_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_services_service_id_barbershop_id_fkey"
      columns: ["service_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","barbershop_id"]
    },{
      foreignKeyName: "staff_services_staff_id_barbershop_id_fkey"
      columns: ["staff_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","barbershop_id"]
    }
                  ]
                },"time_blocks": {
                  Row: {
                    "barbershop_id": string,"created_at": string,"created_by": string | null,"ends_at": string,"id": string,"reason": string | null,"staff_id": string | null,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"id"?: string,"reason"?: string | null,"staff_id"?: string | null,"starts_at": string
                  }
                  Update: {
                    "barbershop_id"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"id"?: string,"reason"?: string | null,"staff_id"?: string | null,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_blocks_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_blocks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_blocks_staff_id_barbershop_id_fkey"
      columns: ["staff_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","barbershop_id"]
    }
                  ]
                },"working_hours": {
                  Row: {
                    "barbershop_id": string,"created_at": string,"end_time": string,"id": string,"staff_id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "barbershop_id": string,"created_at"?: string,"end_time": string,"id"?: string,"staff_id": string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "barbershop_id"?: string,"created_at"?: string,"end_time"?: string,"id"?: string,"staff_id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "working_hours_staff_id_barbershop_id_fkey"
      columns: ["staff_id","barbershop_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","barbershop_id"]
    }
                  ]
                }
          }
          Views: {
            "customer_overview": {
                  Row: {
                    "barbershop_id": string,"cancelled_bookings": number | null,"completed_bookings": number | null,"created_at": string,"email": string | null,"full_name": string,"id": string,"last_visit_at": string | null,"next_booking_at": string | null,"no_show_bookings": number | null,"notes": string | null,"phone_e164": string,"total_bookings": number | null,"total_spent": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "customers_barbershop_id_fkey"
      columns: ["barbershop_id"]
isOneToOne: false
      referencedRelation: "barbershops"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_create_booking":
{ Args: { "p_allow_outside_hours"?: boolean,"p_barbershop_id": string,"p_customer_email"?: string,"p_customer_name": string,"p_customer_phone": string,"p_internal_notes"?: string,"p_service_id": string,"p_staff_id"?: string,"p_starts_at": string }; Returns: Json
                           },
"admin_create_service":
{ Args: { "p_barbershop_id": string,"p_description": string,"p_duration_min": number,"p_is_active"?: boolean,"p_name": string,"p_price": number }; Returns: string
                           },
"admin_create_time_block":
{ Args: { "p_barbershop_id": string,"p_ends_at": string,"p_reason"?: string,"p_staff_id": string,"p_starts_at": string }; Returns: Json
                           },
"admin_dashboard_stats":
{ Args: { "p_barbershop_id": string }; Returns: Json
                           },
"admin_regenerate_booking_link":
{ Args: { "p_booking_id": string }; Returns: string
                           },
"admin_reschedule_booking":
{ Args: { "p_allow_outside_hours"?: boolean,"p_booking_id": string,"p_service_id"?: string,"p_staff_id"?: string,"p_starts_at": string }; Returns: Json
                           },
"admin_save_weekly_hours":
{ Args: { "p_hours": Json,"p_staff_id": string }; Returns: number
                           },
"admin_set_schedule_override":
{ Args: { "p_barbershop_id": string,"p_date": string,"p_end_time"?: string,"p_is_closed": boolean,"p_reason"?: string,"p_start_time"?: string }; Returns: number
                           },
"admin_set_weekly_hours":
{ Args: { "p_hours": Json,"p_staff_id": string }; Returns: number
                           },
"admin_update_booking_status":
{ Args: { "p_booking_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["booking_status"] }; Returns: Json
                           },
"cancel_booking_by_token":
{ Args: { "p_reason"?: string,"p_token": string }; Returns: Json
                           },
"create_booking_with_ticket":
{ Args: { "p_consent_version": string,"p_customer_email"?: string,"p_customer_name": string,"p_customer_notes"?: string,"p_customer_phone": string,"p_service_id": string,"p_slug": string,"p_staff_id"?: string,"p_starts_at": string,"p_ticket": string }; Returns: Json
                           },
"create_public_booking":
{ Args: { "p_customer_email"?: string,"p_customer_name": string,"p_customer_notes"?: string,"p_customer_phone": string,"p_service_id": string,"p_slug": string,"p_staff_id"?: string,"p_starts_at": string }; Returns: Json
                           },
"get_available_dates":
{ Args: { "p_from": string,"p_service_id": string,"p_slug": string,"p_staff_id"?: string,"p_to": string }; Returns: string[]
                           },
"get_available_slots":
{ Args: { "p_date": string,"p_service_id": string,"p_slug": string,"p_staff_id"?: string }; Returns: {
              "ends_at": string,"staff_ids": (string)[],"starts_at": string
            }[]
                           },
"get_booking_by_token":
{ Args: { "p_token": string }; Returns: Json
                           },
"get_privacy_notice":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_public_barbershop":
{ Args: { "p_slug": string }; Returns: Json
                           }
          }
          Enums: {
            "actor_type": "customer"|"staff"|"system","booking_source": "online"|"manual"|"whatsapp","booking_status": "pending"|"confirmed"|"completed"|"cancelled"|"no_show","member_role": "owner"|"admin"|"staff"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "actor_type": ["customer", "staff", "system"],"booking_source": ["online", "manual", "whatsapp"],"booking_status": ["pending", "confirmed", "completed", "cancelled", "no_show"],"member_role": ["owner", "admin", "staff"]
          }
        }
} as const
