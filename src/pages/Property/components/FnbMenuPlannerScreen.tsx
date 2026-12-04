import { useCallback, useEffect, useState } from 'react'
import {
  Calendar as CalendarIcon,
  Utensils,
  Sparkles,
  Send,
  Eye,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  RotateCcw,
  Copy,
  Sunrise,
  Sun,
  Coffee,
  Moon,
  IceCreamCone,
  type LucideIcon,
} from 'lucide-react'
import { getFileUrl } from '@/lib/utils'
import { notifyError, notifySuccess } from '@/utils/toast'
import { generateUUID } from '@/utils/uuid'
import { fnbService } from '@/lib/services/fnbService'
import { useLocationContext } from '@/hooks/useLocation'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { DishCatalogue, DishChip, DishPicker, MenuCell, type GridDish } from './FnbWeekMenuGrid'
import { Calendar } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'

interface Dish {
  id: string
  name: string
  category: string
  dietaryType: string
  basePrice: number
  imageUrl?: string
  image_url?: string
  photoUrl?: string
  photo_url?: string
}

const getDishImageUrl = (dishObj?: Dish | Record<string, unknown> | null): string | null => {
  if (!dishObj) return null
  const d = dishObj as Record<string, unknown>
  const url = d.imageUrl || d.image_url || d.photoUrl || d.photo_url
  if (typeof url === 'string' && url.trim()) {
    return getFileUrl(url.trim())
  }
  return null
}

type DayOfWeek = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'

interface PropertyMealSlot {
  id: string
  locId: string
  globalMealSlotId?: string
  name: string
  code?: string
  startTime: string
  endTime: string
  price: number
  isActive: boolean
}

interface PropertySpecialSlotDishInfo {
  id: string
  propertySpecialSlotId: string
  locId: string
  dishId: string
  price: number
  dish?: Dish
}

interface PropertySpecialSlotInfo {
  id: string
  globalSpecialSlotId: string
  locId: string
  name: string
  description?: string | null
  specialDishes?: PropertySpecialSlotDishInfo[]
}

interface MenuItem {
  id: string
  menuId?: string
  locId?: string
  dayOfWeek?: DayOfWeek | null
  date?: string | null
  isOverride?: boolean
  mealSlot?: string
  mealSlotId?: string | null
  dishId: string
  isOptional: boolean
  extraPrice: number
  notes?: string
  dish?: Dish
}

interface Menu {
  id: string
  locId: string
  title: string
  status: 'draft' | 'published' | 'archived'
  menuItems?: MenuItem[]
  items?: MenuItem[]
}

interface FnbMenuPlannerProps {
  locId: string
}

const DAYS_OF_WEEK: { label: string; value: DayOfWeek; short: string }[] = [
  { label: 'Monday', value: 'monday', short: 'MON' },
  { label: 'Tuesday', value: 'tuesday', short: 'TUE' },
  { label: 'Wednesday', value: 'wednesday', short: 'WED' },
  { label: 'Thursday', value: 'thursday', short: 'THU' },
  { label: 'Friday', value: 'friday', short: 'FRI' },
  { label: 'Saturday', value: 'saturday', short: 'SAT' },
  { label: 'Sunday', value: 'sunday', short: 'SUN' },
]

// Helper to format YYYY-MM-DD to DD-MM-YYYY
const formatDDMMYYYY = (dateStr: string): string => {
  if (!dateStr) return ''
  const parts = dateStr.split('-')
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`
  }
  return dateStr
}

/** "2026-12-03" + 1 → "2026-12-04", in local time. */
const addDaysYmd = (ymd: string, days: number): string => {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** "2026-12-03" → "Thursday, 3 December 2026" */
const longDate = (ymd: string): string => {
  if (!ymd) return ''
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Icon and accent colour for a meal slot row, from its name. */
const slotLook = (name: string): { icon: LucideIcon; border: string; tile: string } => {
  const n = name.toLowerCase()
  if (n.includes('break') || n.includes('morn'))
    return { icon: Sunrise, border: 'border-l-amber-400', tile: 'bg-amber-50 text-amber-600' }
  if (n.includes('lunch') || n.includes('noon'))
    return { icon: Sun, border: 'border-l-orange-400', tile: 'bg-orange-50 text-orange-600' }
  if (n.includes('snack') || n.includes('tea') || n.includes('even'))
    return { icon: Coffee, border: 'border-l-rose-400', tile: 'bg-rose-50 text-rose-600' }
  if (n.includes('dinner') || n.includes('night'))
    return { icon: Moon, border: 'border-l-indigo-400', tile: 'bg-indigo-50 text-indigo-600' }
  if (n.includes('dessert') || n.includes('sweet'))
    return { icon: IceCreamCone, border: 'border-l-pink-400', tile: 'bg-pink-50 text-pink-600' }
  return { icon: Utensils, border: 'border-l-sky-400', tile: 'bg-sky-50 text-sky-600' }
}

/** "monday" → "Monday" */
const dayName = (day: DayOfWeek) => DAYS_OF_WEEK.find((d) => d.value === day)?.label ?? day

const getTodayDateStr = (): string => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const getTodayDayOfWeek = (): DayOfWeek => {
  const dt = new Date()
  const dayIdx = dt.getDay() // 0 = Sunday, 1 = Monday, ...
  const map: Record<number, DayOfWeek> = {
    0: 'sunday',
    1: 'monday',
    2: 'tuesday',
    3: 'wednesday',
    4: 'thursday',
    5: 'friday',
    6: 'saturday',
  }
  return map[dayIdx] || 'monday'
}

// Get day of week string from date string
const getDayOfWeekFromDate = (dateStr: string): DayOfWeek => {
  const parts = dateStr.split('-')
  let dt: Date
  if (parts.length === 3) {
    dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  } else {
    dt = new Date(dateStr)
  }
  const dayIdx = dt.getDay() // 0 = Sunday, 1 = Monday, ...
  const map: Record<number, DayOfWeek> = {
    0: 'sunday',
    1: 'monday',
    2: 'tuesday',
    3: 'wednesday',
    4: 'thursday',
    5: 'friday',
    6: 'saturday',
  }
  return map[dayIdx] || 'monday'
}

// Helper to get array of 7 dates for a given week starting Monday
const getWeekDates = (referenceDateStr: string): { dateStr: string; dayOfWeek: DayOfWeek; label: string }[] => {
  const parts = referenceDateStr.split('-')
  let dt: Date
  if (parts.length === 3) {
    dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  } else {
    dt = new Date(referenceDateStr)
  }
  if (isNaN(dt.getTime())) return []

  const day = dt.getDay()
  const diffToMonday = dt.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(dt.getFullYear(), dt.getMonth(), diffToMonday)

  const week: { dateStr: string; dayOfWeek: DayOfWeek; label: string }[] = []
  const mapDays: DayOfWeek[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dateNum = String(d.getDate()).padStart(2, '0')
    const dStr = `${y}-${m}-${dateNum}`
    week.push({
      dateStr: dStr,
      dayOfWeek: mapDays[i],
      label: DAYS_OF_WEEK[i].label,
    })
  }

  return week
}

export function FnbMenuPlannerScreen({ locId }: FnbMenuPlannerProps) {
  const { hasResourcePermission } = useLocationContext()
  const canUpdateFnb = hasResourcePermission('FNB', 'update')
  const [selectedMenu, setSelectedMenu] = useState<Menu | null>(null)
  const [dishes, setDishes] = useState<Dish[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)

  // Selected Reference Date for Calendar Week View (Defaults to Today)
  const [currentWeekRefDate, setCurrentWeekRefDate] = useState<string>(() => getTodayDateStr())

  // Selected Day for Recurring Base Weekly Builder (Defaults to Current Day of Week)
  const [activeBaseDay, setActiveBaseDay] = useState<DayOfWeek>(() => getTodayDayOfWeek())

  // Week Navigation Carousel Handlers
  const handlePrevWeek = () => {
    const parts = currentWeekRefDate.split('-')
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
    d.setDate(d.getDate() - 7)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dateNum = String(d.getDate()).padStart(2, '0')
    setCurrentWeekRefDate(`${y}-${m}-${dateNum}`)
  }

  const handleNextWeek = () => {
    const parts = currentWeekRefDate.split('-')
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
    d.setDate(d.getDate() + 7)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dateNum = String(d.getDate()).padStart(2, '0')
    setCurrentWeekRefDate(`${y}-${m}-${dateNum}`)
  }

  const handleResetToCurrentWeek = () => {
    const todayStr = getTodayDateStr()
    setCurrentWeekRefDate(todayStr)
    setActiveBaseDay(getTodayDayOfWeek())
  }

  // Calendar Popover State
  const [isCalendarPopoverOpen, setIsCalendarPopoverOpen] = useState(false)

  // Helper to select any date from calendar picker and switch week view & open customizer
  const handleSelectDateFromCalendar = (dStr: string) => {
    if (!dStr) return
    setCurrentWeekRefDate(dStr)
    const dayOfWeek = getDayOfWeekFromDate(dStr)
    setActiveBaseDay(dayOfWeek)
    handleOpenDateCustomizer(dStr)
  }

  // Drag & Drop State for Base Menu Builder
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  // A catalogue dish is being dragged: the grid outlines where it can go
  const [draggingDish, setDraggingDish] = useState(false)

  // Meal slot whose week is open in the "View all" panel
  const [viewAllSlotId, setViewAllSlotId] = useState<string | null>(null)

  // Property Meal Slots State
  const [propertyMealSlots, setPropertyMealSlots] = useState<PropertyMealSlot[]>([])
  const [propertySpecialSlots, setPropertySpecialSlots] = useState<PropertySpecialSlotInfo[]>([])

  // Date Customizer Modal State
  const [isDateCustomizerOpen, setIsDateCustomizerOpen] = useState(false)
  const [selectedDateForModal, setSelectedDateForModal] = useState<string>('')
  const [modalSearchQuery, setModalSearchQuery] = useState('')
  const [modalSelectedCategory, setModalSelectedCategory] = useState<string>('all')

  // Review & Publish Modal State
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false)

  // Fetch menu, dishes, and property meal slots
  const fetchMenuAndDishes = useCallback(async () => {
    try {
      setLoading(true)
      const [mRes, dRes, slotsRes, specialSlotsRes] = await Promise.all([
        fnbService.getMenus(locId),
        fnbService.getPropertyDishes(locId),
        fnbService.getPropertyMealSlots(locId),
        fnbService.getPropertySpecialSlots(locId).catch(() => ({ data: { success: false } })),
      ])

      if (specialSlotsRes.data?.success) {
        setPropertySpecialSlots(specialSlotsRes.data.data || [])
      }

      if (slotsRes.data?.success) {
        const rawSlots = slotsRes.data.data || []
        const parseTimeToMinutes = (tStr: string): number => {
          if (!tStr) return 0
          const parts = tStr.split(':').map((p) => parseInt(p, 10) || 0)
          return (parts[0] || 0) * 60 + (parts[1] || 0)
        }
        const sortedSlots = [...rawSlots].sort(
          (a: { startTime?: string }, b: { startTime?: string }) =>
            parseTimeToMinutes(a.startTime || '00:00') - parseTimeToMinutes(b.startTime || '00:00'),
        )
        setPropertyMealSlots(sortedSlots)
      }

      if (dRes.data?.success) {
        const rawDishes = dRes.data.data
        const parsedDishes: Dish[] = Array.isArray(rawDishes)
          ? rawDishes
              .filter((item) => item.isAvailable !== false)
              .map((item) => {
                const baseDish = item.dish ? item.dish : item
                const locPrice =
                  item.price !== undefined && item.price !== null ? Number(item.price) : Number(baseDish.basePrice || 0)
                return {
                  ...baseDish,
                  basePrice: locPrice,
                }
              })
          : []
        setDishes(parsedDishes)
      }

      if (mRes.data?.success && mRes.data.data?.length > 0) {
        const currentMenu: Menu = mRes.data.data[0]
        setSelectedMenu(currentMenu)
        const items = currentMenu.menuItems || currentMenu.items || []
        setMenuItems(items)
        setHasUnpublishedChanges(currentMenu.status === 'draft')
      }
    } catch (err) {
      console.error('Failed to load food menu:', err)
    } finally {
      setLoading(false)
    }
  }, [locId])

  useEffect(() => {
    let ignore = false
    const loadData = async () => {
      if (!ignore) {
        await fetchMenuAndDishes()
      }
    }
    void loadData()
    return () => {
      ignore = true
    }
  }, [fetchMenuAndDishes])

  // Categories list for filtering dishes
  const categories = [
    { label: 'All Dishes', value: 'all' },
    { label: 'Breakfast', value: 'breakfast' },
    { label: 'Starters', value: 'starters' },
    { label: 'Main Course', value: 'main_course' },
    { label: 'Breads', value: 'breads' },
    { label: 'Rice & Biryani', value: 'rice_biryani' },
    { label: 'Snacks & Desserts', value: 'snacks_desserts' },
    { label: 'Beverages', value: 'beverages' },
    { label: 'Other', value: 'other' },
  ]

  // Filtered dishes for sidebar palettes
  const filteredDishes = dishes.filter((dish) => {
    const matchesCategory = selectedCategory === 'all' || dish.category === selectedCategory
    const matchesSearch = !searchQuery.trim() || dish.name.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesCategory && matchesSearch
  })

  // Only categories that have dishes, 'All' first
  const presentCategories = categories.filter((c) => c.value === 'all' || dishes.some((d) => d.category === c.value))

  const modalFilteredDishes = dishes.filter((dish) => {
    const matchesCategory = modalSelectedCategory === 'all' || dish.category === modalSelectedCategory
    const matchesSearch = !modalSearchQuery.trim() || dish.name.toLowerCase().includes(modalSearchQuery.toLowerCase())
    return matchesCategory && matchesSearch
  })

  // Check if a menuItem belongs to a given property meal slot
  const isItemInSlot = (item: MenuItem, slot: PropertyMealSlot) => {
    const slotNameLower = slot.name.toLowerCase()
    if (item.mealSlotId && (item.mealSlotId === slot.id || item.mealSlotId === slot.globalMealSlotId)) {
      return true
    }
    if (item.mealSlot && item.mealSlot.toLowerCase() === slotNameLower) {
      return true
    }
    return false
  }

  // Get items for active base day (Recurring template: dayOfWeek set, date IS NULL)
  const getBaseDayItems = (day: DayOfWeek, slot: PropertyMealSlot): MenuItem[] => {
    return menuItems.filter((item) => item.dayOfWeek === day && !item.date && isItemInSlot(item, slot))
  }

  // Add Dish to Recurring Weekly Template (Local state edit until published)
  const handleAddBaseWeeklyDish = (slot: PropertyMealSlot, dishId: string, day: DayOfWeek) => {
    const dishObj = dishes.find((d) => d.id === dishId)
    if (!dishObj) return

    const alreadyExists = menuItems.some(
      (item) => item.dayOfWeek === day && !item.date && isItemInSlot(item, slot) && item.dishId === dishId,
    )

    if (alreadyExists) {
      notifyError(`"${dishObj.name}" is already on every ${dayName(day)} (${slot.name})`)
      return
    }

    const newItem: MenuItem = {
      id: `temp-${generateUUID()}`,
      locId,
      dayOfWeek: day,
      date: null,
      isOverride: false,
      mealSlot: slot.name.toLowerCase(),
      mealSlotId: slot.id,
      dishId,
      isOptional: false,
      extraPrice: 0,
      dish: dishObj,
    }

    setMenuItems((prev) => [...prev, newItem])
    setHasUnpublishedChanges(true)
    notifySuccess(`Added "${dishObj.name}" to every ${dayName(day)} · ${slot.name}`)
  }

  // Special Slot Dish Handlers (Local Draft Edits until Published)
  const handleAddSpecialDish = (propertySpecialSlotId: string, dishId: string, customPrice?: number) => {
    const dishObj = dishes.find((d) => d.id === dishId)
    if (!dishObj) return

    const priceToSet = customPrice !== undefined ? customPrice : Number(dishObj.basePrice || 0)

    setPropertySpecialSlots((prev) =>
      prev.map((spSlot) => {
        if (spSlot.id !== propertySpecialSlotId) return spSlot
        const currentDishes = spSlot.specialDishes || []
        const alreadyExists = currentDishes.some((sd) => sd.dishId === dishId)
        if (alreadyExists) {
          notifyError(`"${dishObj.name}" is already added to ${spSlot.name}!`)
          return spSlot
        }

        const newDishItem: PropertySpecialSlotDishInfo = {
          id: `temp-${generateUUID()}`,
          propertySpecialSlotId,
          locId,
          dishId,
          price: priceToSet,
          dish: dishObj,
        }
        return {
          ...spSlot,
          specialDishes: [...currentDishes, newDishItem],
        }
      }),
    )

    setHasUnpublishedChanges(true)
    notifySuccess(`Added "${dishObj.name}" to special meal slot draft!`)
  }

  const handleRemoveSpecialDish = (specialDishId: string, dishName?: string) => {
    setPropertySpecialSlots((prev) =>
      prev.map((spSlot) => ({
        ...spSlot,
        specialDishes: (spSlot.specialDishes || []).filter((sd) => sd.id !== specialDishId),
      })),
    )

    setHasUnpublishedChanges(true)
    notifySuccess(`Removed ${dishName ? `"${dishName}"` : 'dish'} from special meal slot draft!`)
  }

  // Remove Dish item (Local state edit until published)
  const handleDeleteMenuItem = (itemId: string) => {
    setMenuItems((prev) => prev.filter((i) => i.id !== itemId))
    setHasUnpublishedChanges(true)
    notifySuccess('Removed dish from draft menu!')
  }

  // Open Date Customizer Modal for a target date
  const handleOpenDateCustomizer = (dStr: string) => {
    setSelectedDateForModal(dStr)
    setModalSearchQuery('')
    setModalSelectedCategory('all')
    setIsDateCustomizerOpen(true)
  }

  /** Give a date its own menu, starting from that weekday's weekly dishes. */
  const handleCopyWeeklyToDate = (dateStr: string) => {
    const day = getDayOfWeekFromDate(dateStr)
    const base = menuItems.filter((i) => i.dayOfWeek === day && !i.date)
    if (base.length === 0) {
      notifyError(`Every ${dayName(day)} has no dishes yet`)
      return
    }
    setMenuItems((prev) => [
      ...prev,
      ...base.map((i) => ({
        ...i,
        id: `temp-${generateUUID()}`,
        date: dateStr,
        dayOfWeek: day,
        isOverride: true,
      })),
    ])
    setHasUnpublishedChanges(true)
    notifySuccess(`Copied ${base.length} dishes from the ${dayName(day)} menu to ${formatDDMMYYYY(dateStr)}`)
  }

  /** Drop a date's own menu: it goes back to the weekly menu. */
  const handleResetDateToWeekly = (dateStr: string) => {
    setMenuItems((prev) => prev.filter((i) => i.date !== dateStr))
    setHasUnpublishedChanges(true)
    notifySuccess(`${formatDDMMYYYY(dateStr)} now uses the weekly ${dayName(getDayOfWeekFromDate(dateStr))} menu`)
  }

  // Add Item via Drag & Drop inside Date Customizer Modal (Local state edit until published)
  const handleModalAddDishViaDrag = (slot: PropertyMealSlot, dishId: string) => {
    if (!selectedDateForModal) return

    const dishObj = dishes.find((d) => d.id === dishId)
    if (!dishObj) return

    const targetDayOfWeek = getDayOfWeekFromDate(selectedDateForModal)

    const alreadyExists = menuItems.some(
      (item) => item.date === selectedDateForModal && isItemInSlot(item, slot) && item.dishId === dishId,
    )

    if (alreadyExists) {
      notifyError(`"${dishObj.name}" is already added to ${slot.name} for ${formatDDMMYYYY(selectedDateForModal)}!`)
      return
    }

    const newItem: MenuItem = {
      id: `temp-${generateUUID()}`,
      locId,
      dayOfWeek: targetDayOfWeek,
      date: selectedDateForModal,
      isOverride: true,
      mealSlot: slot.name.toLowerCase(),
      mealSlotId: slot.id,
      dishId,
      isOptional: false,
      extraPrice: 0,
      dish: dishObj,
    }

    setMenuItems((prev) => [...prev, newItem])
    setHasUnpublishedChanges(true)
    notifySuccess(`Added "${dishObj.name}" to draft menu for ${formatDDMMYYYY(selectedDateForModal)} (${slot.name})!`)
  }

  // Publish Menu Action (Fires bulk publish API call with all items & special slot dishes)
  const handlePublishMenu = async () => {
    try {
      setPublishing(true)
      const res = await fnbService.createMenu({
        locId,
        title: selectedMenu?.title || 'Location Food Menu',
        status: 'published',
        items: menuItems.map((item) => ({
          dayOfWeek: item.dayOfWeek || null,
          date: item.date || null,
          isOverride: item.isOverride || false,
          mealSlot: item.mealSlot || null,
          mealSlotId: item.mealSlotId || null,
          dishId: item.dishId,
          isOptional: item.isOptional || false,
          extraPrice: item.extraPrice || 0,
        })),
      })

      if (!res.data?.success) {
        notifyError(res.data?.message || 'Failed to publish regular menu')
        return
      }

      // Sync all special slot dishes to database upon publishing
      for (const spSlot of propertySpecialSlots) {
        const dishesToSync = (spSlot.specialDishes || []).map((d) => ({
          dishId: d.dishId,
          price: d.price || 0,
        }))
        await fnbService.syncSpecialSlotDishes({
          propertySpecialSlotId: spSlot.id,
          locId,
          dishes: dishesToSync,
        })
      }

      notifySuccess('Food Menu & Special Slot Dishes reviewed and published successfully!')
      setIsReviewModalOpen(false)
      setHasUnpublishedChanges(false)
      fetchMenuAndDishes()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined
      console.error('Failed to publish menu:', err)
      notifyError(msg || 'Failed to publish menu')
    } finally {
      setPublishing(false)
    }
  }

  // Active 7 dates for the selected week
  const weekDates = getWeekDates(currentWeekRefDate)
  const activeSelectedDate = weekDates.find((w) => w.dayOfWeek === activeBaseDay)?.dateStr || getTodayDateStr()

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="p-12 text-center text-gray-400">Loading food menu...</div>
      ) : (
        (() => {
          const shortDate = (dStr: string, withYear = false) => {
            const [y, m, d] = dStr.split('-').map(Number)
            return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              ...(withYear ? { year: 'numeric' } : {}),
            })
          }
          const dayNum = (dStr: string) => Number(dStr.split('-')[2])
          const monthShort = (dStr: string) => {
            const [y, m, d] = dStr.split('-').map(Number)
            return new Date(y, m - 1, d).toLocaleDateString('en-GB', { month: 'short' })
          }
          const today = getTodayDateStr()
          const first = weekDates[0]?.dateStr
          const last = weekDates[6]?.dateStr
          const customDates = new Set(menuItems.filter((i) => i.date).map((i) => i.date as string))
          const dishOf = (item: MenuItem) => dishes.find((d) => d.id === item.dishId) || item.dish
          const toGrid = (items: MenuItem[]): GridDish[] =>
            items.map((i) => ({
              id: i.id,
              name: dishOf(i)?.name || 'Dish',
              imageUrl: getDishImageUrl(dishOf(i)),
            }))
          /** What a cell shows: the date's own menu if it has one, else the weekday's. */
          const cellItems = (w: (typeof weekDates)[number], slot: PropertyMealSlot) =>
            customDates.has(w.dateStr)
              ? menuItems.filter((i) => i.date === w.dateStr && isItemInSlot(i, slot))
              : getBaseDayItems(w.dayOfWeek, slot)
          const isDraft = hasUnpublishedChanges || selectedMenu?.status === 'draft'
          const isAlreadyPublished = selectedMenu?.status === 'published' && !hasUnpublishedChanges
          const isMenuEmpty = menuItems.length === 0
          const viewAllSlot = propertyMealSlots.find((sl) => sl.id === viewAllSlotId) || null
          const weekServings = propertyMealSlots.reduce(
            (n, slot) => n + weekDates.reduce((m, w) => m + cellItems(w, slot).length, 0),
            0,
          )
          const customThisWeek = weekDates.filter((w) => customDates.has(w.dateStr)).length
          const specialCount = propertySpecialSlots.reduce((n, sp) => n + (sp.specialDishes?.length || 0), 0)
          const GRID_COLS = 'grid grid-cols-[148px_repeat(7,minmax(0,1fr))]'

          return (
            <Card className="gap-0 overflow-visible rounded-2xl border-gray-200/70 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)] sm:p-5">
              {/* Header: title, week navigation, publish */}
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a6cb5] to-[#005390] text-white shadow-[0_4px_12px_rgba(0,83,144,0.25)]">
                    <CalendarIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-gray-900">
                      Weekly Menu Planner
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold',
                          isDraft ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700',
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', isDraft ? 'bg-amber-500' : 'bg-emerald-500')} />
                        {isDraft ? 'Unpublished changes' : 'Published'}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Drag a dish onto a cell to serve it on that weekday every week · click a date to give just that
                      day its own menu
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-xl bg-gray-100/80 p-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handlePrevWeek}
                      className="h-8 w-8 cursor-pointer rounded-lg text-gray-600 hover:bg-white"
                      aria-label="Previous week"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="min-w-[150px] px-2 text-center text-sm font-bold whitespace-nowrap text-gray-900 tabular-nums">
                      {first && last ? `${shortDate(first)} – ${shortDate(last, true)}` : ''}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handleNextWeek}
                      className="h-8 w-8 cursor-pointer rounded-lg text-gray-600 hover:bg-white"
                      aria-label="Next week"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={handleResetToCurrentWeek}
                      className="h-8 cursor-pointer rounded-lg px-3 text-xs font-bold text-[#005390] hover:bg-white"
                    >
                      Today
                    </Button>
                  </div>
                  {canUpdateFnb && (
                    <Popover open={isCalendarPopoverOpen} onOpenChange={setIsCalendarPopoverOpen}>
                      <PopoverTrigger className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 text-xs font-bold text-gray-700 shadow-2xs transition hover:border-[#005390]/30 hover:text-[#005390]">
                        <Edit3 className="h-4 w-4 text-[#005390]" /> Customize a date
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-auto rounded-2xl border border-gray-200 bg-white p-3 shadow-xl"
                        align="end"
                      >
                        <p className="px-1 pb-2 text-xs font-bold text-gray-700">Pick the date to customize</p>
                        <Calendar
                          mode="single"
                          selected={currentWeekRefDate ? new Date(`${currentWeekRefDate}T00:00:00`) : undefined}
                          // onDayClick fires for every day, including the one already selected
                          onDayClick={(date) => {
                            const dStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
                            handleSelectDateFromCalendar(dStr)
                            setIsCalendarPopoverOpen(false)
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  )}
                  {canUpdateFnb && (
                    <Button
                      type="button"
                      disabled={isMenuEmpty || isAlreadyPublished}
                      title={
                        isAlreadyPublished
                          ? 'Menu is already published'
                          : isMenuEmpty
                            ? 'Add at least 1 dish first'
                            : undefined
                      }
                      onClick={() => setIsReviewModalOpen(true)}
                      className={cn(
                        'h-10 cursor-pointer gap-1.5 rounded-xl px-4 text-xs font-bold shadow-sm',
                        isDraft && !isMenuEmpty
                          ? 'bg-amber-500 text-white hover:bg-amber-600'
                          : 'bg-[#005390] text-white hover:bg-[#004070]',
                      )}
                    >
                      <Send className="h-4 w-4" /> Review & Publish
                    </Button>
                  )}
                </div>
              </div>

              {/* This week at a glance */}
              <div className="mt-4 flex flex-wrap gap-2 border-b border-gray-100 pb-4 text-xs">
                {[
                  {
                    icon: Utensils,
                    label: 'dishes served this week',
                    value: weekServings,
                    tone: 'text-[#005390] bg-[#005390]/5',
                  },
                  {
                    icon: Clock,
                    label: 'meal slots',
                    value: propertyMealSlots.length,
                    tone: 'text-gray-700 bg-gray-100/80',
                  },
                  {
                    icon: Edit3,
                    label: customThisWeek === 1 ? 'date with its own menu' : 'dates with their own menu',
                    value: customThisWeek,
                    tone: 'text-amber-800 bg-amber-50',
                  },
                  {
                    icon: Sparkles,
                    label: 'special dishes, every day',
                    value: specialCount,
                    tone: 'text-amber-800 bg-amber-50',
                  },
                ].map((s) => (
                  <span
                    key={s.label}
                    className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5', s.tone)}
                  >
                    <s.icon className="h-3.5 w-3.5" />
                    <b className="tabular-nums">{s.value}</b> {s.label}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 pt-4 lg:grid-cols-[264px_minmax(0,1fr)]">
                {/* Dish catalogue: drag onto the grid */}
                <DishCatalogue
                  className="lg:sticky lg:top-0 lg:max-h-[calc(100dvh-200px)] lg:self-start"
                  dishes={filteredDishes}
                  categories={presentCategories}
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  category={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  canDrag={canUpdateFnb}
                  onDragChange={setDraggingDish}
                  imageOf={(dish) => getDishImageUrl(dish)}
                />

                {/* Week grid: meal slots × days */}
                {propertyMealSlots.length === 0 && propertySpecialSlots.length === 0 ? (
                  <div className="space-y-2 rounded-2xl border border-dashed border-gray-200 p-10 text-center">
                    <Clock className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="text-sm font-bold text-gray-800">No meal slots at this property</p>
                    <p className="text-xs text-gray-500">
                      Assign meal slots in the <strong>Meal Slots & Timings</strong> tab first.
                    </p>
                  </div>
                ) : (
                  <div className="min-w-0 overflow-x-auto rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-gray-200/80">
                    <div className="min-w-[940px] divide-y divide-gray-100">
                      {/* Day headers */}
                      <div className={cn(GRID_COLS, 'divide-x divide-gray-100 bg-gradient-to-b from-gray-50 to-white')}>
                        <div className="sticky left-0 z-10 flex items-end bg-gray-50 px-3 py-3 text-[10px] font-bold tracking-[0.12em] text-gray-400 uppercase">
                          Meal slot
                        </div>
                        {weekDates.map((w, i) => {
                          const isToday = w.dateStr === today
                          const isCustom = customDates.has(w.dateStr)
                          return (
                            <button
                              key={w.dateStr}
                              type="button"
                              disabled={!canUpdateFnb}
                              onClick={() => {
                                setActiveBaseDay(w.dayOfWeek)
                                handleOpenDateCustomizer(w.dateStr)
                              }}
                              title={
                                canUpdateFnb
                                  ? isCustom
                                    ? `Edit ${formatDDMMYYYY(w.dateStr)}'s own menu`
                                    : `Give ${formatDDMMYYYY(w.dateStr)} its own menu`
                                  : undefined
                              }
                              className={cn(
                                'group/day relative flex flex-col items-center gap-1 px-1 pt-2.5 pb-2 transition enabled:cursor-pointer enabled:hover:bg-[#005390]/[0.04]',
                                i >= 5 && !isToday && 'bg-slate-50/60',
                              )}
                            >
                              <span
                                className={cn(
                                  'text-[10px] font-bold tracking-[0.12em] uppercase',
                                  isToday ? 'text-[#005390]' : i >= 5 ? 'text-gray-400' : 'text-gray-500',
                                )}
                              >
                                {w.label.slice(0, 3)}
                              </span>
                              <span
                                className={cn(
                                  'flex h-9 w-9 items-center justify-center rounded-full text-base font-bold tabular-nums transition',
                                  isToday
                                    ? 'bg-gradient-to-br from-[#0a6cb5] to-[#005390] text-white shadow-[0_0_0_4px_rgba(0,83,144,0.12)]'
                                    : 'text-gray-900 group-hover/day:bg-white group-hover/day:shadow-sm',
                                )}
                              >
                                {dayNum(w.dateStr)}
                              </span>
                              <span className="text-[10px] font-medium text-gray-400">
                                {isToday ? 'Today' : monthShort(w.dateStr)}
                              </span>
                              {isCustom ? (
                                <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-bold tracking-wide text-amber-800 uppercase">
                                  Custom
                                </span>
                              ) : (
                                canUpdateFnb && (
                                  <Edit3 className="absolute top-2 right-2 h-3 w-3 text-[#005390] opacity-0 transition group-hover/day:opacity-60" />
                                )
                              )}
                            </button>
                          )
                        })}
                      </div>

                      {/* One row per meal slot */}
                      {propertyMealSlots.map((slot) => {
                        const look = slotLook(slot.name)
                        const weekCount = weekDates.reduce((n, w) => n + cellItems(w, slot).length, 0)
                        return (
                          <div key={slot.id} className={cn(GRID_COLS, 'divide-x divide-gray-100')}>
                            <div
                              className={cn(
                                'sticky left-0 z-10 flex flex-col justify-between gap-2 border-l-[3px] bg-white px-3 py-2.5',
                                look.border,
                              )}
                            >
                              <div className="flex items-start gap-2">
                                <span
                                  className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                                    look.tile,
                                  )}
                                >
                                  <look.icon className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-[13px] leading-tight font-bold text-gray-900">{slot.name}</p>
                                  <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
                                    {slot.startTime} – {slot.endTime}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setViewAllSlotId(slot.id)}
                                className="flex w-fit cursor-pointer items-center gap-0.5 rounded-md text-[11px] font-semibold text-gray-500 transition hover:text-[#005390]"
                              >
                                {weekCount} {weekCount === 1 ? 'dish' : 'dishes'} · View all
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            </div>
                            {weekDates.map((w, i) => {
                              const isCustom = customDates.has(w.dateStr)
                              const editable = canUpdateFnb && !isCustom
                              return (
                                <MenuCell
                                  key={w.dateStr}
                                  dishes={toGrid(cellItems(w, slot))}
                                  tone={isCustom ? 'custom' : 'regular'}
                                  pickerDishes={dishes}
                                  highlight={w.dateStr === today}
                                  weekend={i >= 5}
                                  dragging={draggingDish}
                                  addTitle={`Add to ${slot.name} · every ${w.label}`}
                                  onAdd={
                                    editable
                                      ? (dishId) => handleAddBaseWeeklyDish(slot, dishId, w.dayOfWeek)
                                      : undefined
                                  }
                                  onRemove={editable ? handleDeleteMenuItem : undefined}
                                />
                              )
                            })}
                          </div>
                        )
                      })}

                      {/* Special slots: same dishes every day, so one cell spans the week */}
                      {propertySpecialSlots.map((sp) => (
                        <div
                          key={sp.id}
                          className={cn(GRID_COLS, 'bg-gradient-to-r from-amber-50 via-amber-50/40 to-white')}
                        >
                          <div className="sticky left-0 z-10 flex items-start gap-2 border-l-[3px] border-l-amber-400 bg-amber-50 px-3 py-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                              <Sparkles className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[13px] leading-tight font-bold text-amber-950">{sp.name}</p>
                              <p className="mt-0.5 text-[11px] font-medium text-amber-700">Every day</p>
                            </div>
                          </div>
                          <MenuCell
                            dragging={draggingDish}
                            className="col-span-7 flex-row flex-wrap items-center bg-transparent [&>*]:max-w-[220px]"
                            visible={Number.POSITIVE_INFINITY}
                            dishes={(sp.specialDishes || []).map((d) => ({
                              id: d.id,
                              name: d.dish?.name || dishes.find((x) => x.id === d.dishId)?.name || 'Dish',
                              price: d.price,
                              imageUrl: getDishImageUrl(d.dish || dishes.find((x) => x.id === d.dishId)),
                            }))}
                            tone="special"
                            pickerDishes={dishes}
                            addTitle={`Add to ${sp.name}`}
                            onAdd={canUpdateFnb ? (dishId) => handleAddSpecialDish(sp.id, dishId) : undefined}
                            onRemove={
                              canUpdateFnb
                                ? (id) =>
                                    handleRemoveSpecialDish(id, sp.specialDishes?.find((d) => d.id === id)?.dish?.name)
                                : undefined
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* View all: one meal slot across the week */}
              <Sheet open={!!viewAllSlot} onOpenChange={(open) => !open && setViewAllSlotId(null)}>
                <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
                  {viewAllSlot && (
                    <>
                      <SheetHeader className="border-b border-gray-100 px-5 py-4">
                        <SheetTitle className="text-base font-bold text-gray-900">{viewAllSlot.name}</SheetTitle>
                        <SheetDescription className="text-xs text-gray-500">
                          {viewAllSlot.startTime}–{viewAllSlot.endTime} ·{' '}
                          {first && last ? `${shortDate(first)} – ${shortDate(last, true)}` : ''}
                        </SheetDescription>
                      </SheetHeader>
                      <div className="divide-y divide-gray-100 overflow-y-auto">
                        {weekDates.map((w) => {
                          const isCustom = customDates.has(w.dateStr)
                          const items = isCustom
                            ? menuItems.filter((i) => i.date === w.dateStr && isItemInSlot(i, viewAllSlot))
                            : getBaseDayItems(w.dayOfWeek, viewAllSlot)
                          const editable = canUpdateFnb && !isCustom
                          return (
                            <div key={w.dateStr} className="space-y-1.5 px-5 py-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-gray-900">
                                  {w.label} · {shortDate(w.dateStr)}
                                  {w.dateStr === today && <span className="ml-1.5 text-[#005390]">Today</span>}
                                </p>
                                <span className="text-[10px] font-semibold text-gray-400">
                                  {isCustom ? 'Own menu for this date' : `Every ${w.label}`}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {toGrid(items).map((d) => (
                                  <DishChip
                                    key={d.id}
                                    dish={d}
                                    tone={isCustom ? 'custom' : 'regular'}
                                    onRemove={editable ? () => handleDeleteMenuItem(d.id) : undefined}
                                  />
                                ))}
                                {items.length === 0 && <span className="text-[11px] text-gray-400">No dishes</span>}
                              </div>
                              {editable && (
                                <div className="w-32">
                                  <DishPicker
                                    dishes={dishes}
                                    onPick={(dishId) => handleAddBaseWeeklyDish(viewAllSlot, dishId, w.dayOfWeek)}
                                    title={`Add to ${viewAllSlot.name} · every ${w.label}`}
                                    trigger={
                                      <>
                                        <Plus className="h-3 w-3" /> Add dish
                                      </>
                                    }
                                  />
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </>
                  )}
                </SheetContent>
              </Sheet>
            </Card>
          )
        })()
      )}

      {/* SHADCN UI DIALOG: DATE CUSTOMIZER MODAL WITH SCOPE SWITCHER */}
      <Dialog open={isDateCustomizerOpen} onOpenChange={setIsDateCustomizerOpen}>
        <DialogContent className="sm:max-w-[92vw] lg:max-w-[1280px] w-full h-[88vh] max-h-[850px] p-6 sm:p-7 flex flex-col gap-4 overflow-hidden border-none bg-white rounded-3xl shadow-2xl">
          {/* Modal Header: which date is being edited, and what that means */}
          {(() => {
            const day = selectedDateForModal ? getDayOfWeekFromDate(selectedDateForModal) : null
            const ownCount = menuItems.filter((i) => i.date === selectedDateForModal).length
            const weeklyCount = day ? menuItems.filter((i) => i.dayOfWeek === day && !i.date).length : 0
            const isToday = selectedDateForModal === getTodayDateStr()
            return (
              <DialogHeader className="shrink-0 gap-3 border-b border-gray-100 pr-8 pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-wide text-[#005390] uppercase">Customizing one date</p>
                    <DialogTitle className="flex flex-wrap items-center gap-2 text-xl font-bold text-gray-900">
                      {longDate(selectedDateForModal)}
                      {isToday && (
                        <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-[#005390]">
                          Today
                        </span>
                      )}
                    </DialogTitle>
                  </div>
                  <div className="flex shrink-0 items-center rounded-xl border border-gray-200 bg-white shadow-2xs">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedDateForModal(addDaysYmd(selectedDateForModal, -1))}
                      className="h-9 cursor-pointer gap-1 rounded-l-xl rounded-r-none px-3 text-xs font-bold text-gray-700"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Previous day
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedDateForModal(addDaysYmd(selectedDateForModal, 1))}
                      className="h-9 cursor-pointer gap-1 rounded-l-none rounded-r-xl border-l border-gray-200 px-3 text-xs font-bold text-gray-700"
                    >
                      Next day <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <DialogDescription
                  render={<div />}
                  className={cn(
                    'flex flex-col gap-2 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between',
                    ownCount > 0
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-gray-200 bg-gray-50 text-gray-700',
                  )}
                >
                  <span>
                    {ownCount > 0 ? (
                      <>
                        <b>{formatDDMMYYYY(selectedDateForModal)} has its own menu</b> ({ownCount} dishes). It replaces
                        the weekly {day && dayName(day)} menu on this date only; other {day && dayName(day)}s are not
                        changed.
                      </>
                    ) : (
                      <>
                        <b>
                          {formatDDMMYYYY(selectedDateForModal)} uses the weekly {day && dayName(day)} menu
                        </b>{' '}
                        ({weeklyCount} dishes). Dishes you add here make a menu for this date only; it replaces the
                        weekly menu on this date.
                      </>
                    )}
                  </span>
                  {ownCount > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleResetDateToWeekly(selectedDateForModal)}
                      className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg border-amber-300 bg-white text-xs font-bold text-amber-900 hover:bg-amber-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Back to weekly menu
                    </Button>
                  ) : weeklyCount > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyWeeklyToDate(selectedDateForModal)}
                      className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg border-gray-300 bg-white text-xs font-bold text-gray-800 hover:bg-gray-100"
                    >
                      <Copy className="h-3.5 w-3.5" /> Start from the weekly menu
                    </Button>
                  ) : null}
                </DialogDescription>
              </DialogHeader>
            )
          })()}

          {/* Modal body: catalogue + this date's meal slots */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-[264px_minmax(0,1fr)]">
            <DishCatalogue
              className="lg:h-full"
              dishes={modalFilteredDishes}
              categories={presentCategories}
              query={modalSearchQuery}
              onQueryChange={setModalSearchQuery}
              category={modalSelectedCategory}
              onCategoryChange={setModalSelectedCategory}
              canDrag={canUpdateFnb}
              onDragChange={setDraggingDish}
              imageOf={(dish) => getDishImageUrl(dish)}
            />

            {propertyMealSlots.length === 0 ? (
              <div className="space-y-2 rounded-2xl border border-dashed border-gray-200 p-10 text-center">
                <Clock className="mx-auto h-10 w-10 text-gray-300" />
                <p className="text-sm font-bold text-gray-800">No meal slots at this property</p>
              </div>
            ) : (
              <div className="min-h-0 overflow-y-auto rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-gray-200/80">
                <div className="sticky top-0 z-10 grid grid-cols-[180px_minmax(0,1fr)] border-b border-gray-100 bg-gradient-to-b from-gray-50 to-white text-[10px] font-bold tracking-[0.12em] text-gray-400 uppercase">
                  <span className="px-3 py-2.5">Meal slot</span>
                  <span className="px-3 py-2.5">
                    Dishes on {selectedDateForModal ? formatDDMMYYYY(selectedDateForModal) : ''} only
                  </span>
                </div>
                <div className="divide-y divide-gray-100">
                  {propertyMealSlots.map((slot) => {
                    const look = slotLook(slot.name)
                    const items = menuItems.filter((i) => i.date === selectedDateForModal && isItemInSlot(i, slot))
                    return (
                      <div key={slot.id} className="grid grid-cols-[180px_minmax(0,1fr)] divide-x divide-gray-100">
                        <div className={cn('flex items-start gap-2 border-l-[3px] px-3 py-3', look.border)}>
                          <span
                            className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', look.tile)}
                          >
                            <look.icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] leading-tight font-bold text-gray-900">{slot.name}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
                              {slot.startTime} – {slot.endTime}
                            </p>
                            <p className="mt-1 text-[11px] font-semibold text-gray-400">
                              {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                            </p>
                          </div>
                        </div>
                        <MenuCell
                          className="min-h-[76px] flex-row flex-wrap content-start items-center [&>*]:max-w-[240px]"
                          visible={Number.POSITIVE_INFINITY}
                          dishes={items.map((i) => {
                            const dish = dishes.find((d) => d.id === i.dishId) || i.dish
                            return { id: i.id, name: dish?.name || 'Dish', imageUrl: getDishImageUrl(dish) }
                          })}
                          tone="regular"
                          pickerDishes={dishes}
                          dragging={draggingDish}
                          addTitle={`Add to ${slot.name} · ${formatDDMMYYYY(selectedDateForModal)} only`}
                          onAdd={canUpdateFnb ? (dishId) => handleModalAddDishViaDrag(slot, dishId) : undefined}
                          onRemove={canUpdateFnb ? handleDeleteMenuItem : undefined}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex items-center justify-end pt-3 border-t border-gray-100 shrink-0">
            <Button
              type="button"
              onClick={() => setIsDateCustomizerOpen(false)}
              className="px-6 py-2 bg-[#005390] hover:bg-[#004070] text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Save & Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SHADCN UI DIALOG: REVIEW & PUBLISH MENU */}
      <Dialog open={isReviewModalOpen} onOpenChange={setIsReviewModalOpen}>
        <DialogContent className="max-w-lg w-full p-6 flex flex-col gap-4 overflow-hidden bg-white rounded-3xl shadow-2xl border-none">
          <DialogHeader className="border-b border-gray-100 pb-3 pr-8">
            <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#005390]" /> Review & Publish Food Menu
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 mt-0.5">
              Review your configured food items before publishing to residents.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const selectedDayRecurringItems = menuItems.filter((i) => i.dayOfWeek === activeBaseDay && !i.date)
            const selectedDateCustomItems = menuItems.filter((i) => i.date === activeSelectedDate)

            const selectedDayTotalItems =
              selectedDateCustomItems.length > 0 ? selectedDateCustomItems.length : selectedDayRecurringItems.length

            return (
              <div className="space-y-4 text-xs py-1">
                {/* Target Context Header */}
                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 space-y-1.5">
                  <div className="font-bold text-[#005390] flex items-center justify-between">
                    <span>Target Publishing Date</span>
                    <span className="font-black px-2.5 py-1 bg-blue-100 text-[#005390] rounded-xl text-xs">
                      {formatDDMMYYYY(activeSelectedDate)} ({activeBaseDay.toUpperCase()})
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600">
                    Reviewing menu configuration for{' '}
                    <strong className="text-gray-900">
                      {activeBaseDay.toUpperCase()} ({formatDDMMYYYY(activeSelectedDate)})
                    </strong>
                    .
                  </p>
                </div>

                {/* Primary Card: Selected Date Metrics */}
                <Card className="gap-0 p-4 rounded-2xl bg-white border-gray-200 shadow-2xs space-y-3">
                  <div className="font-extrabold text-gray-900 flex items-center justify-between border-b border-gray-100 pb-2.5">
                    <span className="text-xs">
                      Menu Items for {formatDDMMYYYY(activeSelectedDate)} ({activeBaseDay.toUpperCase()})
                    </span>
                    <Badge
                      variant="secondary"
                      className="px-2.5 py-0.5 bg-blue-100 text-[#005390] font-extrabold text-xs"
                    >
                      {selectedDayTotalItems} Total Items
                    </Badge>
                  </div>

                  <div className="space-y-2 text-xs text-gray-700 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-600">
                        Recurring Weekly Items (All {activeBaseDay.toUpperCase()}s):
                      </span>
                      <span className="font-bold text-gray-900">{selectedDayRecurringItems.length} Items</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-600">
                        Date-Specific Custom Items ({formatDDMMYYYY(activeSelectedDate)}):
                      </span>
                      <span className="font-bold text-gray-900">
                        {selectedDateCustomItems.length === 0
                          ? '0 Items (Using Weekly Recurring Menu)'
                          : `${selectedDateCustomItems.length} Items`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-gray-100 pt-2">
                      <span className="font-semibold text-amber-800 flex items-center gap-1">
                        ⭐ Special Meal Slots Dishes:
                      </span>
                      <span className="font-extrabold text-amber-900">
                        {propertySpecialSlots.reduce((acc, s) => acc + (s.specialDishes?.length || 0), 0)} Configured
                        Dishes
                      </span>
                    </div>
                  </div>
                </Card>
              </div>
            )
          })()}

          <DialogFooter className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsReviewModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Continue Editing
            </Button>
            <Button
              type="button"
              onClick={handlePublishMenu}
              disabled={publishing}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 disabled:opacity-50 shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              {publishing ? 'Publishing...' : 'Publish Menu'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
