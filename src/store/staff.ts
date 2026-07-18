import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware'
import { ManagerSession } from '../types/staff'

// Manager tokens are the highest-value secret on a shared device (they unlock the
// staff roster and PIN flows), so they go in the Keychain/Keystore-backed SecureStore
// rather than plain AsyncStorage. Staff sessions are intentionally never persisted here.
const secureStorage: StateStorage = {
  getItem: (name) => SecureStore.getItemAsync(name),
  setItem: (name, value) => SecureStore.setItemAsync(name, value),
  removeItem: (name) => SecureStore.deleteItemAsync(name),
}

export interface ManagerState {
  manager: ManagerSession | null
  setManager: (manager: ManagerSession) => void
  clearManager: () => void
}

export const useManagerStore = create<ManagerState>()(
  persist(
    (set) => ({
      manager: null,
      setManager: (manager: ManagerSession) => set({ manager }),
      clearManager: () => set({ manager: null }),
    }),
    {
      name: 'manager-session',
      storage: createJSONStorage(() => secureStorage),
    }
  )
)
