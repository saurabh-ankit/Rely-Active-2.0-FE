import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { Archive, Bell, BellOff, CheckCheck, Loader2, Volume2, VolumeX } from 'lucide-react'
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'framer-motion'
import { EmptyState } from '@/components/common/EmptyState'
import { ListSkeleton } from '@/components/ui/skeleton'
import {
  useArchiveNotificationMutation,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationCountQuery,
} from '@/hooks/react-query/notifications'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import type { NotificationItem } from '@/lib/types/notification'
import { cn } from '@/lib/utils'
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  wasPushReceivedRecently,
} from '@/utils/notificationSound'
import { useLocationStore } from '@/lib/stores/locationStore'
import { notifySuccess } from '@/utils/toast'

interface NotificationBellProps {
  onOpen?: () => void
}

const LIST_QUERY = { page: 1, limit: 12, status: 'ALL' as const }

function timeAgo(value?: string | null): string {
  if (!value) return 'just now'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'just now'
  return formatDistanceToNow(parsed, { addSuffix: true })
}

/** When a notification happened, for newest-first ordering (0 if unknown). */
function notificationTime(item: NotificationItem): number {
  const parsed = new Date(item.event?.occurredAt || item.createdAt || '').getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

function severityClass(severity?: string | null): string {
  if (severity === 'CRITICAL') return 'border-rose-200 bg-rose-50'
  if (severity === 'WARNING') return 'border-amber-200 bg-amber-50'
  return 'border-gray-200 bg-white'
}

export function NotificationBell({ onOpen }: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(isNotificationSoundEnabled)
  const navigate = useNavigate()

  const unreadCountQuery = useUnreadNotificationCountQuery()
  const notificationsQuery = useNotificationsQuery(isOpen, LIST_QUERY)

  const markReadMutation = useMarkNotificationReadMutation()
  const markAllReadMutation = useMarkAllNotificationsReadMutation()
  const archiveMutation = useArchiveNotificationMutation()

  const unreadCount = unreadCountQuery.data?.data.unreadCount ?? 0

  // Ring the bell (a short swing) whenever the unread count goes up, from push or the periodic check alike.
  const [bellScope, animateBell] = useAnimate<HTMLSpanElement>()
  const reduceMotion = useReducedMotion()
  const shakeFromCount = useRef<number | null>(null)
  useEffect(() => {
    if (!unreadCountQuery.isSuccess) return
    const previous = shakeFromCount.current
    shakeFromCount.current = unreadCount
    if (previous === null || unreadCount <= previous || reduceMotion || !bellScope.current) return
    animateBell(bellScope.current, { rotate: [0, -18, 15, -11, 8, -4, 0] }, { duration: 0.8, ease: 'easeInOut' })
  }, [unreadCount, unreadCountQuery.isSuccess, reduceMotion, animateBell, bellScope])

  // Fallback when a push never reaches this tab: the 30-second check still alerts the user
  const lastUnreadCount = useRef<number | null>(null)
  useEffect(() => {
    if (!unreadCountQuery.isSuccess) return
    const previous = lastUnreadCount.current
    lastUnreadCount.current = unreadCount
    if (previous === null || unreadCount <= previous || wasPushReceivedRecently()) return
    const added = unreadCount - previous
    playNotificationSound()
    notifySuccess('New notification', added > 1 ? `${added} new updates` : 'You have a new update.')
  }, [unreadCount, unreadCountQuery.isSuccess])
  // Newest on top: the API already sorts this way; sorting again keeps the order right
  // even if items arrive out of order. The sort is stable, so ties keep the API order.
  const notifications = useMemo(
    () =>
      [...(notificationsQuery.data?.data.notifications ?? [])].sort(
        (a, b) => notificationTime(b) - notificationTime(a),
      ),
    [notificationsQuery.data?.data.notifications],
  )

  const toggleSound = () => {
    setNotificationSoundEnabled(!soundOn)
    setSoundOn(!soundOn)
  }

  const handleOpenChange = (next: boolean) => {
    setIsOpen(next)
    if (next) onOpen?.()
  }

  /**
   * Handles the full "tap a notification" flow:
   * mark it as read first, then follow the attached destination.
   */
  const handleNotificationClick = async (item: NotificationItem) => {
    if (item.status === 'UNREAD') {
      try {
        await markReadMutation.mutateAsync(item.id)
      } catch {
        // Keep navigation smooth even if the read-state call fails.
      }
    }

    const destination = item.event?.actionValue
    if (destination) {
      // The bell lists notifications of every property, but the page behind the link only opens the
      // active one's records, so open the notification's own property first.
      const eventLocationId = item.event?.locationId
      if (item.event?.module === 'EXPENSES' && eventLocationId) {
        const { selectedLocationId, accessibleLocations, setSelectedLocation } = useLocationStore.getState()
        const property = accessibleLocations.find((l) => l.id === eventLocationId)
        if (property && selectedLocationId !== eventLocationId) {
          setSelectedLocation(property.id, property.property_name)
        }
      }
      navigate(destination)
      setIsOpen(false)
    }
  }

  const handleArchive = async (event: React.MouseEvent, item: NotificationItem) => {
    event.stopPropagation()
    try {
      await archiveMutation.mutateAsync(item.id)
    } catch {
      // Quiet fail: archived state can be retried from the same card.
    }
  }

  const busy =
    notificationsQuery.isFetching ||
    markReadMutation.isPending ||
    markAllReadMutation.isPending ||
    archiveMutation.isPending

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        type="button"
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm border border-white/30 shadow-lg text-gray-700 transition-transform hover:scale-105 cursor-pointer"
        title="Notifications"
      >
        {/* Swings from the top, like a real bell */}
        <span ref={bellScope} className="flex origin-top">
          <Bell className="h-5 w-5 text-gray-700" />
        </span>
        {unreadCount > 0 && (
          <span
            // Keyed by the count so each change pops the badge
            key={unreadCount}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white animate-in zoom-in-50 animation-duration-300 motion-reduce:animate-none"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="end"
        className="w-[360px] p-0 rounded-2xl border border-gray-200 bg-white shadow-2xl"
      >
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900">Notifications</h3>
            <p className="text-[11px] text-gray-500">{unreadCount} unread</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              type="button"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Turn notification sound off' : 'Turn notification sound on'}
              title={soundOn ? 'Sound on' : 'Sound off'}
              className="h-auto rounded-lg p-1.5 text-[#005390] bg-blue-50 hover:bg-blue-100 cursor-pointer"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-gray-500" />}
            </Button>
            <Button
              variant="ghost"
              type="button"
              onClick={() => markAllReadMutation.mutate(undefined)}
              disabled={unreadCount === 0 || markAllReadMutation.isPending}
              className="h-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#005390] bg-blue-50 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2">
          {notificationsQuery.isLoading ? (
            <div aria-busy="true">
              <span className="sr-only">Loading notifications...</span>
              <ListSkeleton rows={3} />
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={BellOff}
              size="sm"
              title="You're all caught up"
              description="New updates will appear here."
            />
          ) : (
            <AnimatePresence initial={true}>
              {notifications.map((item, index) => (
                <motion.div
                  key={item.id}
                  // Slide in one after another when the panel opens; slide out and close the gap when archived
                  layout
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0, transition: { delay: Math.min(index, 8) * 0.035, duration: 0.25 } }}
                  exit={{
                    opacity: 0,
                    x: 40,
                    height: 0,
                    marginBottom: 0,
                    paddingTop: 0,
                    paddingBottom: 0,
                    transition: { duration: 0.25 },
                  }}
                  className={cn(
                    'w-full text-left rounded-xl border p-3 mb-2 transition-colors hover:bg-gray-50 flex items-start justify-between gap-2',
                    severityClass(item.event?.severity),
                    item.status === 'UNREAD' ? 'ring-1 ring-blue-200' : 'opacity-90',
                  )}
                >
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className="flex-1 min-w-0 p-0 h-auto text-left justify-start items-start flex-col font-normal hover:bg-transparent cursor-pointer whitespace-normal"
                  >
                    <p className="text-[11px] font-black uppercase tracking-wide text-[#005390] truncate w-full">
                      {item.event?.module || 'SYSTEM'}
                    </p>
                    <p className="text-xs font-bold text-gray-900 line-clamp-1 w-full">
                      {item.event?.title || 'Notification'}
                    </p>
                    <p className="mt-1 text-[11px] text-gray-600 leading-relaxed line-clamp-2 w-full">
                      {item.event?.message || 'You have a new update.'}
                    </p>

                    <div className="mt-2 flex items-center justify-between w-full">
                      <span className="text-[10px] text-gray-400 font-semibold">
                        {timeAgo(item.event?.occurredAt || item.createdAt)}
                      </span>
                      <span className="text-[10px] text-gray-500 font-semibold truncate max-w-[160px]">
                        {item.event?.actorName || 'System'}
                      </span>
                    </div>
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-xs"
                    type="button"
                    onClick={(event) => handleArchive(event, item)}
                    disabled={archiveMutation.isPending}
                    className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Archive notification"
                    title="Archive"
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {busy && (
          <div className="px-3 py-2 border-t border-gray-100 text-[11px] text-gray-500 flex items-center gap-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Syncing...
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
