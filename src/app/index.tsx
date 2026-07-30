import { ActivityIndicator, Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router'
import api from '../lib/api'
import { useEffect, useState } from 'react';
import Login from './login';
import { useConfigStore } from '../store/config'
import { useManagerStore } from '../store/staff'

export default function HomeScreen() {
  const [backendActive, setBackendActive] = useState(false)
  const { config, setConfig } = useConfigStore()
  const { manager } = useManagerStore()

  useEffect(() => {
    let cancelled = false

    const checkBackendActive = async () => {
      try {
        const res = await api('/')
        console.log(res)
        if (cancelled) return
        setBackendActive(true)
        clearInterval(intervalId)
      } catch (err) {
        if (cancelled) return
        setBackendActive(false)
      }
    }

    const getConfig = async () => {
      try{
        const res = await api("/config")
        setConfig(res)
      }
      catch(e){
        console.log('error fetching config',e)
      }
    }

    getConfig()
    checkBackendActive()
    const intervalId = setInterval(checkBackendActive, 5000)

    return () => {
      cancelled = true
      clearInterval(intervalId)
    }
  }, [])

  if(!backendActive)
  return (
    <SafeAreaView className="flex-1 justify-center items-center">
      <View className='flex-1 justify-center items-center gap-4'>
        <Image
          source={config?.app_logo ? { uri: config.app_logo } : require('../../assets/satva-logo.png')}
          className='h-16 w-16'
        />
        <ActivityIndicator size="large" color={config?.theme || '#2563eb'}/>
      </View>
    </SafeAreaView>
  )
  if (manager) {
    return <Redirect href='/orders' />
  }

  return(
    <Login/>
  )
}