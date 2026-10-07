import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useManagerStore } from '../store/staff'
import { useStaffSessionStore, StaffSession } from '../store/staffSession'
import StaffAuthModal from '../components/StaffAuthModal'
import api from '@/lib/api'

type OrderItem = {
  name: string
  variant?: string | null
  price: number
  quantity: number
}

type Order = {
  _id?: string
  id?: string
  status: string
  items: OrderItem[]
  // Food total. total_price also includes tax / delivery / platform fees,
  // which aren't the restaurant's money, so the card shows items_price.
  items_price: number
  otp?: string | null
  // Only set for take-away orders; used to tell them apart from delivery
  // orders, which the restaurant can't mark "delivered" for directly.
  pickup_time?: string | null
  delivery_address?: {
    full_address: string
    landmark?: string | null
    city: string
  } | null
}

type TableReservation = {
  _id?: string
  id?: string
  status: string
  reservation_time: string
  number_of_people: number
  special_requests?: string | null
  booking_charges: number
}

type Tab = 'food' | 'table'

// The next status(es) a restaurant can move an order to from its current
// status, mirrored from the transitions the server enforces.
const NEXT_ACTIONS: Record<string, { label: string; status: string; style: string; destructive?: boolean }[]> = {
  pending: [
    { label: 'Accept', status: 'accepted', style: 'bg-blue-600 active:bg-blue-700' },
    { label: 'Reject', status: 'rejected', style: 'bg-red-600 active:bg-red-700', destructive: true },
  ],
  accepted: [
    { label: 'Start Preparing', status: 'preparing', style: 'bg-indigo-600 active:bg-indigo-700' },
    { label: 'Cancel', status: 'cancelled', style: 'bg-red-600 active:bg-red-700', destructive: true },
  ],
  preparing: [
    { label: 'Mark Ready', status: 'ready_for_pickup', style: 'bg-purple-600 active:bg-purple-700' },
    { label: 'Cancel', status: 'cancelled', style: 'bg-red-600 active:bg-red-700', destructive: true },
  ],
}

// Mirrors TABLE_RESERVATION_TRANSITIONS enforced by the server.
const RESERVATION_NEXT_ACTIONS: Record<string, { label: string; status: string; style: string; destructive?: boolean }[]> = {
  pending: [
    { label: 'Accept', status: 'accepted', style: 'bg-blue-600 active:bg-blue-700' },
    { label: 'Reject', status: 'rejected', style: 'bg-red-600 active:bg-red-700', destructive: true },
  ],
  accepted: [
    { label: 'Cancel', status: 'cancelled', style: 'bg-red-600 active:bg-red-700', destructive: true },
  ],
}

// Colour each status so staff can triage the list at a glance without reading text.
const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  accepted: 'bg-blue-100 text-blue-700',
  preparing: 'bg-indigo-100 text-indigo-700',
  ready_for_pickup: 'bg-purple-100 text-purple-700',
  driver_assigned: 'bg-cyan-100 text-cyan-700',
  out_for_delivery: 'bg-teal-100 text-teal-700',
  delivered: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
}

const formatStatus = (status: string) =>
  status.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-700'
  return (
    <View className={`rounded-full px-3 py-1 ${style}`}>
      <Text className={`text-xs font-semibold ${style}`}>{formatStatus(status)}</Text>
    </View>
  )
}

function OrderCard({
  order,
  updating,
  onUpdateStatus,
}: {
  order: Order
  updating: boolean
  onUpdateStatus: (orderId: string, status: string) => void
}) {
  const orderId = order._id ?? order.id ?? ''
  const isTakeAway = Boolean(order.pickup_time)

  let actions = NEXT_ACTIONS[order.status] ?? []
  // Only the restaurant marks a take-away order delivered on pickup; a
  // delivery order's ready_for_pickup -> ... progression belongs to the
  // delivery-partner flow, so no action is offered here.
  if (order.status === 'ready_for_pickup' && isTakeAway) {
    actions = [{ label: 'Mark Picked Up', status: 'delivered', style: 'bg-green-600 active:bg-green-700' }]
  }

  return (
    <View className='gap-3 rounded-2xl bg-white p-4 shadow-sm border border-gray-100'>
      <View className='flex-row items-start justify-between'>
        <View>
          <Text className='text-xs font-semibold uppercase tracking-wide text-gray-400'>Order</Text>
          <Text className='font-medium text-gray-900'>#{orderId.slice(-6).toUpperCase()}</Text>
        </View>
        <StatusBadge status={order.status} />
      </View>

      <View className='gap-1'>
        {order.items.map((item, i) => (
          <View key={i} className='flex-row items-center justify-between'>
            <Text className='flex-1 text-sm text-gray-700' numberOfLines={1}>
              {item.quantity}× {item.name}
              {item.variant ? ` (${item.variant})` : ''}
            </Text>
            <Text className='text-sm text-gray-500'>₹{item.price * item.quantity}</Text>
          </View>
        ))}
      </View>

      {order.delivery_address && (
        <Text className='text-xs text-gray-400' numberOfLines={2}>
          {order.delivery_address.full_address}
          {order.delivery_address.landmark ? `, ${order.delivery_address.landmark}` : ''}
        </Text>
      )}

      <View className='flex-row items-center justify-between border-t border-gray-100 pt-3'>
        {order.otp ? (
          <Text className='text-xs text-gray-500'>OTP <Text className='font-semibold text-gray-900'>{order.otp}</Text></Text>
        ) : (
          <View />
        )}
        <Text className='font-semibold text-gray-900'>₹{order.items_price}</Text>
      </View>

      {order.status === 'ready_for_pickup' && !isTakeAway && (
        <Text className='text-xs text-gray-400'>Waiting for delivery partner pickup</Text>
      )}

      {actions.length > 0 && (
        <View className='flex-row gap-2 pt-1'>
          {actions.map((action) => (
            <Pressable
              key={action.status}
              disabled={updating}
              onPress={() => onUpdateStatus(orderId, action.status)}
              className={`flex-1 items-center rounded-xl px-4 py-2.5 ${action.style} ${updating ? 'opacity-50' : ''}`}
            >
              <Text className='font-semibold text-white'>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

function ReservationCard({
  reservation,
  updating,
  onUpdateStatus,
}: {
  reservation: TableReservation
  updating: boolean
  onUpdateStatus: (reservationId: string, status: string) => void
}) {
  const reservationId = reservation._id ?? reservation.id ?? ''
  const reservationDate = new Date(reservation.reservation_time)
  const dateLabel = Number.isNaN(reservationDate.getTime())
    ? reservation.reservation_time
    : reservationDate.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
  const actions = RESERVATION_NEXT_ACTIONS[reservation.status] ?? []

  return (
    <View className='gap-3 rounded-2xl bg-white p-4 shadow-sm border border-gray-100'>
      <View className='flex-row items-start justify-between'>
        <View>
          <Text className='text-xs font-semibold uppercase tracking-wide text-gray-400'>Reservation</Text>
          <Text className='font-medium text-gray-900'>#{reservationId.slice(-6).toUpperCase()}</Text>
        </View>
        <StatusBadge status={reservation.status} />
      </View>

      <View className='gap-1'>
        <Text className='text-sm text-gray-700'>{dateLabel}</Text>
        <Text className='text-sm text-gray-500'>
          {reservation.number_of_people} {reservation.number_of_people === 1 ? 'guest' : 'guests'}
        </Text>
        {reservation.special_requests ? (
          <Text className='text-xs text-gray-400' numberOfLines={2}>{reservation.special_requests}</Text>
        ) : null}
      </View>

      <View className='flex-row items-center justify-end border-t border-gray-100 pt-3'>
        <Text className='font-semibold text-gray-900'>₹{reservation.booking_charges}</Text>
      </View>

      {actions.length > 0 && (
        <View className='flex-row gap-2 pt-1'>
          {actions.map((action) => (
            <Pressable
              key={action.status}
              disabled={updating}
              onPress={() => onUpdateStatus(reservationId, action.status)}
              className={`flex-1 items-center rounded-xl px-4 py-2.5 ${action.style} ${updating ? 'opacity-50' : ''}`}
            >
              <Text className='font-semibold text-white'>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

// An update the user tapped before a staff identity was verified; replayed
// automatically once the StaffAuthModal resolves with a fresh staffSession.
type PendingAction =
  | { kind: 'order'; id: string; status: string }
  | { kind: 'reservation'; id: string; status: string }

export default function Orders() {
  const router = useRouter()
  const { manager, clearManager } = useManagerStore()
  const { staffSession, setStaffSession, clearStaffSession } = useStaffSessionStore()

  const [tab, setTab] = useState<Tab>('food')
  const [orders, setOrders] = useState<Order[]>([])
  const [reservations, setReservations] = useState<TableReservation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)
  const [updatingReservationId, setUpdatingReservationId] = useState<string | null>(null)
  const [staffModalVisible, setStaffModalVisible] = useState(false)
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

  const storeId = manager?.store?.id

  // Viewing the board only needs the manager to be signed in; a staff PIN is
  // only required to actually change an order/reservation's status.
  const fetchOrders = useCallback(async () => {
    if (!storeId || !manager?.access_token) return
    setError('')
    try {
      const res = await api(`/orders/restaurant/${storeId}`, 'GET', undefined, manager.access_token)
      setOrders(res.orders ?? [])
      setReservations(res.reservations ?? [])
    } catch (e: any) {
      if (e.status === 401) {
        clearManager()
        clearStaffSession()
        router.replace('/')
        return
      }
      setError(e.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [storeId, manager?.access_token, clearManager, clearStaffSession, router])

  const runPendingAction = useCallback(
    async (action: PendingAction, token: string) => {
      if (action.kind === 'order') {
        setUpdatingOrderId(action.id)
        try {
          await api(`/orders/${action.id}/status`, 'PUT', { status: action.status }, token)
          await fetchOrders()
        } catch (e: any) {
          if (e.status === 401) {
            clearStaffSession()
            setPendingAction(action)
            setStaffModalVisible(true)
            return
          }
          Alert.alert('Could not update order', e.message)
        } finally {
          setUpdatingOrderId(null)
        }
      } else {
        setUpdatingReservationId(action.id)
        try {
          await api(`/food/table-booking/${action.id}/update-status`, 'PUT', { status: action.status }, token)
          await fetchOrders()
        } catch (e: any) {
          if (e.status === 401) {
            clearStaffSession()
            setPendingAction(action)
            setStaffModalVisible(true)
            return
          }
          Alert.alert('Could not update reservation', e.message)
        } finally {
          setUpdatingReservationId(null)
        }
      }
    },
    [fetchOrders, clearStaffSession]
  )

  // Entry point for every status change: verify (or reuse) a staff identity
  // before it ever reaches the API.
  const requestAction = useCallback(
    (action: PendingAction) => {
      if (!staffSession) {
        setPendingAction(action)
        setStaffModalVisible(true)
        return
      }
      runPendingAction(action, staffSession.access_token)
    },
    [staffSession, runPendingAction]
  )

  const handleStaffVerified = useCallback(
    (session: StaffSession) => {
      setStaffSession(session)
      setStaffModalVisible(false)
      if (pendingAction) {
        const action = pendingAction
        setPendingAction(null)
        runPendingAction(action, session.access_token)
      }
    },
    [pendingAction, runPendingAction, setStaffSession]
  )

  const closeStaffModal = useCallback(() => {
    setStaffModalVisible(false)
    setPendingAction(null)
  }, [])

  const confirmUpdateOrderStatus = useCallback(
    (orderId: string, status: string) => {
      const action: PendingAction = { kind: 'order', id: orderId, status }
      if (status === 'rejected' || status === 'cancelled') {
        Alert.alert(
          formatStatus(status) === 'Rejected' ? 'Reject order?' : 'Cancel order?',
          'This cannot be undone.',
          [
            { text: 'Back', style: 'cancel' },
            { text: formatStatus(status), style: 'destructive', onPress: () => requestAction(action) },
          ]
        )
        return
      }
      requestAction(action)
    },
    [requestAction]
  )

  const confirmUpdateReservationStatus = useCallback(
    (reservationId: string, status: string) => {
      const action: PendingAction = { kind: 'reservation', id: reservationId, status }
      if (status === 'rejected' || status === 'cancelled') {
        Alert.alert(
          formatStatus(status) === 'Rejected' ? 'Reject reservation?' : 'Cancel reservation?',
          'This cannot be undone.',
          [
            { text: 'Back', style: 'cancel' },
            { text: formatStatus(status), style: 'destructive', onPress: () => requestAction(action) },
          ]
        )
        return
      }
      requestAction(action)
    },
    [requestAction]
  )

  // Guard the route: without a manager session there is nothing to show, so
  // send them back to the login flow.
  useFocusEffect(
    useCallback(() => {
      if (!manager) router.replace('/')
    }, [manager, router])
  )

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const onRefresh = () => {
    setRefreshing(true)
    fetchOrders()
  }

  const signOut = () => {
    clearStaffSession()
    clearManager()
    router.replace('/')
  }

  return (
    <SafeAreaView className='flex-1 bg-gray-50'>
      <View className='flex-row items-center justify-between px-6 py-4'>
        <View>
          <Text className='text-2xl font-semibold text-gray-900'>Orders</Text>
          {(manager?.store?.name || staffSession?.name) && (
            <Text className='text-sm text-gray-500'>
              {manager?.store?.name}
              {manager?.store?.name && staffSession?.name ? ' · ' : ''}
              {staffSession?.name}
            </Text>
          )}
        </View>
        <View className='flex-row items-center gap-1'>
          <Pressable onPress={onRefresh} disabled={refreshing} className='p-2'>
            {refreshing ? (
              <ActivityIndicator size='small' className='text-blue-500' />
            ) : (
              <SymbolView
                name={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
                size={20}
                tintColor='#2563eb'
              />
            )}
          </Pressable>
          <Pressable onPress={signOut} className='p-2'>
            <SymbolView
              name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
              size={20}
              tintColor='#2563eb'
            />
          </Pressable>
        </View>
      </View>

      <View className='flex-row gap-2 px-6 pb-4'>
        <Pressable
          onPress={() => setTab('food')}
          className={`flex-1 items-center rounded-xl py-2.5 ${tab === 'food' ? 'bg-gray-900' : 'bg-gray-100'}`}
        >
          <Text className={`font-semibold ${tab === 'food' ? 'text-white' : 'text-gray-500'}`}>Food</Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('table')}
          className={`flex-1 items-center rounded-xl py-2.5 ${tab === 'table' ? 'bg-gray-900' : 'bg-gray-100'}`}
        >
          <Text className={`font-semibold ${tab === 'table' ? 'text-white' : 'text-gray-500'}`}>Table Booking</Text>
        </Pressable>
      </View>

      {loading ? (
        <View className='flex-1 items-center justify-center'>
          <ActivityIndicator size='large' className='text-blue-500' />
        </View>
      ) : error !== '' ? (
        <View className='flex-1 items-center justify-center gap-3 px-6'>
          <Text className='text-center text-sm text-red-500'>{error}</Text>
          <Pressable onPress={fetchOrders} className='rounded-xl bg-blue-600 px-5 py-2.5 active:bg-blue-700'>
            <Text className='font-semibold text-white'>Retry</Text>
          </Pressable>
        </View>
      ) : tab === 'food' ? (
        <FlatList
          data={orders}
          keyExtractor={(item, i) => item._id ?? item.id ?? String(i)}
          renderItem={({ item }) => {
            const itemId = item._id ?? item.id ?? ''
            return (
              <OrderCard
                order={item}
                updating={updatingOrderId === itemId}
                onUpdateStatus={confirmUpdateOrderStatus}
              />
            )
          }}
          contentContainerClassName='gap-3 px-6 pb-6'
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className='items-center justify-center py-24'>
              <Text className='text-sm text-gray-400'>No active orders</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={reservations}
          keyExtractor={(item, i) => item._id ?? item.id ?? String(i)}
          renderItem={({ item }) => {
            const itemId = item._id ?? item.id ?? ''
            return (
              <ReservationCard
                reservation={item}
                updating={updatingReservationId === itemId}
                onUpdateStatus={confirmUpdateReservationStatus}
              />
            )
          }}
          contentContainerClassName='gap-3 px-6 pb-6'
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className='items-center justify-center py-24'>
              <Text className='text-sm text-gray-400'>No table reservations</Text>
            </View>
          }
        />
      )}

      <StaffAuthModal
        visible={staffModalVisible}
        onClose={closeStaffModal}
        onVerified={handleStaffVerified}
      />
    </SafeAreaView>
  )
}