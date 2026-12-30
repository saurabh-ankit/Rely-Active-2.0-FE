import React, { useState, useEffect, useMemo, useRef } from 'react'
import { X, Building2, Home, Mic, Square, Play, Pause, Trash2, Volume2, Paperclip } from 'lucide-react'
import { z } from 'zod'
import apiClient from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { TicketPriority } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { SaveButton } from '@/components/common/SaveButton'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

const MAX_PHOTOS = 10

/**
 * Shrinks a photo to at most 1280px (JPEG, 70%) before upload. The API server
 * rejects large request bodies (HTTP 413), and phone/desktop photos are often
 * several MB. Falls back to the original file if the browser can't decode it.
 */
async function compressPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.7))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

interface DepartmentItem {
  id: string
  name: string
  jobCategories?: { id: string; name: string }[]
}

interface ParsedFlatItem {
  id: string
  unitNumber: string
  blockName: string
  blockId: string
  isSold?: boolean
  isOccupied?: boolean
  residents?: { id: string; firstName: string; lastName: string }[]
}

interface Props {
  isOpen: boolean
  onClose: () => void
  locationId: string | null
  onSuccess: () => void
}

// Zod Validation Schema for Ticket Creation
const createTicketValidationSchema = z
  .object({
    ticketTarget: z.enum(['UNIT', 'COMMON_AREA']),
    selectedFlatId: z.string().optional(),
    description: z.string().trim().min(1, 'Add description or Voice Note is required'),
    categoryName: z.string().trim().min(1, 'Please select a Category'),
    jobCategoryId: z.string().trim().min(1, 'Please select an Assign Role Category'),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT', 'CRITICAL']),
  })
  .refine(
    (data) => {
      if (data.ticketTarget === 'UNIT') {
        return Boolean(data.selectedFlatId && data.selectedFlatId.trim() !== '')
      }
      return true
    },
    {
      message: 'Please select a Flat / Unit',
      path: ['selectedFlatId'],
    },
  )

export function CreateTicketModal({ isOpen, onClose, locationId, onSuccess }: Props) {
  // Ticket Target Scope: 'UNIT' | 'COMMON_AREA'
  const [ticketTarget, setTicketTarget] = useState<'UNIT' | 'COMMON_AREA'>('UNIT')

  // Block & Flat Cascading Selection
  const [selectedBlockName, setSelectedBlockName] = useState<string>('')
  const [selectedFlatId, setSelectedFlatId] = useState<string>('')

  // Form Fields
  const [description, setDescription] = useState('')
  const [categoryName, setCategoryName] = useState('R&M (Repair)')
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM')
  const [jobCategoryId, setJobCategoryId] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  // Object URLs for the photo thumbnails, revoked when the list changes.
  const photoPreviews = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos])
  useEffect(() => () => photoPreviews.forEach((url) => URL.revokeObjectURL(url)), [photoPreviews])

  // Voice Recording State
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioElementRef = useRef<HTMLAudioElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Data Lists
  const [parsedFlats, setParsedFlats] = useState<ParsedFlatItem[]>([])
  const [departments, setDepartments] = useState<DepartmentItem[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const { saved, flashSaved } = useSavedFlash()
  const [isLoadingProperty, setIsLoadingProperty] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Clean up recording & audio timers on close/unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  // Fetch Departments & Property Details via Property API according to header location
  useEffect(() => {
    if (!isOpen) return

    const fetchData = async () => {
      try {
        const deptRes = await apiClient.get('/departments')
        if (deptRes.data?.data) {
          setDepartments(deptRes.data.data)
        }

        if (locationId && locationId !== 'all') {
          setIsLoadingProperty(true)
          const propRes = await apiClient.get(API_ENDPOINTS.property.getById(locationId))
          const propData = propRes.data?.data || propRes.data

          if (propData && Array.isArray(propData.blocks)) {
            const extractedFlats: ParsedFlatItem[] = []

            for (const block of propData.blocks) {
              const bName = block.block_name || block.blockNumber || 'A'
              const bId = block.id || bName

              if (Array.isArray(block.floors)) {
                for (const floor of block.floors) {
                  if (Array.isArray(floor.units)) {
                    for (const u of floor.units) {
                      const uNum = u.unit_number || u.unitNumber || ''
                      if (u.id && uNum) {
                        const hasResidents = Array.isArray(u.residents) && u.residents.length > 0
                        const occStatus = (u.occupancyStatus || u.occupancy_status || '').toString().toUpperCase()
                        const unitStatus = (u.status || u.unit_status || u.unitStatus || '').toString().toUpperCase()
                        const isExplicitSold = u.is_sold === true || u.isSold === true

                        const isSold =
                          isExplicitSold ||
                          hasResidents ||
                          unitStatus === 'SOLD' ||
                          unitStatus === 'BOOKED' ||
                          occStatus === 'OWNER_OCCUPIED' ||
                          occStatus === 'TENANT_OCCUPIED' ||
                          occStatus === 'SHORT_STAY_OCCUPIED' ||
                          occStatus === 'OCCUPIED'

                        extractedFlats.push({
                          id: u.id,
                          unitNumber: uNum,
                          blockName: bName,
                          blockId: bId,
                          isSold,
                          isOccupied: isSold,
                          residents: u.residents || [],
                        })
                      }
                    }
                  }
                }
              }
            }

            // Filter for sold flats only
            const soldFlats = extractedFlats.filter((f) => f.isSold)
            const finalFlats = soldFlats.length > 0 ? soldFlats : extractedFlats
            setParsedFlats(finalFlats)

            const uniqueBlocks = Array.from(new Set(finalFlats.map((f) => f.blockName))).sort()
            if (uniqueBlocks.length > 0) {
              setSelectedBlockName(uniqueBlocks[0])
            }
          }
          setIsLoadingProperty(false)
        }
      } catch (err) {
        console.error('Failed to fetch property details:', err)
        setIsLoadingProperty(false)
      }
    }

    fetchData()
  }, [isOpen, locationId])

  // Voice Recording Actions
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        setAudioBlob(blob)
        const url = URL.createObjectURL(blob)
        setAudioUrl(url)

        setDescription((prev) => (prev.trim() ? prev : '🎤 Voice Note Recorded'))

        stream.getTracks().forEach((track) => track.stop())
      }

      mediaRecorder.start()
      setIsRecording(true)
      setRecordingSeconds(0)

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1)
      }, 1000)
    } catch (err) {
      console.error('Microphone access error:', err)
      setErrorMsg('Microphone access is required for voice recording. Please allow microphone permissions.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current)
      }
    }
  }

  const toggleAudioPlay = () => {
    if (!audioElementRef.current && audioUrl) {
      const audio = new Audio(audioUrl)
      audioElementRef.current = audio
      audio.onended = () => setIsPlayingAudio(false)
    }

    if (audioElementRef.current) {
      if (isPlayingAudio) {
        audioElementRef.current.pause()
        setIsPlayingAudio(false)
      } else {
        audioElementRef.current.play()
        setIsPlayingAudio(true)
      }
    }
  }

  const deleteVoiceRecording = () => {
    if (audioElementRef.current) {
      audioElementRef.current.pause()
      audioElementRef.current = null
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
    }
    setAudioBlob(null)
    setAudioUrl(null)
    setIsPlayingAudio(false)
    setRecordingSeconds(0)
  }

  // Format seconds to MM:SS
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60)
    const remSecs = secs % 60
    return `${String(mins).padStart(2, '0')}:${String(remSecs).padStart(2, '0')}`
  }

  // Dynamically map selected Category -> Department -> Filtered Job Categories (Roles)
  const activeDepartmentObj = useMemo(() => {
    if (departments.length === 0) return undefined

    let matched: DepartmentItem | undefined

    if (categoryName.includes('Repair') || categoryName.includes('Maintenance') || categoryName.includes('R&M')) {
      matched = departments.find(
        (d) => d.name.toLowerCase().includes('repair') || d.name.toLowerCase().includes('maintenance'),
      )
    } else if (categoryName.includes('Concierge')) {
      matched = departments.find((d) => d.name.toLowerCase().includes('concierge'))
    }

    return matched || departments[0]
  }, [categoryName, departments])

  // Fallback static job categories matching requirement
  const fallbackJobCategories = useMemo(() => {
    if (categoryName.includes('Concierge')) {
      return [
        { id: 'con-1', name: 'Housekeeping' },
        { id: 'con-2', name: 'Laundry' },
        { id: 'con-3', name: 'Customer Support' },
        { id: 'con-4', name: 'Transportation' },
        { id: 'con-5', name: 'Others' },
      ]
    }
    return [
      { id: 'rnm-1', name: 'Electrical' },
      { id: 'rnm-2', name: 'Carpentry' },
      { id: 'rnm-3', name: 'Plumbing' },
      { id: 'rnm-4', name: 'Information Technology' },
      { id: 'rnm-5', name: 'Miscellaneous' },
    ]
  }, [categoryName])

  // Job categories for active department ONLY
  const availableJobCategories = useMemo(() => {
    if (activeDepartmentObj?.jobCategories && activeDepartmentObj.jobCategories.length > 0) {
      return activeDepartmentObj.jobCategories
    }
    return fallbackJobCategories
  }, [activeDepartmentObj, fallbackJobCategories])

  if (!isOpen) return null

  const availableBlocks = Array.from(new Set(parsedFlats.map((f) => f.blockName))).sort()
  const flatsInSelectedBlock = parsedFlats.filter((f) => f.blockName === selectedBlockName)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setFieldErrors({})

    const finalDescription = description.trim() || (audioBlob ? '🎤 Voice Note Recorded' : '')

    // Validate form inputs using Zod Schema upon submission
    const validationResult = createTicketValidationSchema.safeParse({
      ticketTarget,
      selectedFlatId,
      description: finalDescription,
      categoryName,
      jobCategoryId,
      priority,
    })

    if (!validationResult.success) {
      const formattedErrors: Record<string, string> = {}
      for (const issue of validationResult.error.issues) {
        if (issue.path[0]) {
          formattedErrors[issue.path[0].toString()] = issue.message
        }
      }
      setFieldErrors(formattedErrors)
      const firstErrorMessage = validationResult.error.issues[0]?.message || 'Please fill in all mandatory fields'
      setErrorMsg(firstErrorMessage)
      return
    }

    if (!locationId) {
      setErrorMsg('Please select an active header property location')
      return
    }

    setIsSubmitting(true)

    try {
      const formData = new FormData()
      formData.append('locId', locationId)

      const selectedFlatObj = parsedFlats.find((f) => f.id === selectedFlatId)
      const generatedTitle =
        ticketTarget === 'UNIT' && selectedFlatObj
          ? `${categoryName} - Flat ${selectedFlatObj.blockName}-${selectedFlatObj.unitNumber}`
          : `${categoryName} - Common Area`

      formData.append('title', generatedTitle)
      formData.append('description', finalDescription)
      formData.append('category', categoryName)
      formData.append('priority', priority)

      if (ticketTarget === 'UNIT' && selectedFlatId) {
        formData.append('unitId', selectedFlatId)
        if (selectedFlatObj?.residents && selectedFlatObj.residents.length > 0) {
          formData.append('residentId', selectedFlatObj.residents[0].id)
        }
      }

      if (activeDepartmentObj?.id) {
        formData.append('departmentId', activeDepartmentObj.id)
      }
      if (jobCategoryId.trim()) {
        formData.append('jobCategoryId', jobCategoryId.trim())
      }

      // Voice note and photos are sent together (the API keeps both).
      if (audioBlob) {
        const audioFile = new File([audioBlob], `voicenote_${Date.now()}.webm`, { type: 'audio/webm' })
        formData.append('audio', audioFile)
      }
      const compressedPhotos = await Promise.all(photos.map(compressPhoto))
      compressedPhotos.forEach((photo) => formData.append('photos', photo))

      const url = API_ENDPOINTS.tickets.create(locationId)
      await apiClient.post(url, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })

      onSuccess()
      // Show ✓ Created on the button for a moment, then close and reset the form.
      flashSaved(() => {
        onClose()
        setDescription('')
        setCategoryName('R&M (Repair)')
        setPriority('MEDIUM')
        setSelectedFlatId('')
        setJobCategoryId('')
        setPhotos([])
        deleteVoiceRecording()
      })
    } catch (err: unknown) {
      console.error('Failed to create ticket:', err)
      setErrorMsg('Failed to create ticket. Please check backend connection.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {isOpen && (
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden">
          {/* Modal Header */}
          <div className="flex items-center justify-between p-5 border-b border-gray-100 pr-12">
            <DialogHeader>
              <DialogTitle className="text-xl font-extrabold text-gray-900">Add Ticket</DialogTitle>
              <DialogDescription className="sr-only">Create a new service or maintenance ticket</DialogDescription>
            </DialogHeader>
          </div>

          {/* Modal Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold text-rose-700">
                {errorMsg}
              </div>
            )}

            {/* Ticket Target Scope: Unit / Flat vs Common Area */}
            <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-xl">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setTicketTarget('UNIT')
                  setFieldErrors({})
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all h-auto cursor-pointer flex items-center justify-center gap-1.5 ${
                  ticketTarget === 'UNIT'
                    ? 'bg-white text-[#005390] hover:bg-white hover:text-[#005390] shadow-2xs font-extrabold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Home className="w-3.5 h-3.5" /> Specific Unit / Flat
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setTicketTarget('COMMON_AREA')
                  setFieldErrors({})
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all h-auto cursor-pointer flex items-center justify-center gap-1.5 ${
                  ticketTarget === 'COMMON_AREA'
                    ? 'bg-white text-[#005390] hover:bg-white hover:text-[#005390] shadow-2xs font-extrabold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" /> Common Area
              </Button>
            </div>

            {/* Block & Flat Dropdowns */}
            {ticketTarget === 'UNIT' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="create-block-select" className="block text-xs font-bold text-gray-900 mb-1.5">
                    Select Block <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={selectedBlockName || undefined}
                    onValueChange={(val) => {
                      setSelectedBlockName(val || '')
                      setSelectedFlatId('')
                    }}
                    disabled={isLoadingProperty}
                  >
                    <SelectTrigger
                      id="create-block-select"
                      className="w-full px-3.5 py-2.5 h-auto bg-white border border-gray-300 rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 focus:border-[#005390] cursor-pointer disabled:opacity-50"
                    >
                      <SelectValue placeholder={isLoadingProperty ? 'Loading blocks...' : 'Select Block...'} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableBlocks.length > 0 ? (
                        availableBlocks.map((b) => (
                          <SelectItem key={b} value={b}>
                            {b}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="A">A</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="create-flat-select" className="block text-xs font-bold text-gray-900 mb-1.5">
                    Select Flat <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={selectedFlatId || undefined}
                    onValueChange={(val) => {
                      setSelectedFlatId(val || '')
                      if (fieldErrors.selectedFlatId) {
                        setFieldErrors((prev) => ({ ...prev, selectedFlatId: '' }))
                      }
                    }}
                    disabled={isLoadingProperty}
                  >
                    <SelectTrigger
                      id="create-flat-select"
                      className={`w-full px-3.5 py-2.5 h-auto bg-white border rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 cursor-pointer disabled:opacity-50 shadow-2xs ${
                        fieldErrors.selectedFlatId
                          ? 'border-rose-500 focus:ring-rose-500/20'
                          : 'border-blue-600 focus:ring-blue-500/20'
                      }`}
                    >
                      <SelectValue placeholder="Select Flat..." />
                    </SelectTrigger>
                    <SelectContent>
                      {flatsInSelectedBlock.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.blockName}-{f.unitNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.selectedFlatId && (
                    <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.selectedFlatId}</p>
                  )}
                </div>
              </div>
            )}

            {/* Category Section */}
            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-white bg-[#005390] px-4 py-1.5 rounded-lg inline-block tracking-wide">
                  Department
                </span>
                <span className="text-rose-500 text-xs font-bold">*</span>
              </div>

              <div className="flex flex-wrap gap-3">
                {[
                  { key: 'Repair & Maintenance', label: 'Repair & Maintenance' },
                  { key: 'Concierge', label: 'Concierge' },
                ].map((cat) => {
                  const isSelected = categoryName === cat.key

                  return (
                    <Button
                      key={cat.key}
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setCategoryName(cat.key)
                        if (fieldErrors.categoryName) {
                          setFieldErrors((prev) => ({ ...prev, categoryName: '' }))
                        }
                      }}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all h-auto cursor-pointer border ${
                        isSelected
                          ? 'bg-amber-50/90 text-amber-950 border-amber-300 shadow-2xs hover:bg-amber-100 hover:text-amber-950'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {cat.label}
                    </Button>
                  )
                })}
              </div>
              {fieldErrors.categoryName && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.categoryName}</p>
              )}
            </div>

            {/* Assign Role Category Dropdown */}
            <div>
              <label htmlFor="create-role-cat" className="block text-xs font-bold text-gray-900 mb-1.5">
                Assign Role Category <span className="text-rose-500">*</span>
              </label>
              <Select
                value={jobCategoryId || undefined}
                onValueChange={(val) => {
                  setJobCategoryId(val || '')
                  if (fieldErrors.jobCategoryId) {
                    setFieldErrors((prev) => ({ ...prev, jobCategoryId: '' }))
                  }
                }}
              >
                <SelectTrigger
                  id="create-role-cat"
                  className={`w-full px-3.5 py-2.5 h-auto bg-gray-50 border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 cursor-pointer ${
                    fieldErrors.jobCategoryId
                      ? 'border-rose-500 focus:ring-rose-500/20'
                      : 'border-gray-300 focus:ring-[#005390]/20'
                  }`}
                >
                  <SelectValue
                    placeholder={
                      availableJobCategories.length === 0
                        ? `No Role Categories for ${activeDepartmentObj?.name || 'Department'}`
                        : `Select Role Category for ${activeDepartmentObj?.name || 'Department'}...`
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {availableJobCategories.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.jobCategoryId && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.jobCategoryId}</p>
              )}
            </div>

            {/* Priority Section */}
            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-white bg-[#005390] px-4 py-1.5 rounded-lg inline-block tracking-wide">
                  Priority
                </span>
                <span className="text-rose-500 text-xs font-bold">*</span>
              </div>

              <div className="flex flex-wrap gap-3">
                {[
                  { key: 'CRITICAL', label: 'Critical' },
                  { key: 'HIGH', label: 'High' },
                  { key: 'MEDIUM', label: 'Medium' },
                  { key: 'LOW', label: 'Low' },
                ].map((p) => {
                  const isSelected = priority === p.key

                  return (
                    <Button
                      key={p.key}
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setPriority(p.key as TicketPriority)
                        if (fieldErrors.priority) {
                          setFieldErrors((prev) => ({ ...prev, priority: '' }))
                        }
                      }}
                      className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all h-auto cursor-pointer border ${
                        isSelected
                          ? 'bg-amber-50/90 text-amber-950 border-amber-300 shadow-2xs hover:bg-amber-100 hover:text-amber-950'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {p.label}
                    </Button>
                  )
                })}
              </div>
              {fieldErrors.priority && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.priority}</p>
              )}
            </div>

            {/* Add Description * (Positioned at the bottom with integrated File & Voice Note icons) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="create-description-text" className="block text-xs font-bold text-gray-900">
                  Add description <span className="text-rose-500">*</span>
                </label>

                {/* Inline Action Toolbar Icons (Paperclip / Photo + Voice Note Mic) */}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const picked = Array.from(e.target.files || [])
                      setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS))
                      // Allow picking the same file again after removing it.
                      e.target.value = ''
                    }}
                    className="hidden"
                  />

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className={`h-7 px-2 rounded-lg border transition-all cursor-pointer flex items-center gap-1 text-xs font-bold ${
                      photos.length
                        ? 'bg-blue-50 text-[#005390] border-blue-200'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-600 border-gray-200'
                    }`}
                    title="Attach photos"
                  >
                    <Paperclip className="w-4 h-4 text-[#005390]" />
                    {photos.length ? `${photos.length} Photo${photos.length > 1 ? 's' : ''}` : ''}
                  </Button>

                  {!isRecording ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={startRecording}
                      className="h-7 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      title="Record Voice Note"
                    >
                      <Mic className="w-4 h-4 text-rose-600" />
                      {audioBlob ? 'Recorded' : ''}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={stopRecording}
                      className="h-7 px-2 bg-rose-600 text-white hover:bg-rose-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all animate-pulse cursor-pointer shadow-sm"
                    >
                      <Square className="w-3.5 h-3.5 fill-white" /> Stop ({formatTime(recordingSeconds)})
                    </Button>
                  )}
                </div>
              </div>

              {/* Audio Voice Player Component */}
              {audioUrl && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-3 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="icon-xs"
                      onClick={toggleAudioPlay}
                      className="w-7 h-7 rounded-full bg-[#005390] hover:bg-[#004273] text-white flex items-center justify-center cursor-pointer shadow-xs"
                    >
                      {isPlayingAudio ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                    </Button>
                    <div>
                      <div className="text-xs font-bold text-amber-950 flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5 text-[#005390]" /> Voice Note Recorded
                      </div>
                      <div className="text-[10px] text-amber-800 font-mono">
                        Duration: {formatTime(recordingSeconds)}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={deleteVoiceRecording}
                    className="p-1 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                    title="Delete Recording"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="sr-only">Delete Recording</span>
                  </Button>
                </div>
              )}

              {/* Selected photos */}
              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {photos.map((photo, index) => (
                    <div
                      key={`${photo.name}-${index}`}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-blue-200 bg-blue-50"
                    >
                      <img src={photoPreviews[index]} alt={photo.name} className="w-full h-full object-cover" />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                        className="absolute top-0.5 right-0.5 p-0.5 w-5 h-5 bg-white/90 text-rose-600 hover:bg-rose-100 rounded cursor-pointer"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                        <span className="sr-only">Remove photo</span>
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <Textarea
                id="create-description-text"
                rows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  if (fieldErrors.description) {
                    setFieldErrors((prev) => ({ ...prev, description: '' }))
                  }
                }}
                placeholder="Describe the issue or service request in detail (or record voice note using the mic icon)..."
                className={`w-full p-3.5 bg-white border rounded-xl text-sm text-gray-800 focus-visible:outline-none focus-visible:ring-2 resize-none ${
                  fieldErrors.description
                    ? 'border-rose-500 focus-visible:ring-rose-500/20'
                    : 'border-gray-200 focus-visible:ring-[#005390]/20 focus-visible:border-[#005390]'
                }`}
              />
              {fieldErrors.description && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.description}</p>
              )}
            </div>

            {/* Create CTA Button (Fully enabled & vibrant with inline validation on click) */}
            <div className="pt-3">
              <SaveButton
                type="submit"
                saving={isSubmitting}
                saved={saved}
                savedLabel="Created"
                className="w-36 py-3 h-auto bg-[#005390] hover:bg-[#004273] active:scale-98 text-white font-extrabold text-sm rounded-xl transition-all cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? 'Creating...' : 'Create'}
              </SaveButton>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}
