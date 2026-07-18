import { create } from 'zustand'

// Deliberately not persisted: the staff access token must not survive an app
// restart (PIN re-entry is the intended re-auth path), but it does need to be
// readable from whatever screen the staff lands on after PIN verification.
export interface StaffSession {
  name: string
  email: string
  access_token: string
}

export interface StaffSessionState {
  staffSession: StaffSession | null
  setStaffSession: (session: StaffSession) => void
  clearStaffSession: () => void
}

export const useStaffSessionStore = create<StaffSessionState>((set) => ({
  staffSession: null,
  setStaffSession: (staffSession) => set({ staffSession }),
  clearStaffSession: () => set({ staffSession: null }),
}))
