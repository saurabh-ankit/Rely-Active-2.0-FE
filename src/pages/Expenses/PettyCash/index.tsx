import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import PageLoader from '@/components/shared/PageLoader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePettyCashDepartmentBalances, usePettyCashEntries, usePettyCashSummary } from '@/hooks/react-query/pettyCash'
import { useVendorPayments } from '@/hooks/react-query/vendorPayment'
import { useExpenseApprovals } from '@/hooks/react-query/expenseApproval'
import { useAuth } from '@/hooks/useAuth'
import { useLocationContext } from '@/hooks/useLocation'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import type { PettyCashEntry } from '@/lib/types/pettyCash'
import type { VendorPayment } from '@/lib/types/vendorPayment'
import AnalyticsTab from './components/analytics/AnalyticsTab'
import ApprovalsTab from './components/approvals/ApprovalsTab'
import DeleteEntryDialog from './components/DeleteEntryDialog'
import ManageCategoriesDialog from './components/ManageCategoriesDialog'
import PettyCashEntryModal from './components/PettyCashEntryModal'
import PettyCashLog from './components/PettyCashLog'
import DepartmentSidebar from './components/DepartmentSidebar'
import SummaryKpis from './components/SummaryKpis'
import DeleteVendorPaymentDialog from './components/vendor/DeleteVendorPaymentDialog'
import PayPurchaseOrderDialog from './components/vendor/PayPurchaseOrderDialog'
import VendorExpenseModal from './components/vendor/VendorExpenseModal'
import VendorPaymentDetailsDialog from './components/vendor/VendorPaymentDetailsDialog'
import VendorPaymentsTab from './components/vendor/VendorPaymentsTab'

const CountPill = ({ value }: { value: number | undefined }) =>
  value === undefined ? null : (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{value}</span>
  )

/** Department Budget & Expense → Petty Cash: the property's summary, then its petty cash log. */
const PettyCashPage = () => {
  const { selectedLocationId } = useLocationContext()
  const access = useResourceAccess(RESOURCE.EXPENSES_PETTY_CASH)
  const vendorAccess = useResourceAccess(RESOURCE.EXPENSES_VENDOR_PAYMENTS)
  const approvalsAccess = useResourceAccess(RESOURCE.EXPENSES_APPROVALS)
  const { isSuperAdmin } = useAuth()
  // The server lets anyone with either permission work the register, so the page does too.
  const register = {
    canView: vendorAccess.canView || access.canView,
    canCreate: vendorAccess.canCreate || access.canCreate,
    canUpdate: vendorAccess.canUpdate || access.canUpdate,
    canDelete: vendorAccess.canDelete || access.canDelete,
  }

  const { data, isLoading } = usePettyCashSummary()
  const departmentBalances = usePettyCashDepartmentBalances()
  const departments = useMemo(
    () => departmentBalances.data?.pages.flatMap((page) => page.data.departments) ?? [],
    [departmentBalances.data],
  )
  const { fetchNextPage } = departmentBalances
  const loadMoreDepartments = useCallback(() => void fetchNextPage(), [fetchNextPage])

  const [entryModalOpen, setEntryModalOpen] = useState(false)
  const [editing, setEditing] = useState<PettyCashEntry | null>(null)
  const [deleting, setDeleting] = useState<PettyCashEntry | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  // A notification link opens the Approvals tab on its request: /admin/expenses/petty-cash?tab=approvals&request=…
  const [searchParams] = useSearchParams()
  const linkedRequestId = searchParams.get('request')
  const [tab, setTab] = useState(searchParams.get('tab') === 'approvals' ? 'approvals' : 'petty-cash')
  // A notification link followed while this page is already open must switch to its tab too.
  const linkKey = `${searchParams.get('tab') ?? ''}|${linkedRequestId ?? ''}`
  const [seenLink, setSeenLink] = useState(linkKey)
  if (seenLink !== linkKey) {
    setSeenLink(linkKey)
    if (searchParams.get('tab') === 'approvals') setTab('approvals')
  }
  // The department picked in the sidebar: its id, 'general', or null for everything.
  const [department, setDepartment] = useState<{ id: string; label: string } | null>(null)
  const departmentId = department?.id ?? null
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<VendorPayment | null>(null)
  const [viewingExpense, setViewingExpense] = useState<VendorPayment | null>(null)
  const [deletingExpense, setDeletingExpense] = useState<VendorPayment | null>(null)
  const [payPo, setPayPo] = useState<{ poId: string | null; serviceLogId?: string | null } | null>(null)

  const openEntryModal = useCallback((entry: PettyCashEntry | null) => {
    setEditing(entry)
    setEntryModalOpen(true)
  }, [])

  const openExpenseModal = useCallback((record: VendorPayment | null) => {
    setEditingExpense(record)
    setExpenseModalOpen(true)
  }, [])

  // Tab counts follow the picked department; one row is enough to get the total.
  const { data: logCount } = usePettyCashEntries({ page: 1, limit: 1, ...(departmentId && { departmentId }) })
  const { data: vendorCount } = useVendorPayments({ page: 1, limit: 1, ...(departmentId && { departmentId }) })
  const logTotal = logCount?.data?.pagination?.total
  // Requests waiting for this person's decision, for the tab's count.
  const { data: approvalCounts } = useExpenseApprovals({ scope: 'mine', limit: 1 }, register.canView)
  const vendorTotal = vendorCount?.data?.pagination?.total

  if (!selectedLocationId) return <PageLoader />

  const departmentLabel = department?.label ?? null
  // Analytics compares all departments side by side, so it takes the whole width and has no sidebar.
  const fullWidth = register.canView && (tab === 'analytics' || tab === 'approvals')

  const logSection = (
    <section>
      <PettyCashLog
        key={departmentId ?? 'all'}
        departmentId={departmentId}
        canUpdate={access.canUpdate}
        canDelete={access.canDelete}
        onEdit={openEntryModal}
        onDelete={setDeleting}
      />
    </section>
  )

  const filterChip = departmentLabel && (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 py-1 pl-3 pr-1.5 text-xs font-medium text-indigo-700">
      Filtered by: <span className="font-semibold">{departmentLabel}</span>
      <button
        type="button"
        aria-label="Clear department filter"
        onClick={() => setDepartment(null)}
        className="rounded-full p-0.5 hover:bg-indigo-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  )

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Department Budget &amp; Expense Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track department budgets, petty cash inflows, and vendor expenses in real time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {access.canCreate && (
            <Button size="sm" variant="outline" onClick={() => setCategoriesOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add Category
            </Button>
          )}
          {access.canCreate && (
            <Button
              size="sm"
              onClick={() => openEntryModal(null)}
              className="bg-[#2a517c] text-white hover:bg-[#476587]"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Petty Cash Entry
            </Button>
          )}
        </div>
      </header>

      <section
        aria-labelledby="petty-cash-summary-heading"
        className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 sm:p-5"
      >
        <h2 id="petty-cash-summary-heading" className="text-base font-semibold text-slate-900">
          Location Petty Cash Summary
        </h2>
        <SummaryKpis summary={data?.data} isLoading={isLoading} />
      </section>

      <div className={`grid grid-cols-1 gap-6 ${fullWidth ? '' : 'xl:grid-cols-[340px_minmax(0,1fr)]'}`}>
        {/* On wide screens the sidebar fills this cell, which is as tall as the table card (never shorter than 32rem). */}
        <div className={`relative min-w-0 xl:min-h-[32rem] ${fullWidth ? 'hidden' : ''}`}>
          <DepartmentSidebar
            summary={data?.data}
            departments={departments}
            total={departmentBalances.data?.pages[0]?.data.pagination.total}
            isLoading={isLoading || departmentBalances.isLoading}
            hasNextPage={departmentBalances.hasNextPage}
            isFetchingNextPage={departmentBalances.isFetchingNextPage}
            loadMoreFailed={departmentBalances.isFetchNextPageError}
            onLoadMore={loadMoreDepartments}
            selected={departmentId}
            onSelect={(key, label) => setDepartment(key ? { id: key, label: label ?? 'Department' } : null)}
          />
        </div>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          {register.canView ? (
            <Tabs value={tab} onValueChange={setTab} className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList className="w-auto">
                  <TabsTrigger value="petty-cash">
                    Petty Cash Log <CountPill value={logTotal} />
                  </TabsTrigger>
                  <TabsTrigger value="vendor-payments">
                    Vendor Payments &amp; Expenses <CountPill value={vendorTotal} />
                  </TabsTrigger>
                  <TabsTrigger value="approvals">
                    Approvals{' '}
                    <CountPill
                      value={
                        (isSuperAdmin
                          ? (approvalCounts?.counts.allPending ?? 0)
                          : (approvalCounts?.counts.assignedPending ?? 0) +
                            (approvalCounts?.counts.minePending ?? 0)) || undefined
                      }
                    />
                  </TabsTrigger>
                  <TabsTrigger value="analytics">Analytics</TabsTrigger>
                </TabsList>
                {!fullWidth && filterChip}
              </div>
              <TabsContent value="petty-cash">{logSection}</TabsContent>
              <TabsContent value="vendor-payments">
                <VendorPaymentsTab
                  key={departmentId ?? 'all'}
                  departmentId={departmentId}
                  canCreate={register.canCreate}
                  canUpdate={register.canUpdate}
                  canDelete={register.canDelete}
                  onAdd={() => openExpenseModal(null)}
                  onPayPo={(poId) => setPayPo({ poId })}
                  onPayService={(serviceLogId) => setPayPo({ poId: null, serviceLogId })}
                  onView={setViewingExpense}
                  onEdit={openExpenseModal}
                  onDelete={setDeletingExpense}
                />
              </TabsContent>
              <TabsContent value="approvals">
                <ApprovalsTab
                  key={linkedRequestId ?? 'approvals'}
                  canDecide={approvalsAccess.canUpdate}
                  canSeeAll={isSuperAdmin}
                  initialRequestId={linkedRequestId}
                />
              </TabsContent>
              <TabsContent value="analytics">
                <AnalyticsTab />
              </TabsContent>
            </Tabs>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Petty Cash Log <CountPill value={logTotal} />
                </h2>
                {filterChip}
              </div>
              {logSection}
            </div>
          )}
        </section>
      </div>

      {entryModalOpen && (
        <PettyCashEntryModal open onOpenChange={setEntryModalOpen} entry={editing} key={editing?.id ?? 'new'} />
      )}
      {deleting && <DeleteEntryDialog entry={deleting} onClose={() => setDeleting(null)} />}
      {expenseModalOpen && (
        <VendorExpenseModal
          open
          onOpenChange={setExpenseModalOpen}
          record={editingExpense}
          key={editingExpense?.id ?? 'new-expense'}
        />
      )}
      {viewingExpense && (
        <VendorPaymentDetailsDialog
          record={viewingExpense}
          onClose={() => setViewingExpense(null)}
          canVoid={register.canDelete}
        />
      )}
      {payPo && (
        <PayPurchaseOrderDialog
          open
          onOpenChange={() => setPayPo(null)}
          initialPoId={payPo.poId}
          initialServiceLogId={payPo.serviceLogId ?? null}
        />
      )}
      {deletingExpense && (
        <DeleteVendorPaymentDialog record={deletingExpense} onClose={() => setDeletingExpense(null)} />
      )}
      <ManageCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        canCreate={access.canCreate}
        canUpdate={access.canUpdate}
        canDelete={access.canDelete}
      />
    </div>
  )
}

export default PettyCashPage
