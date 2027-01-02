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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          id: string
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      blog_posts: {
        Row: {
          author_id: string | null
          author_name: string
          category: string
          content: string
          cover_image: string | null
          created_at: string
          excerpt: string | null
          id: string
          is_published: boolean
          meta_description: string | null
          meta_title: string | null
          published_at: string | null
          slug: string
          tags: string[]
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string
          category?: string
          content?: string
          cover_image?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          is_published?: boolean
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          slug: string
          tags?: string[]
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          author_id?: string | null
          author_name?: string
          category?: string
          content?: string
          cover_image?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          is_published?: boolean
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          slug?: string
          tags?: string[]
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      bookings: {
        Row: {
          agent_id: string
          agent_margin: number | null
          agent_price: number | null
          amount_paid: number | null
          booking_code: string | null
          client_consent: boolean | null
          client_id: string | null
          client_name: string
          client_phone: string
          client_signature: string | null
          client_signed_at: string | null
          commission_created: boolean
          completion_percent: number | null
          created_at: string
          created_by_name: string | null
          created_by_role: string | null
          discount_amount: number
          discount_approval_comment: string | null
          discount_approval_status: string
          discount_approved_at: string | null
          discount_approved_by: string | null
          discount_reason: string | null
          discount_requested_at: string | null
          discount_type: string | null
          discount_value: number
          id: string
          last_modified_at: string | null
          last_modified_by: string | null
          last_modified_by_name: string | null
          line_items: Json | null
          local_id: string | null
          location: string
          mpesa_code: string | null
          payment_date: string | null
          price: number
          quantity: string | null
          salesperson_id: string | null
          salesperson_name: string | null
          salesperson_role: string | null
          service_date: string
          service_id: string
          size_sqm: number | null
          staff_signature: string | null
          staff_signed_at: string | null
          staff_signed_name: string | null
          status: Database["public"]["Enums"]["booking_status"]
          subtotal: number | null
          system_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          agent_margin?: number | null
          agent_price?: number | null
          amount_paid?: number | null
          booking_code?: string | null
          client_consent?: boolean | null
          client_id?: string | null
          client_name: string
          client_phone: string
          client_signature?: string | null
          client_signed_at?: string | null
          commission_created?: boolean
          completion_percent?: number | null
          created_at?: string
          created_by_name?: string | null
          created_by_role?: string | null
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_approval_status?: string
          discount_approved_at?: string | null
          discount_approved_by?: string | null
          discount_reason?: string | null
          discount_requested_at?: string | null
          discount_type?: string | null
          discount_value?: number
          id?: string
          last_modified_at?: string | null
          last_modified_by?: string | null
          last_modified_by_name?: string | null
          line_items?: Json | null
          local_id?: string | null
          location: string
          mpesa_code?: string | null
          payment_date?: string | null
          price: number
          quantity?: string | null
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service_date: string
          service_id: string
          size_sqm?: number | null
          staff_signature?: string | null
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          subtotal?: number | null
          system_price?: number | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          agent_margin?: number | null
          agent_price?: number | null
          amount_paid?: number | null
          booking_code?: string | null
          client_consent?: boolean | null
          client_id?: string | null
          client_name?: string
          client_phone?: string
          client_signature?: string | null
          client_signed_at?: string | null
          commission_created?: boolean
          completion_percent?: number | null
          created_at?: string
          created_by_name?: string | null
          created_by_role?: string | null
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_approval_status?: string
          discount_approved_at?: string | null
          discount_approved_by?: string | null
          discount_reason?: string | null
          discount_requested_at?: string | null
          discount_type?: string | null
          discount_value?: number
          id?: string
          last_modified_at?: string | null
          last_modified_by?: string | null
          last_modified_by_name?: string | null
          line_items?: Json | null
          local_id?: string | null
          location?: string
          mpesa_code?: string | null
          payment_date?: string | null
          price?: number
          quantity?: string | null
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service_date?: string
          service_id?: string
          size_sqm?: number | null
          staff_signature?: string | null
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          subtotal?: number | null
          system_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          booking_count: number
          client_code: string | null
          created_at: string
          created_by: string
          created_by_role: string
          full_name: string
          id: string
          last_booking_date: string | null
          local_id: string | null
          location: string | null
          notes: string | null
          phone: string
          status: string
          total_spend: number
          updated_at: string
          user_id: string | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          booking_count?: number
          client_code?: string | null
          created_at?: string
          created_by: string
          created_by_role?: string
          full_name: string
          id?: string
          last_booking_date?: string | null
          local_id?: string | null
          location?: string | null
          notes?: string | null
          phone: string
          status?: string
          total_spend?: number
          updated_at?: string
          user_id?: string | null
          whatsapp_number?: string | null
        }
        Update: {
          booking_count?: number
          client_code?: string | null
          created_at?: string
          created_by?: string
          created_by_role?: string
          full_name?: string
          id?: string
          last_booking_date?: string | null
          local_id?: string | null
          location?: string | null
          notes?: string | null
          phone?: string
          status?: string
          total_spend?: number
          updated_at?: string
          user_id?: string | null
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      commissions: {
        Row: {
          agent_id: string
          amount: number
          bonus_amount: number
          booking_id: string
          created_at: string
          id: string
          tier_at_time: Database["public"]["Enums"]["commission_tier"]
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          amount?: number
          bonus_amount?: number
          booking_id: string
          created_at?: string
          id?: string
          tier_at_time?: Database["public"]["Enums"]["commission_tier"]
        }
        Update: {
          agent_id?: string
          amount?: number
          bonus_amount?: number
          booking_id?: string
          created_at?: string
          id?: string
          tier_at_time?: Database["public"]["Enums"]["commission_tier"]
        }
        Relationships: [
          {
            foreignKeyName: "commissions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_feedback: {
        Row: {
          agent_id: string | null
          agent_name: string | null
          booking_id: string | null
          client_id: string | null
          client_name: string
          comment: string | null
          created_at: string
          id: string
          is_complaint: boolean
          local_id: string | null
          rating: number
          service_name: string | null
          submitted_by: string | null
          submitted_by_role: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          agent_name?: string | null
          booking_id?: string | null
          client_id?: string | null
          client_name: string
          comment?: string | null
          created_at?: string
          id?: string
          is_complaint?: boolean
          local_id?: string | null
          rating: number
          service_name?: string | null
          submitted_by?: string | null
          submitted_by_role?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_name?: string | null
          booking_id?: string | null
          client_id?: string | null
          client_name?: string
          comment?: string | null
          created_at?: string
          id?: string
          is_complaint?: boolean
          local_id?: string | null
          rating?: number
          service_name?: string | null
          submitted_by?: string | null
          submitted_by_role?: string | null
        }
        Relationships: []
      }
      customer_notifications: {
        Row: {
          body: string | null
          client_id: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_notifications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          amount: number
          booking_id: string | null
          client_id: string | null
          client_location: string | null
          client_name: string | null
          client_phone: string | null
          created_at: string
          created_by: string
          created_by_name: string
          created_by_role: string
          department: string | null
          description: string | null
          document_number: string
          document_type: string
          id: string
          invoice_id: string | null
          line_items: Json | null
          payment_reason: string | null
          payment_status: string | null
          quantity: string | null
          quotation_id: string | null
          salesperson_name: string | null
          service_name: string | null
          staff_name: string | null
          status: string
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          booking_id?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name?: string | null
          client_phone?: string | null
          created_at?: string
          created_by: string
          created_by_name: string
          created_by_role?: string
          department?: string | null
          description?: string | null
          document_number: string
          document_type?: string
          id?: string
          invoice_id?: string | null
          line_items?: Json | null
          payment_reason?: string | null
          payment_status?: string | null
          quantity?: string | null
          quotation_id?: string | null
          salesperson_name?: string | null
          service_name?: string | null
          staff_name?: string | null
          status?: string
          unit_price?: number | null
        }
        Update: {
          amount?: number
          booking_id?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name?: string | null
          client_phone?: string | null
          created_at?: string
          created_by?: string
          created_by_name?: string
          created_by_role?: string
          department?: string | null
          description?: string | null
          document_number?: string
          document_type?: string
          id?: string
          invoice_id?: string | null
          line_items?: Json | null
          payment_reason?: string | null
          payment_status?: string | null
          quantity?: string | null
          quotation_id?: string | null
          salesperson_name?: string | null
          service_name?: string | null
          staff_name?: string | null
          status?: string
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_compensation: {
        Row: {
          bank_account_number: string | null
          bank_branch: string | null
          bank_name: string | null
          basic_salary: number
          created_at: string
          effective_date: string
          employee_id: string
          housing_levy_exempt: boolean
          id: string
          kra_pin: string | null
          mpesa_number: string | null
          nssf_exempt: boolean
          nssf_number: string | null
          paye_exempt: boolean
          payment_method: string
          shif_exempt: boolean
          shif_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_account_number?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          basic_salary?: number
          created_at?: string
          effective_date?: string
          employee_id: string
          housing_levy_exempt?: boolean
          id?: string
          kra_pin?: string | null
          mpesa_number?: string | null
          nssf_exempt?: boolean
          nssf_number?: string | null
          paye_exempt?: boolean
          payment_method?: string
          shif_exempt?: boolean
          shif_number?: string | null
          updated_at?: string
        }
        Update: {
          bank_account_number?: string | null
          bank_branch?: string | null
          bank_name?: string | null
          basic_salary?: number
          created_at?: string
          effective_date?: string
          employee_id?: string
          housing_levy_exempt?: boolean
          id?: string
          kra_pin?: string | null
          mpesa_number?: string | null
          nssf_exempt?: boolean
          nssf_number?: string | null
          paye_exempt?: boolean
          payment_method?: string
          shif_exempt?: boolean
          shif_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_compensation_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_employment: {
        Row: {
          contract_reference: string | null
          created_at: string
          department_id: string | null
          employee_id: string
          employment_status: string | null
          employment_type: string | null
          end_date: string | null
          id: string
          notes: string | null
          position_id: string | null
          salary_amount: number | null
          salary_frequency: string | null
          start_date: string | null
          supervisor_employee_id: string | null
          work_location: string | null
        }
        ComputedFields: never
        Insert: {
          contract_reference?: string | null
          created_at?: string
          department_id?: string | null
          employee_id: string
          employment_status?: string | null
          employment_type?: string | null
          end_date?: string | null
          id?: string
          notes?: string | null
          position_id?: string | null
          salary_amount?: number | null
          salary_frequency?: string | null
          start_date?: string | null
          supervisor_employee_id?: string | null
          work_location?: string | null
        }
        Update: {
          contract_reference?: string | null
          created_at?: string
          department_id?: string | null
          employee_id?: string
          employment_status?: string | null
          employment_type?: string | null
          end_date?: string | null
          id?: string
          notes?: string | null
          position_id?: string | null
          salary_amount?: number | null
          salary_frequency?: string | null
          start_date?: string | null
          supervisor_employee_id?: string | null
          work_location?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_employment_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_employment_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_employment_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "hr_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_employment_supervisor_employee_id_fkey"
            columns: ["supervisor_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_pay_components: {
        Row: {
          amount: number
          created_at: string
          employee_id: string
          id: string
          is_active: boolean
          is_taxable: boolean
          kind: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          employee_id: string
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          kind: string
          name: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          employee_id?: string
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          kind?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_pay_components_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_timeline: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          event_title: string
          event_type: string
          id: string
          reference_id: string | null
          reference_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          event_title: string
          event_type: string
          id?: string
          reference_id?: string | null
          reference_type?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          event_title?: string
          event_type?: string
          id?: string
          reference_id?: string | null
          reference_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_timeline_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          alternate_phone: string | null
          county: string | null
          created_at: string
          date_of_birth: string | null
          department_id: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relationship: string | null
          employee_code: string
          employment_status: string
          employment_type: string | null
          first_name: string
          full_name: string | null
          gender: string | null
          hire_date: string | null
          id: string
          last_name: string
          manager_id: string | null
          marital_status: string | null
          middle_name: string | null
          national_id: string | null
          notes: string | null
          phone: string | null
          photo_url: string | null
          physical_address: string | null
          position_id: string | null
          probation_end_date: string | null
          termination_date: string | null
          town: string | null
          updated_at: string
          user_id: string | null
          work_location: string | null
        }
        ComputedFields: never
        Insert: {
          alternate_phone?: string | null
          county?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          employee_code: string
          employment_status?: string
          employment_type?: string | null
          first_name: string
          full_name?: string | null
          gender?: string | null
          hire_date?: string | null
          id?: string
          last_name: string
          manager_id?: string | null
          marital_status?: string | null
          middle_name?: string | null
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          photo_url?: string | null
          physical_address?: string | null
          position_id?: string | null
          probation_end_date?: string | null
          termination_date?: string | null
          town?: string | null
          updated_at?: string
          user_id?: string | null
          work_location?: string | null
        }
        Update: {
          alternate_phone?: string | null
          county?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relationship?: string | null
          employee_code?: string
          employment_status?: string
          employment_type?: string | null
          first_name?: string
          full_name?: string | null
          gender?: string | null
          hire_date?: string | null
          id?: string
          last_name?: string
          manager_id?: string | null
          marital_status?: string | null
          middle_name?: string | null
          national_id?: string | null
          notes?: string | null
          phone?: string | null
          photo_url?: string | null
          physical_address?: string | null
          position_id?: string | null
          probation_end_date?: string | null
          termination_date?: string | null
          town?: string | null
          updated_at?: string
          user_id?: string | null
          work_location?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "hr_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string
          date: string
          description: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          created_at?: string
          created_by: string
          date?: string
          description?: string | null
          id?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string
          date?: string
          description?: string | null
          id?: string
        }
        Relationships: []
      }
      hr_departments: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          manager_employee_id: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          manager_employee_id?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          manager_employee_id?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_departments_manager_fk"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_positions: {
        Row: {
          code: string | null
          created_at: string
          department_id: string | null
          description: string | null
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          department_id?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          department_id?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_positions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
        ]
      }
      income_records: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          booking_id: string | null
          client_id: string | null
          created_at: string
          created_by: string
          date: string
          description: string | null
          discount_amount: number
          discount_approval_comment: string | null
          discount_reason: string | null
          id: string
          invoice_id: string | null
          mpesa_code: string | null
          payment_method: string
          service: string | null
          source: string
          status: string
          subtotal: number | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          booking_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by: string
          date?: string
          description?: string | null
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          id?: string
          invoice_id?: string | null
          mpesa_code?: string | null
          payment_method?: string
          service?: string | null
          source?: string
          status?: string
          subtotal?: number | null
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          booking_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string
          date?: string
          description?: string | null
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          id?: string
          invoice_id?: string | null
          mpesa_code?: string | null
          payment_method?: string
          service?: string | null
          source?: string
          status?: string
          subtotal?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "income_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          booking_id: string | null
          client_id: string | null
          client_name: string
          client_phone: string | null
          created_at: string
          created_by: string
          date: string
          discount_amount: number
          discount_approval_comment: string | null
          discount_reason: string | null
          due_date: string | null
          id: string
          invoice_number: string
          line_items: Json | null
          local_id: string | null
          mpesa_code: string | null
          notes: string | null
          payment_date: string | null
          payment_status: string
          salesperson_id: string | null
          salesperson_name: string | null
          salesperson_role: string | null
          service: string
          subtotal: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id?: string | null
          client_id?: string | null
          client_name: string
          client_phone?: string | null
          created_at?: string
          created_by: string
          date?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          due_date?: string | null
          id?: string
          invoice_number: string
          line_items?: Json | null
          local_id?: string | null
          mpesa_code?: string | null
          notes?: string | null
          payment_date?: string | null
          payment_status?: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service: string
          subtotal?: number | null
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          client_id?: string | null
          client_name?: string
          client_phone?: string | null
          created_at?: string
          created_by?: string
          date?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string
          line_items?: Json | null
          local_id?: string | null
          mpesa_code?: string | null
          notes?: string | null
          payment_date?: string | null
          payment_status?: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service?: string
          subtotal?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mass_email_logs: {
        Row: {
          created_at: string
          email_id: string
          error_message: string | null
          id: string
          recipient_email: string
          recipient_id: string
          recipient_role: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          error_message?: string | null
          id?: string
          recipient_email: string
          recipient_id: string
          recipient_role: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          email_id?: string
          error_message?: string | null
          id?: string
          recipient_email?: string
          recipient_id?: string
          recipient_role?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "mass_email_logs_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "mass_emails"
            referencedColumns: ["id"]
          },
        ]
      }
      mass_emails: {
        Row: {
          audience_type: string
          body: string
          created_at: string
          created_by: string
          id: string
          scheduled_at: string | null
          sent_at: string | null
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          audience_type?: string
          body: string
          created_at?: string
          created_by: string
          id?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          subject: string
        }
        Update: {
          audience_type?: string
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          is_read: boolean
          message: string
          sender_id: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          sender_id: string
          sender_role: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          sender_id?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notice_acknowledgements: {
        Row: {
          acknowledged_at: string
          id: string
          ip_address: string | null
          notice_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          id?: string
          ip_address?: string | null
          notice_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          id?: string
          ip_address?: string | null
          notice_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notice_acknowledgements_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: false
            referencedRelation: "notices"
            referencedColumns: ["id"]
          },
        ]
      }
      notices: {
        Row: {
          acknowledgement_deadline: string | null
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          is_active: boolean
          is_blocking: boolean
          is_pinned: boolean
          link_label: string | null
          link_url: string | null
          message: string
          open_in_new_tab: boolean
          priority: Database["public"]["Enums"]["notice_priority"]
          requires_acknowledgement: boolean
          target_role: Database["public"]["Enums"]["notice_target_role"]
          title: string
        }
        ComputedFields: never
        Insert: {
          acknowledgement_deadline?: string | null
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          is_blocking?: boolean
          is_pinned?: boolean
          link_label?: string | null
          link_url?: string | null
          message: string
          open_in_new_tab?: boolean
          priority?: Database["public"]["Enums"]["notice_priority"]
          requires_acknowledgement?: boolean
          target_role?: Database["public"]["Enums"]["notice_target_role"]
          title: string
        }
        Update: {
          acknowledgement_deadline?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          is_blocking?: boolean
          is_pinned?: boolean
          link_label?: string | null
          link_url?: string | null
          message?: string
          open_in_new_tab?: boolean
          priority?: Database["public"]["Enums"]["notice_priority"]
          requires_acknowledgement?: boolean
          target_role?: Database["public"]["Enums"]["notice_target_role"]
          title?: string
        }
        Relationships: []
      }
      payout_requests: {
        Row: {
          admin_notes: string | null
          agent_id: string
          amount: number
          id: string
          processed_at: string | null
          requested_at: string
          status: Database["public"]["Enums"]["payout_status"]
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          agent_id: string
          amount: number
          id?: string
          processed_at?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["payout_status"]
        }
        Update: {
          admin_notes?: string | null
          agent_id?: string
          amount?: number
          id?: string
          processed_at?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["payout_status"]
        }
        Relationships: []
      }
      payroll_items: {
        Row: {
          adjustment_note: string | null
          basic_salary: number
          bonus: number
          created_at: string
          deductions_breakdown: NonNullable<Json>
          department_name: string | null
          earnings_breakdown: NonNullable<Json>
          employee_code: string | null
          employee_id: string
          employee_name: string | null
          employer_housing_levy: number
          employer_nssf: number
          gross_salary: number
          housing_levy_amount: number
          id: string
          kra_pin: string | null
          net_paye: number
          net_salary: number
          nssf_tier1: number
          nssf_tier2: number
          other_deductions: number
          overtime: number
          paye_before_relief: number
          payment_account: string | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          payroll_run_id: string
          personal_relief: number
          position_title: string | null
          shif_amount: number
          taxable_pay: number
          total_allowances: number
          total_deductions: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adjustment_note?: string | null
          basic_salary?: number
          bonus?: number
          created_at?: string
          deductions_breakdown?: NonNullable<Json>
          department_name?: string | null
          earnings_breakdown?: NonNullable<Json>
          employee_code?: string | null
          employee_id: string
          employee_name?: string | null
          employer_housing_levy?: number
          employer_nssf?: number
          gross_salary?: number
          housing_levy_amount?: number
          id?: string
          kra_pin?: string | null
          net_paye?: number
          net_salary?: number
          nssf_tier1?: number
          nssf_tier2?: number
          other_deductions?: number
          overtime?: number
          paye_before_relief?: number
          payment_account?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          payroll_run_id: string
          personal_relief?: number
          position_title?: string | null
          shif_amount?: number
          taxable_pay?: number
          total_allowances?: number
          total_deductions?: number
          updated_at?: string
        }
        Update: {
          adjustment_note?: string | null
          basic_salary?: number
          bonus?: number
          created_at?: string
          deductions_breakdown?: NonNullable<Json>
          department_name?: string | null
          earnings_breakdown?: NonNullable<Json>
          employee_code?: string | null
          employee_id?: string
          employee_name?: string | null
          employer_housing_levy?: number
          employer_nssf?: number
          gross_salary?: number
          housing_levy_amount?: number
          id?: string
          kra_pin?: string | null
          net_paye?: number
          net_salary?: number
          nssf_tier1?: number
          nssf_tier2?: number
          other_deductions?: number
          overtime?: number
          paye_before_relief?: number
          payment_account?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          payroll_run_id?: string
          personal_relief?: number
          position_title?: string | null
          shif_amount?: number
          taxable_pay?: number
          total_allowances?: number
          total_deductions?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          employee_count: number
          end_date: string
          id: string
          notes: string | null
          paid_at: string | null
          pay_date: string | null
          payment_reference: string | null
          payroll_code: string
          period_month: number
          period_year: number
          start_date: string
          status: string
          total_deductions: number
          total_employer_cost: number
          total_gross: number
          total_net: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          employee_count?: number
          end_date: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          pay_date?: string | null
          payment_reference?: string | null
          payroll_code: string
          period_month: number
          period_year: number
          start_date: string
          status?: string
          total_deductions?: number
          total_employer_cost?: number
          total_gross?: number
          total_net?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          employee_count?: number
          end_date?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          pay_date?: string | null
          payment_reference?: string | null
          payroll_code?: string
          period_month?: number
          period_year?: number
          start_date?: string
          status?: string
          total_deductions?: number
          total_employer_cost?: number
          total_gross?: number
          total_net?: number
          updated_at?: string
        }
        Relationships: []
      }
      pest_areas_treated: {
        Row: {
          area_name: string
          created_at: string
          id: string
          notes: string | null
          pest_job_id: string
        }
        ComputedFields: never
        Insert: {
          area_name: string
          created_at?: string
          id?: string
          notes?: string | null
          pest_job_id: string
        }
        Update: {
          area_name?: string
          created_at?: string
          id?: string
          notes?: string | null
          pest_job_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pest_areas_treated_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_certificates: {
        Row: {
          amount_paid: number
          certificate_number: string
          chemicals_summary: string | null
          client_id: string | null
          client_location: string | null
          client_name: string
          client_phone: string | null
          client_signature: string | null
          client_signed_at: string | null
          created_at: string
          free_revisit_eligible: boolean
          generated_by: string
          generated_by_name: string | null
          generated_by_role: string | null
          id: string
          invoice_id: string | null
          invoice_number: string | null
          mpesa_code: string | null
          payment_date: string | null
          pest_job_id: string
          safety_recommendations: string | null
          staff_signature: string | null
          staff_signed_at: string | null
          staff_signed_name: string | null
          treatment_summary: string | null
          warranty_days: number
          warranty_expiry: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          certificate_number: string
          chemicals_summary?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          free_revisit_eligible?: boolean
          generated_by: string
          generated_by_name?: string | null
          generated_by_role?: string | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          mpesa_code?: string | null
          payment_date?: string | null
          pest_job_id: string
          safety_recommendations?: string | null
          staff_signature?: string | null
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          treatment_summary?: string | null
          warranty_days?: number
          warranty_expiry?: string | null
        }
        Update: {
          amount_paid?: number
          certificate_number?: string
          chemicals_summary?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name?: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          free_revisit_eligible?: boolean
          generated_by?: string
          generated_by_name?: string | null
          generated_by_role?: string | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          mpesa_code?: string | null
          payment_date?: string | null
          pest_job_id?: string
          safety_recommendations?: string | null
          staff_signature?: string | null
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          treatment_summary?: string | null
          warranty_days?: number
          warranty_expiry?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pest_certificates_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_chemical_usage: {
        Row: {
          chemical_name: string
          created_at: string
          dosage: string | null
          id: string
          local_id: string | null
          pest_job_id: string
          quantity: number
          technician_id: string | null
          technician_name: string | null
          treatment_id: string | null
          unit: string | null
          used_on: string
        }
        ComputedFields: never
        Insert: {
          chemical_name: string
          created_at?: string
          dosage?: string | null
          id?: string
          local_id?: string | null
          pest_job_id: string
          quantity?: number
          technician_id?: string | null
          technician_name?: string | null
          treatment_id?: string | null
          unit?: string | null
          used_on?: string
        }
        Update: {
          chemical_name?: string
          created_at?: string
          dosage?: string | null
          id?: string
          local_id?: string | null
          pest_job_id?: string
          quantity?: number
          technician_id?: string | null
          technician_name?: string | null
          treatment_id?: string | null
          unit?: string | null
          used_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "pest_chemical_usage_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pest_chemical_usage_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "pest_treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_followups: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          followup_type: string
          id: string
          local_id: string | null
          notes: string | null
          pest_job_id: string
          scheduled_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          followup_type?: string
          id?: string
          local_id?: string | null
          notes?: string | null
          pest_job_id: string
          scheduled_date: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          followup_type?: string
          id?: string
          local_id?: string | null
          notes?: string | null
          pest_job_id?: string
          scheduled_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pest_followups_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_inspections: {
        Row: {
          affected_areas: string | null
          client_observations: string | null
          created_at: string
          id: string
          infestation_level: string | null
          inspected_at: string
          inspected_by: string | null
          local_id: string | null
          pest_job_id: string
          pest_type: string | null
          technician_notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affected_areas?: string | null
          client_observations?: string | null
          created_at?: string
          id?: string
          infestation_level?: string | null
          inspected_at?: string
          inspected_by?: string | null
          local_id?: string | null
          pest_job_id: string
          pest_type?: string | null
          technician_notes?: string | null
          updated_at?: string
        }
        Update: {
          affected_areas?: string | null
          client_observations?: string | null
          created_at?: string
          id?: string
          infestation_level?: string | null
          inspected_at?: string
          inspected_by?: string | null
          local_id?: string | null
          pest_job_id?: string
          pest_type?: string | null
          technician_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pest_inspections_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_jobs: {
        Row: {
          booking_id: string | null
          client_id: string | null
          client_location: string | null
          client_name: string
          client_phone: string | null
          client_signature: string | null
          client_signed_at: string | null
          created_at: string
          created_by: string
          created_by_name: string | null
          created_by_role: string | null
          id: string
          infestation_level: string | null
          invoice_id: string | null
          job_number: string | null
          local_id: string | null
          notes: string | null
          pest_type: string | null
          price: number
          service_date: string
          status: string
          technician_id: string | null
          technician_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          created_by: string
          created_by_name?: string | null
          created_by_role?: string | null
          id?: string
          infestation_level?: string | null
          invoice_id?: string | null
          job_number?: string | null
          local_id?: string | null
          notes?: string | null
          pest_type?: string | null
          price?: number
          service_date?: string
          status?: string
          technician_id?: string | null
          technician_name?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          client_id?: string | null
          client_location?: string | null
          client_name?: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          created_by?: string
          created_by_name?: string | null
          created_by_role?: string | null
          id?: string
          infestation_level?: string | null
          invoice_id?: string | null
          job_number?: string | null
          local_id?: string | null
          notes?: string | null
          pest_type?: string | null
          price?: number
          service_date?: string
          status?: string
          technician_id?: string | null
          technician_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pest_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          kind: string
          local_id: string | null
          pest_job_id: string
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          local_id?: string | null
          pest_job_id: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          local_id?: string | null
          pest_job_id?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pest_photos_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pest_treatments: {
        Row: {
          client_acknowledged: boolean
          created_at: string
          equipment_used: string | null
          id: string
          local_id: string | null
          notes: string | null
          performed_at: string
          performed_by: string | null
          performed_by_name: string | null
          pest_job_id: string
          ppe_used: string | null
          safety_instructions: string | null
          treatment_method: string | null
        }
        ComputedFields: never
        Insert: {
          client_acknowledged?: boolean
          created_at?: string
          equipment_used?: string | null
          id?: string
          local_id?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          performed_by_name?: string | null
          pest_job_id: string
          ppe_used?: string | null
          safety_instructions?: string | null
          treatment_method?: string | null
        }
        Update: {
          client_acknowledged?: boolean
          created_at?: string
          equipment_used?: string | null
          id?: string
          local_id?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          performed_by_name?: string | null
          pest_job_id?: string
          ppe_used?: string | null
          safety_instructions?: string | null
          treatment_method?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pest_treatments_pest_job_id_fkey"
            columns: ["pest_job_id"]
            isOneToOne: false
            referencedRelation: "pest_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_edit_requests: {
        Row: {
          created_at: string
          id: string
          proposed_data: NonNullable<Json>
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_notes: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          proposed_data: NonNullable<Json>
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_notes?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          proposed_data?: NonNullable<Json>
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_notes?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_online: boolean
          last_seen: string | null
          mpesa_number: string
          phone: string
          referral_code: string | null
          status: Database["public"]["Enums"]["agent_status"]
          town_estate: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          is_online?: boolean
          last_seen?: string | null
          mpesa_number: string
          phone: string
          referral_code?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
          town_estate: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_online?: boolean
          last_seen?: string | null
          mpesa_number?: string
          phone?: string
          referral_code?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
          town_estate?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quotations: {
        Row: {
          client_name: string
          client_phone: string
          created_at: string
          created_by: string
          created_by_name: string
          created_by_role: string
          discount_amount: number
          discount_approval_comment: string | null
          discount_reason: string | null
          id: string
          line_items: Json | null
          local_id: string | null
          price: number
          quotation_number: string
          salesperson_id: string | null
          salesperson_name: string | null
          salesperson_role: string | null
          service_date: string | null
          service_name: string
          subtotal: number | null
        }
        ComputedFields: never
        Insert: {
          client_name: string
          client_phone: string
          created_at?: string
          created_by: string
          created_by_name: string
          created_by_role?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          id?: string
          line_items?: Json | null
          local_id?: string | null
          price: number
          quotation_number: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service_date?: string | null
          service_name: string
          subtotal?: number | null
        }
        Update: {
          client_name?: string
          client_phone?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          created_by_role?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          id?: string
          line_items?: Json | null
          local_id?: string | null
          price?: number
          quotation_number?: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          salesperson_role?: string | null
          service_date?: string | null
          service_name?: string
          subtotal?: number | null
        }
        Relationships: []
      }
      service_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      service_certificates: {
        Row: {
          amount_paid: number
          booking_id: string
          certificate_number: string
          client_id: string | null
          client_location: string | null
          client_name: string
          client_phone: string | null
          client_signature: string | null
          client_signed_at: string | null
          created_at: string
          date_created: string
          discount_amount: number
          discount_approval_comment: string | null
          discount_reason: string | null
          document_reference: string | null
          generated_by: string
          generated_by_name: string | null
          generated_by_role: string | null
          id: string
          invoice_id: string | null
          invoice_number: string | null
          line_items: Json | null
          local_id: string | null
          mpesa_code: string
          payment_date: string
          services: string | null
          signature_bypass_reason: string | null
          signature_bypassed: boolean
          signature_bypassed_at: string | null
          signature_bypassed_by: string | null
          signature_bypassed_by_name: string | null
          staff_signature: string
          staff_signed_at: string | null
          staff_signed_name: string | null
          subtotal: number | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          booking_id: string
          certificate_number: string
          client_id?: string | null
          client_location?: string | null
          client_name: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          date_created?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          document_reference?: string | null
          generated_by: string
          generated_by_name?: string | null
          generated_by_role?: string | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          line_items?: Json | null
          local_id?: string | null
          mpesa_code: string
          payment_date: string
          services?: string | null
          signature_bypass_reason?: string | null
          signature_bypassed?: boolean
          signature_bypassed_at?: string | null
          signature_bypassed_by?: string | null
          signature_bypassed_by_name?: string | null
          staff_signature: string
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          subtotal?: number | null
        }
        Update: {
          amount_paid?: number
          booking_id?: string
          certificate_number?: string
          client_id?: string | null
          client_location?: string | null
          client_name?: string
          client_phone?: string | null
          client_signature?: string | null
          client_signed_at?: string | null
          created_at?: string
          date_created?: string
          discount_amount?: number
          discount_approval_comment?: string | null
          discount_reason?: string | null
          document_reference?: string | null
          generated_by?: string
          generated_by_name?: string | null
          generated_by_role?: string | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          line_items?: Json | null
          local_id?: string | null
          mpesa_code?: string
          payment_date?: string
          services?: string | null
          signature_bypass_reason?: string | null
          signature_bypassed?: boolean
          signature_bypassed_at?: string | null
          signature_bypassed_by?: string | null
          signature_bypassed_by_name?: string | null
          staff_signature?: string
          staff_signed_at?: string | null
          staff_signed_name?: string | null
          subtotal?: number | null
        }
        Relationships: []
      }
      services: {
        Row: {
          base_price: number
          category: string
          commission_eligible: boolean
          created_at: string
          description: string | null
          dropdown_options: Json | null
          estimated_duration: string | null
          gallery_images: NonNullable<Json>
          id: string
          image_url: string | null
          input_type: string
          is_active: boolean
          name: string
          price_per_sqm: number
          pricing_model: string
          pricing_unit: string
          requires_size_input: boolean
          service_code: string | null
          service_features: NonNullable<Json>
          short_description: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          category?: string
          commission_eligible?: boolean
          created_at?: string
          description?: string | null
          dropdown_options?: Json | null
          estimated_duration?: string | null
          gallery_images?: NonNullable<Json>
          id?: string
          image_url?: string | null
          input_type?: string
          is_active?: boolean
          name: string
          price_per_sqm?: number
          pricing_model?: string
          pricing_unit?: string
          requires_size_input?: boolean
          service_code?: string | null
          service_features?: NonNullable<Json>
          short_description?: string | null
          updated_at?: string
        }
        Update: {
          base_price?: number
          category?: string
          commission_eligible?: boolean
          created_at?: string
          description?: string | null
          dropdown_options?: Json | null
          estimated_duration?: string | null
          gallery_images?: NonNullable<Json>
          id?: string
          image_url?: string | null
          input_type?: string
          is_active?: boolean
          name?: string
          price_per_sqm?: number
          pricing_model?: string
          pricing_unit?: string
          requires_size_input?: boolean
          service_code?: string | null
          service_features?: NonNullable<Json>
          short_description?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      signature_tokens: {
        Row: {
          booking_id: string
          client_id: string | null
          created_at: string
          created_by: string
          expires_at: string
          id: string
          token: string
          used: boolean
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          client_id?: string | null
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          token: string
          used?: boolean
        }
        Update: {
          booking_id?: string
          client_id?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          token?: string
          used?: boolean
        }
        Relationships: []
      }
      smtp_settings: {
        Row: {
          from_email: string
          from_name: string
          id: string
          smtp_host: string
          smtp_pass: string
          smtp_port: number
          smtp_user: string
          updated_at: string
          updated_by: string | null
          use_tls: boolean
        }
        ComputedFields: never
        Insert: {
          from_email?: string
          from_name?: string
          id?: string
          smtp_host?: string
          smtp_pass?: string
          smtp_port?: number
          smtp_user?: string
          updated_at?: string
          updated_by?: string | null
          use_tls?: boolean
        }
        Update: {
          from_email?: string
          from_name?: string
          id?: string
          smtp_host?: string
          smtp_pass?: string
          smtp_port?: number
          smtp_user?: string
          updated_at?: string
          updated_by?: string | null
          use_tls?: boolean
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          category: string
          id: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          category: string
          id?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          category?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_ledger: {
        Row: {
          agent_id: string
          amount: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          type: Database["public"]["Enums"]["ledger_type"]
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          type: Database["public"]["Enums"]["ledger_type"]
        }
        Update: {
          agent_id?: string
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          type?: Database["public"]["Enums"]["ledger_type"]
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_profile_edit: { Args: { request_id: string }; Returns: undefined }
      build_service_code: { Args: { _name: string }; Returns: string }
      get_profile_status: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["agent_status"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_super: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      next_booking_code: { Args: Record<PropertyKey, never>; Returns: string }
      next_certificate_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_client_code: { Args: Record<PropertyKey, never>; Returns: string }
      next_employee_code: { Args: Record<PropertyKey, never>; Returns: string }
      next_expense_voucher_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_fuel_voucher_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_pest_certificate_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_quotation_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_receipt_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_salary_voucher_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_service_code: {
        Args: { _exclude_id?: string; _name: string }
        Returns: string
      }
      notify_customer: {
        Args: {
          _body: string
          _client_id: string
          _link: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      owns_client: {
        Args: { _client_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      agent_status: "pending" | "approved" | "suspended"
      app_role: "agent" | "admin" | "super_admin"
      booking_status:
        | "pending"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "fully_confirmed"
        | "draft"
      commission_tier: "bronze" | "silver" | "gold"
      ledger_type: "credit" | "debit"
      notice_priority: "normal" | "important" | "urgent"
      notice_target_role: "agent" | "admin" | "all"
      payout_status: "pending" | "approved" | "rejected"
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
      agent_status: ["pending", "approved", "suspended"],
      app_role: ["agent", "admin", "super_admin"],
      booking_status: [
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "fully_confirmed",
        "draft",
      ],
      commission_tier: ["bronze", "silver", "gold"],
      ledger_type: ["credit", "debit"],
      notice_priority: ["normal", "important", "urgent"],
      notice_target_role: ["agent", "admin", "all"],
      payout_status: ["pending", "approved", "rejected"],
    },
  },
} as const
