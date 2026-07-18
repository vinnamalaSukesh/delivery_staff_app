import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useManagerStore } from '../store/staff'
import { useStaffSessionStore } from '../store/staffSession'
import { StaffMember } from '@/types/staff'
import api from '@/lib/api'

const PIN_LENGTH = 4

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

type StaffStage = 'password' | 'set_pin' | 'pin' | null

function Login() {
  const router = useRouter()
  const { manager, setManager, clearManager } = useManagerStore()
  const { setStaffSession } = useStaffSessionStore()

  const [managerEmail, setManagerEmail] = useState('')
  const [managerPassword, setManagerPassword] = useState('')
  const [managerError, setManagerError] = useState('')
  const [managerLoading, setManagerLoading] = useState(false)

  const [staff, setStaff] = useState<StaffMember[]>([])
  const [staffLoading, setStaffLoading] = useState(false)
  const [staffError, setStaffError] = useState('')

  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null)
  const [stage, setStage] = useState<StaffStage>(null)
  const [password, setPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [newPinConfirm, setNewPinConfirm] = useState('')
  const [pinEntry, setPinEntry] = useState('')
  const [verifyToken, setVerifyToken] = useState<string | null>(null)
  const [formError, setFormError] = useState('')
  const [formLoading, setFormLoading] = useState(false)
  const [passwordVerified, setPasswordVerified] = useState(false)

  const fetchStaff = async (token: string) => {
    setStaffLoading(true)
    setStaffError('')
    try {
      const res = await api('/auth/store-manager/staff', 'GET', undefined, token)
      console.log(res)
      setStaff(res.staff)
    } catch (e: any) {
      if (e.status === 401) {
        clearManager()
        setStaff([])
      } else {
        setStaffError(e.message)
      }
    } finally {
      setStaffLoading(false)
    }
  }

  useEffect(() => {
    if (manager?.access_token) fetchStaff(manager.access_token)
  }, [manager?.access_token])

  const managerLogin = async () => {
    setManagerError('')
    setManagerLoading(true)
    try {
      const res = await api('/auth/store-manager/login', 'POST', { email: managerEmail, password: managerPassword })
      setManager({
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        phone: res.user.phone,
        roles: res.user.roles,
        access_token: res.access_token,
        refresh_token: res.refresh_token,
        store: res.store,
      })
      setStaff(res.staff)
      setManagerEmail('')
      setManagerPassword('')
    } catch (e: any) {
      setManagerError(e.message)
    } finally {
      setManagerLoading(false)
    }
  }

  const managerLogout = () => {
    clearManager()
    setStaff([])
  }

  const closeStaffModal = () => {
    setSelectedStaff(null)
    setStage(null)
    setVerifyToken(null)
    setPassword('')
    setNewPin('')
    setNewPinConfirm('')
    setPinEntry('')
    setFormError('')
    setPasswordVerified(false)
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
        managerLogout()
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
      closeStaffModal()
      fetchStaff(manager.access_token)
    } catch (e: any) {
      if (e.status === 401) {
        managerLogout()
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
      setStaffSession({ name: selectedStaff.name, email: selectedStaff.email, access_token: res.access_token })
      closeStaffModal()
      router.push('/orders')
    } catch (e: any) {
      if (e.status === 401) {
        managerLogout()
        return
      }
      setFormError(e.message)
      setPinEntry('')
      fetchStaff(manager.access_token)
    } finally {
      setFormLoading(false)
    }
  }

  return (
    <SafeAreaView className='flex-1 items-center bg-gray-50 p-6 w-full'>
      <Image source={require('../../assets/satva-logo.png')} className='h-20 w-20'/>

      <View className='w-full max-w-sm gap-6 flex-1 justify-center'>
        {!manager ? (
          <View className='gap-4 rounded-2xl bg-white p-5 shadow-sm border border-gray-100 w-full'>
            <View className='gap-1'>
              <Text className='text-2xl font-semibold text-gray-900'>Store manager login</Text>
              <Text className='text-sm text-gray-500'>Sign in with your work account</Text>
            </View>

            <TextInput value={managerEmail} onChangeText={setManagerEmail}
              className='w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-gray-900'
              placeholder='Email'
              placeholderTextColor='#9ca3af'
              autoCapitalize='none'
              keyboardType='email-address'
            />
            <TextInput value={managerPassword} onChangeText={setManagerPassword}
              className='w-full rounded-xl border border-gray-200 bg-gray-50 p-3 tracking-wide text-gray-900'
              placeholder='Password'
              placeholderTextColor='#9ca3af'
              secureTextEntry
            />

            {managerError !== '' && (
              <Text className='text-sm text-red-500'>{managerError}</Text>
            )}

            <Pressable onPress={managerLogin} disabled={managerLoading} className='items-center rounded-xl bg-blue-600 py-3 active:bg-blue-700'>
              {managerLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Login</Text>}
            </Pressable>
          </View>
        ) : (
          <View className='gap-3 w-full'>
            <View className='flex-row items-center justify-between'>
              <View>
                <Text className='text-xs font-semibold uppercase tracking-wide text-gray-400'>Signed in as</Text>
                <Text className='font-medium text-gray-900'>{manager.name}</Text>
                {manager.store && (
                  <Text className='text-sm text-gray-500'>{manager.store.name} · {manager.store.city}</Text>
                )}
              </View>
              <Pressable onPress={managerLogout} className='p-2'>
                <Text className='text-sm text-blue-600 font-medium'>Log out</Text>
              </Pressable>
            </View>

            <View className='flex-row items-center justify-between'>
              <Text className='text-xs font-semibold uppercase tracking-wide text-gray-400'>Staff</Text>
              <Pressable onPress={() => fetchStaff(manager.access_token)} className='p-1'>
                <Text className='text-sm text-blue-600 font-medium'>Refresh</Text>
              </Pressable>
            </View>

            {staffLoading && <ActivityIndicator/>}
            {staffError !== '' && <Text className='text-sm text-red-500'>{staffError}</Text>}

            <View className='gap-2 w-full'>
              {staff.map((member) => (
                <Pressable
                  key={member.staff_role_id}
                  onPress={() => selectStaffMember(member)}
                  disabled={member.blocked}
                  className={`flex-row items-center gap-3 rounded-2xl bg-white p-3 shadow-sm border border-gray-100 ${member.blocked ? 'opacity-50' : ''}`}
                >
                  <View className='h-10 w-10 items-center justify-center rounded-full bg-blue-100'>
                    <Text className='font-semibold text-blue-600'>
                      {member.name?.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View className='flex-1'>
                    <Text className='font-medium text-gray-900'>{member.name}</Text>
                    <Text className='text-sm text-gray-500'>{member.email}</Text>
                  </View>
                  {member.blocked && <Text className='text-xs font-medium text-red-500'>Blocked</Text>}
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </View>

      <Modal visible={selectedStaff !== null} transparent animationType='fade' onRequestClose={closeStaffModal}>
        <View className='flex-1 items-center justify-center bg-black/40 p-6'>
          <View className='w-full max-w-sm gap-4 rounded-2xl bg-white p-5 shadow-sm'>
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
                <Pressable onPress={submitStaffPassword} disabled={formLoading} className='items-center rounded-xl bg-blue-600 py-3 active:bg-blue-700'>
                  {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Continue</Text>}
                </Pressable>
                <Pressable onPress={closeStaffModal} className='items-center py-1'>
                  <Text className='text-sm text-gray-400'>Cancel</Text>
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
                <Pressable onPress={submitNewPin} disabled={formLoading} className='items-center rounded-xl bg-blue-600 py-3 active:bg-blue-700'>
                  {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Save</Text>}
                </Pressable>
                <Pressable onPress={closeStaffModal} className='items-center py-1'>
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
                <Pressable onPress={submitPinEntry} disabled={formLoading || pinEntry.length !== PIN_LENGTH} className='items-center rounded-xl bg-blue-600 py-3 active:bg-blue-700'>
                  {formLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Unlock</Text>}
                </Pressable>
                <Pressable onPress={closeStaffModal} className='items-center py-1'>
                  <Text className='text-sm text-gray-400'>Cancel</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

export default Login
