import { ActivityIndicator, Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../lib/api'
import { useEffect, useState } from 'react';
import Login from './login';
import { useConfigStore } from '../store/config'

export default function HomeScreen() {
  const [backendActive, setBackendActive] = useState(false)
  const { config, setConfig } = useConfigStore()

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
      <View className='flex-1 justify-center items-center'>
        <ActivityIndicator size="large" className='text-blue-500'/>
      </View>
    </SafeAreaView>
  )
  return(
    <Login/>
  )
}