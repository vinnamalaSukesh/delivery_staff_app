export interface StoreDetails {
  id: string
  name: string
  city: string
  store_type: string
}

export interface ManagerSession {
  id: string
  name: string
  email: string
  phone: string
  roles: string[]
  access_token: string
  refresh_token: string
  store: StoreDetails | null
}

export interface StaffMember {
  staff_role_id: string
  name: string
  email: string
  blocked: boolean
  pin_set: boolean
}
