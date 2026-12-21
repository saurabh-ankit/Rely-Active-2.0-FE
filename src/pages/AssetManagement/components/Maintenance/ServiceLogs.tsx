import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { CheckCircle, Copy, Download, Edit, FileText, Plus, QrCode, Trash2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { PermissionGuard } from '@/components/common/PermissionGuard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SaveButton } from '@/components/common/SaveButton'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  useCompleteServiceLog,
  useCreateItemRequest,
  useCreateServiceLog,
  useDeleteServiceLog,
  useGetAssetCategories,
  useGetAssets,
  useGetAssetVendorsDropdown,
  useGetServiceLogs,
  useUpdateServiceLog,
} from '@/hooks/react-query/assetManagement'
import useDebounce from '@/hooks/useDebounce'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/ui/data-table'
import type { AssetItemRequest, AssetServiceLog, CreateServiceLogRequest, ServiceType } from '@/lib/types'
import { formatDisplayDate } from '@/lib/utils'

const ServiceLogs = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false)
  const [completingLog, setCompletingLog] = useState<AssetServiceLog | null>(null)
  const [completionFormData, setCompletionFormData] = useState({
    cost: '',
    nextServiceDate: '',
    completionRemarks: '',
  })
  const [completionDocumentFile, setCompletionDocumentFile] = useState<File | null>(null)
  const completionFileInputRef = useRef<HTMLInputElement>(null)
  const [editingLog, setEditingLog] = useState<AssetServiceLog | null>(null)
  const [gatePassLog, setGatePassLog] = useState<AssetServiceLog | null>(null)
  const [gatePassPhone, setGatePassPhone] = useState('')
  const [gatePassImage, setGatePassImage] = useState('')
  const [qrPreview, setQrPreview] = useState<AssetItemRequest | null>(null)
  const [performedByError, setPerformedByError] = useState('')
  const [vendorError, setVendorError] = useState('')
  const gatePassFileInputRef = useRef<HTMLInputElement>(null)
  const [assetSearch, setAssetSearch] = useState('')
  const [formData, setFormData] = useState({
    categoryId: '',
    assetIds: [] as string[],
    serviceDate: new Date().toISOString().split('T')[0],
    serviceType: 'repair' as ServiceType,
    performedBy: '',
    vendorId: '',
    cost: '',
    description: '',
    nextServiceDate: '',
  })
  const debouncedSearch = useDebounce(searchTerm, 500)
  const { data: serviceLogsData, isLoading } = useGetServiceLogs({
    search: debouncedSearch,
    limit: 1000,
  })

  const { data: categoriesData } = useGetAssetCategories({
    limit: 1000,
    enabled: isModalOpen,
  })

  const { data: assetsData } = useGetAssets({
    categoryId: formData.categoryId,
    status: 'available',
    limit: 1000,
    enabled: isModalOpen && !!formData.categoryId,
  })

  const { data: vendorsData } = useGetAssetVendorsDropdown({
    enabled: isModalOpen,
  })

  const createMutation = useCreateServiceLog()
  const updateMutation = useUpdateServiceLog()
  const { saved, flashSaved } = useSavedFlash()
  const deleteMutation = useDeleteServiceLog()
  const completeMutation = useCompleteServiceLog()
  const createGatePassMutation = useCreateItemRequest()

  const serviceLogs = serviceLogsData?.data?.serviceLogs || []
  const categories = categoriesData?.data?.categories || []
  const assets = useMemo(() => assetsData?.data?.assets || [], [assetsData?.data?.assets])
  const vendors = vendorsData?.data || []

  const getAssetOptionLabel = (asset: {
    item?: { name?: string }
    serialNumber?: string | null
    assetTag?: string | null
  }) => {
    return [asset.item?.name, asset.serialNumber, asset.assetTag].filter((value) => value && value.trim()).join(' - ')
  }

  const getLogAssetLabels = (log: AssetServiceLog) => {
    if (log.assets?.length) {
      return log.assets
        .map((a) => [a.name, a.serialNumber, a.assetTag].filter((v) => v && String(v).trim()).join(' - '))
        .filter(Boolean)
    }
    if (log.asset) return [getAssetOptionLabel(log.asset)]
    return []
  }

  const getLogAssetIds = (log: AssetServiceLog): string[] => {
    if (log.assetIds?.length) return log.assetIds
    if (log.assets?.length) return log.assets.map((a) => a.id)
    return log.assetId ? [log.assetId] : []
  }

  const filteredAssetOptions = useMemo(() => {
    const term = assetSearch.trim().toLowerCase()
    if (!term) return assets
    return assets.filter((asset) => getAssetOptionLabel(asset).toLowerCase().includes(term))
  }, [assets, assetSearch])

  const toggleAsset = (assetId: string) => {
    setFormData((prev) => ({
      ...prev,
      assetIds: prev.assetIds.includes(assetId)
        ? prev.assetIds.filter((id) => id !== assetId)
        : [...prev.assetIds, assetId],
    }))
  }

  const handleOpenModal = (log?: AssetServiceLog) => {
    setPerformedByError('')
    setVendorError('')
    if (log) {
      setEditingLog(log)
      setFormData({
        categoryId: log.asset?.item?.category?.id || log.asset?.item?.categoryId || '',
        assetIds: getLogAssetIds(log),
        serviceDate: new Date(log.serviceDate).toISOString().split('T')[0],
        serviceType: log.serviceType,
        performedBy: log.performedBy || '',
        vendorId: log.vendorId || '',
        cost: log.cost?.toString() || '',
        description: log.description || '',
        nextServiceDate: log.nextServiceDate ? new Date(log.nextServiceDate).toISOString().split('T')[0] : '',
      })
    } else {
      setEditingLog(null)
      setAssetSearch('')
      setFormData({
        categoryId: '',
        assetIds: [],
        serviceDate: new Date().toISOString().split('T')[0],
        serviceType: 'repair',
        performedBy: '',
        vendorId: '',
        cost: '',
        description: '',
        nextServiceDate: '',
      })
    }
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingLog(null)
    setPerformedByError('')
    setVendorError('')
  }

  const isScrapType = formData.serviceType === 'scrap'

  const handleSubmit = async () => {
    if (!editingLog && !formData.categoryId) {
      toast.error('Category is required')
      return
    }

    if (!editingLog && formData.assetIds.length === 0) {
      toast.error('Select at least one asset')
      return
    }
    if (!formData.serviceType) {
      toast.error('Service Type is required')
      return
    }

    if (!formData.performedBy.trim()) {
      setPerformedByError('Performed By is required')
      return
    }
    setPerformedByError('')

    // A scrap log has no vendor; every other service is done (and later paid) by one.
    if (!isScrapType && !formData.vendorId.trim()) {
      setVendorError('Service Vendor is required')
      return
    }
    setVendorError('')

    if (!isScrapType && !formData.serviceDate) {
      toast.error('Service Date is required')
      return
    }

    if (
      editingLog &&
      !isScrapType &&
      formData.nextServiceDate &&
      formData.serviceDate &&
      formData.nextServiceDate <= formData.serviceDate
    ) {
      toast.error('Next Service Date must be after Service Date')
      return
    }

    try {
      const payload: CreateServiceLogRequest = {
        // BE requires serviceDate; for scrap use today when the field is hidden
        serviceDate: isScrapType ? new Date().toISOString().split('T')[0] : formData.serviceDate,
        serviceType: formData.serviceType,
        performedBy: formData.performedBy.trim(),
      }

      if (!editingLog) {
        payload.assetIds = formData.assetIds
      }

      if (!isScrapType && formData.vendorId && formData.vendorId.trim()) {
        payload.vendorId = formData.vendorId.trim()
      }

      if (editingLog && !isScrapType && formData.cost && formData.cost.trim()) {
        payload.cost = parseFloat(formData.cost)
      }

      if (formData.description && formData.description.trim()) {
        payload.description = formData.description.trim()
      }

      if (editingLog && !isScrapType && formData.nextServiceDate && formData.nextServiceDate.trim()) {
        payload.nextServiceDate = formData.nextServiceDate.trim()
      }

      if (editingLog) {
        await updateMutation.mutateAsync({
          id: editingLog.id,
          data: payload,
        })
        toast.success('Service log updated successfully')
      } else {
        const count = formData.assetIds.length
        await createMutation.mutateAsync(payload)
        toast.success(count > 1 ? `${count} service logs created successfully` : 'Service log created successfully')
      }
      // ✓ on the button for a moment, then close
      flashSaved(handleCloseModal)
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      const errorMessage = err?.response?.data?.message || err?.message || 'Failed to save service log'
      if (errorMessage.toLowerCase().includes('performed by')) {
        setPerformedByError(errorMessage)
        return
      }
      toast.error(errorMessage)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this service log?')) return

    try {
      await deleteMutation.mutateAsync(id)
      toast.success('Service log deleted successfully')
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete service log'
      toast.error(errorMessage)
    }
  }

  const handleOpenCompletionModal = (log: AssetServiceLog) => {
    setCompletingLog(log)
    setCompletionFormData({
      cost: log.cost?.toString() || '',
      nextServiceDate: log.nextServiceDate ? new Date(log.nextServiceDate).toISOString().split('T')[0] : '',
      completionRemarks: '',
    })
    setCompletionDocumentFile(null)
    if (completionFileInputRef.current) completionFileInputRef.current.value = ''
    setIsCompletionModalOpen(true)
  }

  const handleCloseCompletionModal = () => {
    setIsCompletionModalOpen(false)
    setCompletingLog(null)
    setCompletionFormData({
      cost: '',
      nextServiceDate: '',
      completionRemarks: '',
    })
    setCompletionDocumentFile(null)
    if (completionFileInputRef.current) completionFileInputRef.current.value = ''
  }

  const handleComplete = async () => {
    if (!completingLog) return

    if (!completionFormData.completionRemarks.trim()) {
      toast.error('Please provide completion remarks')
      return
    }

    const serviceDateValue = completingLog.serviceDate
      ? new Date(completingLog.serviceDate).toISOString().split('T')[0]
      : ''

    if (
      completionFormData.nextServiceDate &&
      serviceDateValue &&
      completionFormData.nextServiceDate <= serviceDateValue
    ) {
      toast.error('Next Service Date must be after Service Date')
      return
    }

    try {
      const submitData = new FormData()
      submitData.append('completionRemarks', completionFormData.completionRemarks.trim())
      submitData.append('cost', completionFormData.cost !== '' ? completionFormData.cost : '')
      submitData.append('nextServiceDate', completionFormData.nextServiceDate || '')
      if (completionDocumentFile) {
        submitData.append('document', completionDocumentFile)
      }

      await completeMutation.mutateAsync({
        id: completingLog.id,
        data: submitData,
      })
      toast.success(
        completingLog.serviceType === 'scrap'
          ? 'Service log marked as completed. Asset remains scrap.'
          : completingLog.serviceType === 'repair'
            ? 'Service log marked as completed. Asset is now available.'
            : 'Service log marked as completed.',
      )
      flashSaved(handleCloseCompletionModal)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to complete service log'
      toast.error(errorMessage)
    }
  }

  const buildGatePassPreview = (log: AssetServiceLog, gatePass: AssetItemRequest): AssetItemRequest => {
    if (gatePass.assets?.length) return gatePass
    const fromLog =
      log.assets?.map((a) => ({
        id: a.id,
        name: a.name,
        serialNumber: a.serialNumber,
        assetTag: a.assetTag,
      })) ||
      (log.asset
        ? [
            {
              id: log.asset.id,
              name: log.asset.item?.name || '—',
              serialNumber: log.asset.serialNumber,
              assetTag: log.asset.assetTag,
            },
          ]
        : [])
    return { ...gatePass, assets: fromLog }
  }

  const handleViewGatePass = (log: AssetServiceLog) => {
    if (!log.gatePass) return
    setQrPreview(buildGatePassPreview(log, log.gatePass))
  }

  const handleOpenGatePassModal = (log: AssetServiceLog) => {
    if (log.gatePass) {
      handleViewGatePass(log)
      return
    }
    if (!log.performedBy?.trim()) {
      toast.error('Performed By is required to generate a gate pass')
      return
    }
    setGatePassLog(log)
    setGatePassPhone('')
    setGatePassImage('')
    if (gatePassFileInputRef.current) gatePassFileInputRef.current.value = ''
  }

  const handleCloseGatePassModal = () => {
    setGatePassLog(null)
    setGatePassPhone('')
    setGatePassImage('')
    if (gatePassFileInputRef.current) gatePassFileInputRef.current.value = ''
  }

  const handleCopyQrCode = async () => {
    const code = qrPreview?.qrCode?.trim()
    if (!code) {
      toast.error('QR code is not available')
      return
    }
    try {
      await navigator.clipboard.writeText(code)
      toast.success('QR code copied')
    } catch {
      toast.error('Failed to copy QR code')
    }
  }

  const handleDownloadQr = async () => {
    const imageSrc = qrPreview?.qrCodeImage
    const code = qrPreview?.qrCode?.trim() || 'gate-pass-qr'
    if (!imageSrc) {
      toast.error('QR image is not available')
      return
    }
    try {
      const response = await fetch(imageSrc)
      if (!response.ok) throw new Error('Failed to fetch QR image')
      const blob = await response.blob()
      const extension = blob.type.includes('jpeg') || blob.type.includes('jpg') ? 'jpg' : 'png'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `gate-pass-qr-${code}.${extension}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success('QR downloaded')
    } catch {
      toast.error('Failed to download QR')
    }
  }

  const handleGatePassPhoneChange = (value: string) => {
    setGatePassPhone(value.replace(/\D/g, '').slice(0, 10))
  }

  const handleGatePassImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file')
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onloadend = () => {
      setGatePassImage(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const clearGatePassImage = () => {
    setGatePassImage('')
    if (gatePassFileInputRef.current) gatePassFileInputRef.current.value = ''
  }

  const handleGenerateGatePass = async () => {
    if (!gatePassLog) return

    const name = gatePassLog.performedBy?.trim() || ''
    const phone = gatePassPhone.trim()

    if (!name) {
      toast.error('Performed By is required to generate a gate pass')
      return
    }
    if (!/^[a-zA-Z\s]+$/.test(name)) {
      toast.error('Performed By can only contain alphabets for gate pass name')
      return
    }
    if (phone && !/^\d{10}$/.test(phone)) {
      toast.error('Phone must be exactly 10 digits')
      return
    }
    const gateAssetIds = getLogAssetIds(gatePassLog)
    const gateAssetId = gatePassLog.assetId || gateAssetIds[0]
    if (!gateAssetId) {
      toast.error('Asset is required to generate a gate pass')
      return
    }

    try {
      const result = await createGatePassMutation.mutateAsync({
        name,
        phone,
        assetIds: [gateAssetId],
        reason: gatePassLog.serviceType === 'scrap' ? 'scrap' : 'repair',
        problem: gatePassLog.description?.trim() || undefined,
        requestImage: gatePassImage || undefined,
        serviceLogId: gatePassLog.id,
      })
      handleCloseGatePassModal()
      if (result?.data) {
        setQrPreview(buildGatePassPreview(gatePassLog, result.data))
      }
    } catch {
      // toast handled in mutation
    }
  }

  const serviceTypeLabels: Record<ServiceType, string> = {
    repair: 'Repair',
    preventive: 'Preventive',
    inspection: 'Inspection',
    cleaning: 'Cleaning',
    upgrade: 'Upgrade',
    scrap: 'Scrap',
  }

  const columns: ColumnDef<AssetServiceLog>[] = [
    {
      accessorKey: 'asset',
      header: 'Asset',
      cell: ({ row }) => {
        const labels = getLogAssetLabels(row.original)
        const label = labels[0] || '—'
        return <p className="font-medium max-w-[240px] truncate">{label}</p>
      },
    },
    {
      accessorKey: 'serviceType',
      header: 'Service Type',
      cell: ({ row }) => <Badge className="capitalize">{serviceTypeLabels[row.original.serviceType]}</Badge>,
    },
    {
      accessorKey: 'serviceDate',
      header: 'Service Date',
      cell: ({ row }) => formatDisplayDate(row.original.serviceDate),
    },
    {
      accessorKey: 'performedBy',
      header: 'Performed By',
      cell: ({ row }) => row.original.performedBy || '-',
    },
    {
      accessorKey: 'cost',
      header: 'Cost',
      cell: ({ row }) => (row.original.cost ? `₹${row.original.cost.toLocaleString()}` : '-'),
    },
    {
      accessorKey: 'nextServiceDate',
      header: 'Next Service',
      cell: ({ row }) => (row.original.nextServiceDate ? formatDisplayDate(row.original.nextServiceDate) : '-'),
    },
    {
      id: 'document',
      header: 'Document',
      cell: ({ row }) =>
        row.original.documentUrl ? (
          <a
            href={row.original.documentUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2"
            title="View receipt / document"
          >
            {row.original.documentUrl.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i) ? (
              <img
                src={row.original.documentUrl}
                alt="Service document"
                className="w-10 h-10 object-cover rounded border border-gray-200"
                onError={(e) => {
                  ;(e.target as HTMLImageElement).style.display = 'none'
                }}
              />
            ) : (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100">
                <FileText className="h-3 w-3 mr-1" />
                View
              </span>
            )}
          </a>
        ) : (
          '-'
        ),
    },
    {
      accessorKey: 'completionStatus',
      header: 'Status',
      cell: ({ row }) => {
        const log = row.original

        // Scrap is terminal — always show Scrapped.
        if (log.serviceType === 'scrap') {
          return <Badge className="bg-red-100 text-red-800 border-red-200">Scrapped</Badge>
        }

        // Open logs show status from the selected service type (e.g. Repair).
        if (log.completionStatus !== 'completed') {
          const pendingStatusClass: Partial<Record<ServiceType, string>> = {
            repair: 'bg-amber-100 text-amber-800 border-amber-200',
            preventive: 'bg-yellow-100 text-yellow-800 border-yellow-200',
            inspection: 'bg-yellow-100 text-yellow-800 border-yellow-200',
            cleaning: 'bg-yellow-100 text-yellow-800 border-yellow-200',
            upgrade: 'bg-yellow-100 text-yellow-800 border-yellow-200',
          }

          return (
            <Badge className={pendingStatusClass[log.serviceType] || 'bg-yellow-100 text-yellow-800 border-yellow-200'}>
              {serviceTypeLabels[log.serviceType]}
            </Badge>
          )
        }

        return (
          <div>
            <Badge className="bg-green-100 text-green-800">Completed</Badge>
            {log.completedDate && <p className="text-xs text-gray-500 mt-1">{formatDisplayDate(log.completedDate)}</p>}
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const log = row.original
        const isScrap = log.serviceType === 'scrap'
        const hasGatePass = !!log.gatePass
        const canGenerateGatePass = !hasGatePass && (isScrap || log.completionStatus === 'pending')
        const showGatePassAction = hasGatePass || canGenerateGatePass
        const showComplete = !isScrap && log.completionStatus === 'pending'
        return (
          <div className="flex justify-end gap-2 pr-2">
            {showGatePassAction && (
              <PermissionGuard permission="assets:create">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => (hasGatePass ? handleViewGatePass(log) : handleOpenGatePassModal(log))}
                  className="text-blue-600 hover:text-blue-700"
                  title={hasGatePass ? 'View gate pass' : 'Generate gate pass'}
                >
                  <QrCode className="h-4 w-4" />
                </Button>
              </PermissionGuard>
            )}
            {showComplete && (
              <PermissionGuard permission="assets:update">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleOpenCompletionModal(log)}
                  className="text-green-600 hover:text-green-700"
                  title="Mark as completed"
                >
                  <CheckCircle className="h-4 w-4" />
                </Button>
              </PermissionGuard>
            )}
            <PermissionGuard permission="assets:update">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleOpenModal(log)}
                disabled={!isScrap && log.completionStatus === 'completed'}
                title="Edit"
              >
                <Edit className="h-4 w-4" />
              </Button>
            </PermissionGuard>
            <PermissionGuard permission="assets:delete">
              <Button variant="ghost" size="sm" onClick={() => handleDelete(log.id)} title="Delete">
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </PermissionGuard>
          </div>
        )
      },
    },
  ]

  return (
    <>
      <Card>
        <CardContent className="p-6">
          <DataTable
            columns={columns}
            data={serviceLogs}
            isLoading={isLoading}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search service logs..."
            filterActions={
              <PermissionGuard permission="assets:create">
                <Button onClick={() => handleOpenModal()}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Service Log
                </Button>
              </PermissionGuard>
            }
          />
        </CardContent>
      </Card>

      {/* Create/Edit Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingLog ? 'Edit Service Log' : 'Add Service Log'}</DialogTitle>
            <DialogDescription>
              {editingLog ? 'Update service log information' : 'Record a new service log'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-4 sm:px-6 py-4">
            <div>
              <Label htmlFor="categoryId" className="mb-2">
                Category <span className="text-red-500">*</span>
              </Label>
              {editingLog ? (
                <Input value={editingLog.asset?.item?.category?.name || ''} disabled className="bg-gray-50" />
              ) : (
                <Select
                  value={formData.categoryId}
                  onValueChange={(value: string) => {
                    setAssetSearch('')
                    setFormData({
                      ...formData,
                      categoryId: value,
                      assetIds: [],
                    })
                  }}
                >
                  <SelectTrigger className="w-[100%] !h-10">
                    <SelectValue placeholder="Select category first" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div>
              <Label className="mb-2">
                Assets <span className="text-red-500">*</span>
              </Label>
              {editingLog ? (
                <div className="rounded-md border border-input bg-gray-50 p-3 text-sm space-y-1">
                  {getLogAssetLabels(editingLog).map((label) => (
                    <p key={label} className="font-medium">
                      {label}
                    </p>
                  ))}
                </div>
              ) : (
                <>
                  {formData.assetIds.length > 0 && (
                    <p className="text-xs text-muted-foreground mb-2">
                      {formData.assetIds.length} selected — each asset gets its own service log and gate pass.
                    </p>
                  )}
                  <div className="rounded-md border border-input overflow-hidden">
                    <div className="border-b border-input p-2">
                      <Input
                        value={assetSearch}
                        onChange={(e) => setAssetSearch(e.target.value)}
                        placeholder="Search assets..."
                        className="h-8"
                        disabled={!formData.categoryId}
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto p-2 space-y-1">
                      {!formData.categoryId ? (
                        <p className="px-1 py-2 text-sm text-muted-foreground">Select category first</p>
                      ) : filteredAssetOptions.length === 0 ? (
                        <p className="px-1 py-2 text-sm text-muted-foreground">No available assets found</p>
                      ) : (
                        filteredAssetOptions.map((asset) => {
                          const checked = formData.assetIds.includes(asset.id)
                          const label = getAssetOptionLabel(asset)
                          return (
                            <label
                              key={asset.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
                            >
                              <Checkbox checked={checked} onCheckedChange={() => toggleAsset(asset.id)} />
                              <span className="min-w-0 flex-1 truncate">{label}</span>
                            </label>
                          )
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className={`grid gap-4 items-center ${isScrapType ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div>
                <Label htmlFor="serviceType" className="mb-2">
                  Service Type <span className="text-red-500">*</span>
                </Label>
                <Select
                  value={formData.serviceType}
                  onValueChange={(value: string) =>
                    setFormData({
                      ...formData,
                      serviceType: value as ServiceType,
                      ...(value === 'scrap' ? { vendorId: '', cost: '', nextServiceDate: '' } : {}),
                    })
                  }
                >
                  <SelectTrigger className="w-[100%] !h-10">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="repair">Repair</SelectItem>
                    <SelectItem value="preventive">Preventive</SelectItem>
                    <SelectItem value="inspection">Inspection</SelectItem>
                    <SelectItem value="cleaning">Cleaning</SelectItem>
                    <SelectItem value="upgrade">Upgrade</SelectItem>
                    <SelectItem value="scrap">Scrap</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {!isScrapType && (
                <div>
                  <Label htmlFor="serviceDate" className="mb-2">
                    Service Date <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="serviceDate"
                    type="date"
                    value={formData.serviceDate}
                    onChange={(e) =>
                      setFormData((prev) => {
                        const nextServiceDateValue = e.target.value
                        const shouldResetNextDate = prev.nextServiceDate && prev.nextServiceDate <= nextServiceDateValue

                        return {
                          ...prev,
                          serviceDate: nextServiceDateValue,
                          nextServiceDate: shouldResetNextDate ? '' : prev.nextServiceDate,
                        }
                      })
                    }
                  />
                </div>
              )}
            </div>

            <div className={`grid gap-4 ${isScrapType ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div>
                <Label htmlFor="performedBy" className="mb-2">
                  Performed By <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="performedBy"
                  value={formData.performedBy}
                  onChange={(e) => {
                    setFormData({ ...formData, performedBy: e.target.value })
                    if (performedByError) setPerformedByError('')
                  }}
                  placeholder="Technician name"
                  className={performedByError ? 'border-red-500 focus-visible:ring-red-500' : ''}
                />
                {performedByError && <p className="mt-1 text-xs text-red-500">{performedByError}</p>}
              </div>

              {!isScrapType && (
                <div>
                  <Label htmlFor="vendorId" className="mb-2">
                    Service Vendor <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={formData.vendorId}
                    onValueChange={(value: string) => {
                      setFormData({ ...formData, vendorId: value })
                      if (vendorError) setVendorError('')
                    }}
                  >
                    <SelectTrigger className={`w-[100%] !h-10 ${vendorError ? 'border-red-500' : ''}`}>
                      <SelectValue placeholder="Select vendor" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendors.map((vendor) => (
                        <SelectItem key={vendor.id} value={vendor.id}>
                          {vendor.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {vendorError && <p className="mt-1 text-xs text-red-500">{vendorError}</p>}
                </div>
              )}
            </div>

            {editingLog && !isScrapType && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="cost" className="mb-2">
                    Service Cost
                  </Label>
                  <Input
                    id="cost"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.cost}
                    onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <Label htmlFor="nextServiceDate" className="mb-2">
                    Next Service Date
                  </Label>
                  <Input
                    id="nextServiceDate"
                    type="date"
                    value={formData.nextServiceDate}
                    min={
                      formData.serviceDate
                        ? new Date(new Date(formData.serviceDate).getTime() + 24 * 60 * 60 * 1000)
                            .toISOString()
                            .split('T')[0]
                        : undefined
                    }
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        nextServiceDate: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="description" className="mb-2">
                Description
              </Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Service details, issues found, work performed..."
                rows={4}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseModal}>
              Cancel
            </Button>
            <SaveButton
              onClick={handleSubmit}
              saving={createMutation.isPending || updateMutation.isPending}
              saved={saved}
              savedLabel={editingLog ? 'Updated' : 'Created'}
              className="gap-2"
            >
              {editingLog ? 'Update' : 'Create'}
            </SaveButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Completion Modal */}
      <Dialog
        open={isCompletionModalOpen}
        onOpenChange={(open) => {
          if (!open) handleCloseCompletionModal()
          else setIsCompletionModalOpen(true)
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Mark Service as Completed</DialogTitle>
            <DialogDescription>
              {completingLog?.serviceType === 'repair'
                ? 'Review service details and add cost, next service date, remarks, and receipt. The asset will be marked as available once completed.'
                : 'Review service details and add cost, next service date, remarks, and receipt.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-4 sm:px-6 py-4">
            {completingLog && (
              <>
                <div>
                  <Label className="mb-2">Category</Label>
                  <Input value={completingLog.asset?.item?.category?.name || '-'} disabled className="bg-gray-50" />
                </div>

                <div>
                  <Label className="mb-2">Asset</Label>
                  <Input
                    value={
                      completingLog.asset
                        ? [
                            completingLog.asset.item?.name,
                            completingLog.asset.serialNumber,
                            completingLog.asset.assetTag,
                          ]
                            .filter((value) => value && String(value).trim())
                            .join(' - ')
                        : '-'
                    }
                    disabled
                    className="bg-gray-50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 items-center">
                  <div>
                    <Label className="mb-2">Service Type</Label>
                    <Input value={serviceTypeLabels[completingLog.serviceType]} disabled className="bg-gray-50" />
                  </div>
                  <div>
                    <Label className="mb-2">Service Date</Label>
                    <Input
                      value={
                        completingLog.serviceDate ? new Date(completingLog.serviceDate).toISOString().split('T')[0] : ''
                      }
                      disabled
                      className="bg-gray-50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="mb-2">Performed By</Label>
                    <Input value={completingLog.performedBy || '-'} disabled className="bg-gray-50" />
                  </div>
                  <div>
                    <Label className="mb-2">Service Vendor</Label>
                    <Input value={completingLog.vendor?.name || '-'} disabled className="bg-gray-50" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="completionCost" className="mb-2">
                      Service Cost
                    </Label>
                    <Input
                      id="completionCost"
                      type="number"
                      step="0.01"
                      min="0"
                      value={completionFormData.cost}
                      onChange={(e) => setCompletionFormData((prev) => ({ ...prev, cost: e.target.value }))}
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <Label htmlFor="completionNextServiceDate" className="mb-2">
                      Next Service Date
                    </Label>
                    <Input
                      id="completionNextServiceDate"
                      type="date"
                      value={completionFormData.nextServiceDate}
                      min={
                        completingLog.serviceDate
                          ? new Date(new Date(completingLog.serviceDate).getTime() + 24 * 60 * 60 * 1000)
                              .toISOString()
                              .split('T')[0]
                          : undefined
                      }
                      onChange={(e) =>
                        setCompletionFormData((prev) => ({
                          ...prev,
                          nextServiceDate: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="completionRemarks" className="mb-2">
                    Completion Remarks <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id="completionRemarks"
                    value={completionFormData.completionRemarks}
                    onChange={(e) =>
                      setCompletionFormData((prev) => ({
                        ...prev,
                        completionRemarks: e.target.value,
                      }))
                    }
                    placeholder="Describe what was done and the current status..."
                    rows={4}
                  />
                </div>

                <div>
                  <Label htmlFor="completionDocument" className="mb-2">
                    Receipt / Document
                  </Label>
                  <div className="space-y-3">
                    <Input
                      ref={completionFileInputRef}
                      id="completionDocument"
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const selectedFile = e.target.files ? e.target.files[0] : null
                        setCompletionDocumentFile(selectedFile)
                      }}
                    />
                    {completionDocumentFile && (
                      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border">
                        {completionDocumentFile.type.startsWith('image/') ? (
                          <img
                            src={URL.createObjectURL(completionDocumentFile)}
                            alt="Preview"
                            className="w-12 h-12 object-cover rounded border border-gray-200"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-gray-200 rounded flex items-center justify-center">
                            <FileText className="w-6 h-6 text-gray-400" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-700 truncate">{completionDocumentFile.name}</p>
                          <p className="text-xs text-gray-500">{(completionDocumentFile.size / 1024).toFixed(1)} KB</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setCompletionDocumentFile(null)
                            if (completionFileInputRef.current) {
                              completionFileInputRef.current.value = ''
                            }
                          }}
                          className="h-6 w-6 p-0 text-red-600 hover:text-red-700"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                    {!completionDocumentFile && (
                      <p className="text-xs text-gray-500">
                        Upload receipt or supporting document (PDF, image, or DOC).
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseCompletionModal}>
              Cancel
            </Button>
            <SaveButton
              onClick={handleComplete}
              saving={completeMutation.isPending}
              saved={saved}
              savedLabel="Completed"
              className="gap-2 bg-green-600 hover:bg-green-700"
            >
              {!completeMutation.isPending && <CheckCircle className="h-4 w-4" />}
              Mark as Completed
            </SaveButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generate Gate Pass Modal */}
      <Dialog
        open={!!gatePassLog}
        onOpenChange={(open) => {
          if (!open) handleCloseGatePassModal()
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Gate Pass</DialogTitle>
            <DialogDescription>
              Create a gate pass for this service log. Name is taken from Performed By.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-1 py-2">
            {gatePassLog && (
              <div className="rounded-md bg-gray-50 p-3 text-sm space-y-1">
                <p>
                  <span className="text-gray-600">Asset:</span>{' '}
                  <span className="font-medium">{getLogAssetLabels(gatePassLog)[0] || '—'}</span>
                </p>
                <p>
                  <span className="text-gray-600">Performed By:</span>{' '}
                  <span className="font-medium">{gatePassLog.performedBy || '—'}</span>
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="gate-pass-phone" className="mb-2">
                Phone
              </Label>
              <Input
                id="gate-pass-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={gatePassPhone}
                onChange={(e) => handleGatePassPhoneChange(e.target.value)}
                placeholder="10-digit phone number (optional)"
              />
            </div>

            <div>
              <Label className="mb-2">Upload File</Label>
              <div className="flex items-start gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => gatePassFileInputRef.current?.click()}
                  className="gap-2"
                >
                  <Upload className="h-4 w-4" />
                  {gatePassImage ? 'Change Image' : 'Upload Image'}
                </Button>
                <input
                  ref={gatePassFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleGatePassImageChange}
                />
                {gatePassImage ? (
                  <div className="relative">
                    <img
                      src={gatePassImage}
                      alt="Gate pass attachment"
                      className="h-16 w-16 rounded-md object-cover border border-gray-200"
                    />
                    <button
                      type="button"
                      onClick={clearGatePassImage}
                      className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center"
                      aria-label="Remove image"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Optional image shown when the QR is scanned.</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseGatePassModal} disabled={createGatePassMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={handleGenerateGatePass} disabled={createGatePassMutation.isPending}>
              {createGatePassMutation.isPending ? 'Generating...' : 'Generate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!qrPreview} onOpenChange={(open) => !open && setQrPreview(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Service Log Gate Pass</DialogTitle>
            <DialogDescription>Scan this code to view the full gate pass details.</DialogDescription>
          </DialogHeader>
          {qrPreview && (
            <div className="flex flex-col items-center gap-3 py-2">
              {qrPreview.qrCodeImage ? (
                <img
                  src={qrPreview.qrCodeImage}
                  alt="Gate pass QR"
                  className="w-56 h-56 object-contain rounded border border-gray-200 bg-white"
                />
              ) : null}
              <p className="text-sm font-mono font-bold text-gray-700">{qrPreview.qrCode}</p>
              <div className="w-full rounded-lg border border-gray-100 bg-gray-50 p-3 text-sm space-y-1">
                <p>
                  <span className="font-semibold text-gray-700">Name:</span> {qrPreview.name}
                </p>
                <p>
                  <span className="font-semibold text-gray-700">Phone:</span> {qrPreview.phone || '—'}
                </p>
                <p>
                  <span className="font-semibold text-gray-700">Assets:</span>{' '}
                  {qrPreview.assets
                    ?.map((a) => [a.name, a.serialNumber, a.assetTag].filter((v) => v && String(v).trim()).join(' - '))
                    .join(', ') || '—'}
                </p>
                <p>
                  <span className="font-semibold text-gray-700">Description:</span> {qrPreview.problem || '—'}
                </p>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setQrPreview(null)}>
              Close
            </Button>
            <Button variant="outline" onClick={handleCopyQrCode} disabled={!qrPreview?.qrCode}>
              <Copy className="h-4 w-4 mr-2" />
              Copy
            </Button>
            <Button onClick={handleDownloadQr} disabled={!qrPreview?.qrCodeImage}>
              <Download className="h-4 w-4 mr-2" />
              Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default ServiceLogs
