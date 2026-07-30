import { useState } from 'react'
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useManagerStore } from '../store/staff'
import { useConfigStore } from '../store/config'
import api from '@/lib/api'

const DEFAULT_THEME = '#2563eb'

function Login() {
  const router = useRouter()
  const { setManager } = useManagerStore()
  const { config } = useConfigStore()
  const theme = config?.theme || DEFAULT_THEME

  const [managerEmail, setManagerEmail] = useState('')
  const [managerPassword, setManagerPassword] = useState('')
  const [managerError, setManagerError] = useState('')
  const [managerLoading, setManagerLoading] = useState(false)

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
      setManagerEmail('')
      setManagerPassword('')
      router.replace('/orders')
    } catch (e: any) {
      setManagerError(e.message)
    } finally {
      setManagerLoading(false)
    }
  }

  return (
    <SafeAreaView className='flex-1 items-center bg-gray-50 p-6 w-full'>
      <Image
        source={config?.app_logo ? { uri: config.app_logo } : require('../../assets/satva-logo.png')}
        className='h-20 w-20'
      />
      {config?.app_name && (
        <Text className='mt-2 text-lg font-semibold text-gray-900'>{config.app_name}</Text>
      )}

      <View className='w-full max-w-sm gap-6 flex-1 justify-center'>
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

          <Pressable onPress={managerLogin} disabled={managerLoading} style={{ backgroundColor: theme }} className='items-center rounded-xl py-3'>
            {managerLoading ? <ActivityIndicator color='white'/> : <Text className='font-semibold text-white'>Login</Text>}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  )
}

export default Login
