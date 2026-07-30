import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useManagerStore } from '../store/staff'
import { useStaffSessionStore, StaffSession } from '../store/staffSession'
import { useConfigStore } from '../store/config'
import { StaffMember } from '../types/staff'
import api from '../lib/api'

const PIN_LENGTH = 4
const DEFAULT_THEME = '#2563eb'

function PinInput({ value, onChangeText }: { value: string; onChangeText: (text: string) => void }) {
  const inputRef = useRef<TextInput>(null)
  const [isFocused, setIsFocused] = useState(false)
  const activeIndex = Math.min(value.length, PIN_LENGTH - 1)

  return (
    <Pressable onPress={() => inputRef.current?.focus()} className='flex-row justify-between'>
      {Array.from({ length: PIN_LENGTH }).map((_, i) => (
        <View
          key={i}
          className={`h-16 w-16 rounded-2xl items-center justify-center ${
            isFocused && i === activeIndex
              ? 'border-2 border-blue-600 bg-blue-50'
              : value[i]
                  ? 'border-2 border-gray-900 bg-white'
                  : 'border border-gray-200 bg-white'
          }`}
        >
          <Text className='text-2xl font-semibold text-gray-900'>{value[i] ? '•' : ''}</Text>
        </View>
      ))}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, '').slice(0, PIN_LENGTH))}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        keyboardType='number-pad'
        maxLength={PIN_LENGTH}
        className='absolute h-14 w-full opacity-0'
      />
    </Pressable>
  )
}

type StaffStage = 'list' | 'password' | 'set_pin' | 'pin'

type StaffAuthModalProps = {
  visible: boolean
  onClose: () => void
  onVerified: (session: StaffSession) => void
}

// Shown whenever an action needs a verified staff identity (e.g. updating an
// order) and there is no active staffSession yet. Lets a manager's device be
// shared across staff: pick a name, prove it's them (PIN, or password once to
// set a PIN), and the caller resumes with the resulting session.
export default function StaffAuthModal({ visible, onClose, onVerified }: StaffAuthModalProps) {
  const router = useRouter()
  const { manager, clearManager } = useManagerStore()
  const { config } = useConfigStore()
  const theme = config?.theme || DEFAULT_THEME

  const [staff, setStaff] = useState<StaffMember[]>([])
  const [staffLoading, setStaffLoading] = useState(false)
  const [staffError, setStaffError] = useState('')

  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null)
  const [stage, setStage] = useState<StaffStage>('list')
  const [password, setPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [newPinConfirm, setNewPinConfirm] = useState('')
  const [pinEntry, setPinEntry] = useState('')
  const [verifyToken, setVerifyToken] = useState<string | null>(null)
  const [formError, setFormError] = useState('')
  const [formLoading, setFormLoading] = useState(false)
  const [passwordVerified, setPasswordVerified] = useState(false)

  const managerLoggedOut = () => {
    clearManager()
    onClose()
    router.replace('/')
  }

  const fetchStaff = async () => {
    if (!manager?.access_token) return
    setStaffLoading(true)
    setStaffError('')
    try {
      const res = await api('/auth/store-manager/staff', 'GET', undefined, manager.access_token)
      setStaff(res.staff)
    } catch (e: any) {
      if (e.status === 401) {
        managerLoggedOut()
      } else {
        setStaffError(e.message)
      }
    } finally {
      setStaffLoading(false)
    }
  }

  useEffect(() => {
    if (visible) fetchStaff()
  }, [visible, manager?.access_token])

  const resetSelection = () => {
    setSelectedStaff(null)
    setStage('list')
    setVerifyToken(null)
    setPassword('')
    setNewPin('')
    setNewPinConfirm('')
    setPinEntry('')
    setFormError('')
    setPasswordVerified(false)
  }

  const handleClose = () => {
    resetSelection()
    onClose()
  }

  const selectStaffMember = (member: StaffMember) => {
    if (member.blocked) return
    setSelectedStaff(member)
    setStage(member.pin_set ? 'pin' : 'password')
    setPassword('')
    setNewPin('')
    setNewPinConfirm('')
    setPinEntry('')
    setFormError('')
    setPasswordVerified(false)
  }

  const submitStaffPassword = async () => {
    if (!selectedStaff || !manager) return
    setFormError('')
    setFormLoading(true)
    try {
      const res = await api('/auth/staff/verify', 'POST', { email: selectedStaff.email, password }, manager.access_token)
      setVerifyToken(res.verify_token)
      setPasswordVerified(true)
      setStage('set_pin')
      setPassword('')
    } catch (e: any) {
      if (e.status === 401) {
        managerLoggedOut()
        return
      }
      setFormError(e.message)
    } finally {
      setFormLoading(false)
    }
  }

  const submitNewPin = async () => {
    if (!selectedStaff || !manager || !verifyToken) return
    if (newPin.length !== PIN_LENGTH || newPin !== newPinConfirm) {
      setFormError('PINs do not match')
      return
    }
    setFormError('')
    setFormLoading(true)
    try {
      await api('/auth/staff/set_pin', 'POST', { email: selectedStaff.email, pin: newPin, verify_token: verifyToken }, manager.access_token)
      resetSelection()
      fetchStaff()
    } catch (e: any) {
      if (e.status === 401) {
        managerLoggedOut()
        return
      }
      setFormError(e.message)
    } finally {
      setFormLoading(false)
    }
  }

  const submitPinEntry = async () => {
    if (!selectedStaff || !manager) return
    setFormError('')
    setFormLoading(true)
    try {
      const res = await api('/auth/staff/pin_verify', 'POST', { email: selectedStaff.email, pin: pinEntry }, manager.access_token)
      const session: StaffSession = { name: selectedStaff.name, email: selectedStaff.email, access_token: res.access_token }
      resetSelection()
      onVerified(session)
    } catch (e: any) {
      if (e.status === 401) {
        managerLoggedOut()
        return
      }
      setFormError(e.message)
      setPinEntry('')
      fetchStaff()
    } finally {
      setFormLoading(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType='fade' onRequestClose={handleClose}>
      <View className='flex-1 items-center justify-center bg-black/40 p-6'>
        <View className='w-full max-w-sm gap-4 rounded-2xl bg-white p-5 shadow-sm'>
          {stage === 'list' && (
            <>
              <View className='gap-1'>
                <Text className='text-xl font-semibold text-gray-900'>Who's updating this?</Text>
                <Text className='text-sm text-gray-500'>Select your name to continue</Text>
              </View>

              {staffLoading && <ActivityIndicator />}
              {staffError !== '' && <Text className='text-sm text-red-500'>{staffError}</Text>}

              <View className='gap-2 w-full' style={{ maxHeight: 320 }}>
                {staff.map((member) => (
                  <Pressable
                    key={member.staff_role_id}
                    onPress={() => selectStaffMember(member)}
                    disabled={member.blocked}
                    className={`flex-row items-center gap-3 rounded-2xl bg-white p-3 border ${member.blocked ? 'border-red-100 bg-red-50' : 'border-gray-100'}`}
                  >
                    <View className={`h-10 w-10 items-center justify-center rounded-full ${member.blocked ? 'bg-red-100' : 'bg-blue-100'}`}>
                      <Text className={`font-semibold ${member.blocked ? 'text-red-500' : 'text-blue-600'}`}>
                        {member.name?.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View className='flex-1'>
                      <Text className={`font-medium ${member.blocked ? 'text-red-400' : 'text-gray-900'}`}>{member.name}</Text>
                      <Text className={`text-sm ${member.blocked ? 'text-red-300' : 'text-gray-500'}`}>{member.email}</Text>
                    </View>
                    {member.blocked && <Text className='text-xs font-semibold text-red-500'>Blocked</Text>}
                  </Pressable>
                ))}
                {!staffLoading && staff.length === 0 && staffError === '' && (
                  <Text className='text-sm text-gray-400'>No staff found for this store</Text>
                )}
              </View>

              <Pressable onPress={handleClose} className='items-center py-1'>
                <Text className='text-sm text-gray-400'>Cancel</Text>
              </Pressable>
            </>
          )}

          {stage === 'password' && (
            <>
              <View className='gap-1'>
                <Text className='text-xl font-semibold text-gray-900'>Confirm password</Text>
                <Text className='text-sm text-gray-500'>Enter {selectedStaff?.name}'s password to set up a PIN</Text>
              </View>
              <TextInput value={password} onChangeText={setPassword}
                className='w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-gray-900'
                placeholder='Password'
                placeholderTextColor='#9ca3af'
                secureTextEntry
              />
              {formError !== '' && <Text className='text-sm text-red-500'>{formError}</Text>}
              <Pressable onPress={submitStaffPassword} disabled={formLoading} style={{ backgroundColor: theme }} className='items-center rounded-xl py-3'>
                {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Continue</Text>}
              </Pressable>
              <Pressable onPress={resetSelection} className='items-center py-1'>
                <Text className='text-sm text-gray-400'>Back</Text>
              </Pressable>
            </>
          )}

          {stage === 'set_pin' && (
            <>
              {passwordVerified && (
                <Text className='text-sm font-medium text-green-600'>✓ Password verified</Text>
              )}
              <View className='gap-1'>
                <Text className='text-xl font-semibold text-gray-900'>Set a PIN</Text>
                <Text className='text-sm text-gray-500'>Choose a PIN for {selectedStaff?.name} to quickly switch into this account</Text>
              </View>
              <View className='gap-2'>
                <Text className='text-xs font-medium text-gray-500'>PIN</Text>
                <PinInput value={newPin} onChangeText={setNewPin} />
              </View>
              <View className='gap-2'>
                <Text className='text-xs font-medium text-gray-500'>Confirm PIN</Text>
                <PinInput value={newPinConfirm} onChangeText={setNewPinConfirm} />
              </View>
              {formError !== '' && <Text className='text-sm text-red-500'>{formError}</Text>}
              <Pressable onPress={submitNewPin} disabled={formLoading} style={{ backgroundColor: theme }} className='items-center rounded-xl py-3'>
                {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Save</Text>}
              </Pressable>
              <Pressable onPress={handleClose} className='items-center py-1'>
                <Text className='text-sm text-gray-400'>Cancel</Text>
              </Pressable>
            </>
          )}

          {stage === 'pin' && (
            <>
              <View className='gap-1'>
                <Text className='text-xl font-semibold text-gray-900'>Enter PIN</Text>
                <Text className='text-sm text-gray-500'>{selectedStaff?.name}</Text>
              </View>
              <PinInput value={pinEntry} onChangeText={setPinEntry} />
              {formError !== '' && <Text className='text-sm text-red-500'>{formError}</Text>}
              <Pressable onPress={submitPinEntry} disabled={formLoading || pinEntry.length !== PIN_LENGTH} style={{ backgroundColor: theme, opacity: pinEntry.length !== PIN_LENGTH ? 0.5 : 1 }} className='items-center rounded-xl py-3'>
                {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Unlock</Text>}
              </Pressable>
              <Pressable onPress={resetSelection} className='items-center py-1'>
                <Text className='text-sm text-gray-400'>Back</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  )
}
