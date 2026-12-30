import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Banknote, Plus, Wallet, X } from 'lucide-react'
import PageLoader from '@/components/shared/PageLoader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePettyCashDepartmentBalances, usePettyCashEntries, usePettyCashSummary } from '@/hooks/react-query/pettyCash'
import { useVendorPayments } from '@/hooks/react-query/vendorPayment'
import { useExpenseApprovals, useExpenseBudgets } from '@/hooks/react-query/expenseApproval'
import { useAuth } from '@/hooks/useAuth'
import { useLocationContext } from '@/hooks/useLocation'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { getTicketSettlementAPI } from '@/lib/services/serviceBillingService'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import type { PettyCashEntry } from '@/lib/types/pettyCash'
import type { VendorPayment } from '@/lib/types/vendorPayment'
import AnalyticsTab from './components/analytics/AnalyticsTab'
import ApprovalsTab from './components/approvals/ApprovalsTab'
import DeleteEntryDialog from './components/DeleteEntryDialog'
import ManageCategoriesDialog from './components/ManageCategoriesDialog'
import AddMoneyModal from './components/AddMoneyModal'
import ExpenseModal, { ExpenseOfEntry } from './components/expense/ExpenseModal'
import PettyCashLog from './components/PettyCashLog'
import DepartmentSidebar from './components/DepartmentSidebar'
import SpendingLimitDialog from './components/SpendingLimitDialog'
import SummaryKpis from './components/SummaryKpis'
import DeleteVendorPaymentDialog from './components/vendor/DeleteVendorPaymentDialog'
import PayDialog from './components/pay/PayDialog'
import type { PayTarget } from './components/pay/payables'
import { PayVendorDialog } from '@/pages/Tickets/components/PayVendorDialog'
import VendorPaymentDetailsDialog from './components/vendor/VendorPaymentDetailsDialog'
import VendorPaymentsTab from './components/vendor/VendorPaymentsTab'

const CountPill = ({ value }: { value: number | undefined }) =>
  value === undefined ? null : (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{value}</span>
  )

/** Petty Cash & Expenses: the property's cash, each department's share of it, and its expenses. */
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

  // The Add Money form: 'new', or the top-up being corrected.
  const [money, setMoney] = useState<PettyCashEntry | 'new' | null>(null)
  // A spend picked in the cash log, changed as the expense it belongs to.
  const [entryExpense, setEntryExpense] = useState<{ expenseId: string; action: 'edit' | 'delete' } | null>(null)
  const [deleting, setDeleting] = useState<PettyCashEntry | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  // A notification link opens the Approvals tab on its request: /admin/expenses/petty-cash?tab=approvals&request=…
  // A ticket's Pay button opens the payment here: /admin/expenses/petty-cash?payTicket=…
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedPayTicket = searchParams.get('payTicket')
  const linkedRequestId = searchParams.get('request')
  const [tab, setTab] = useState(searchParams.get('tab') === 'approvals' ? 'approvals' : 'expenses')
  const [payTicketId, setPayTicketId] = useState(linkedPayTicket)
  const [fromTicketId, setFromTicketId] = useState(linkedPayTicket)
  // A notification link followed while this page is already open must switch to its tab too.
  const linkKey = `${searchParams.get('tab') ?? ''}|${linkedRequestId ?? ''}|${linkedPayTicket ?? ''}`
  const [seenLink, setSeenLink] = useState(linkKey)
  if (seenLink !== linkKey) {
    setSeenLink(linkKey)
    if (searchParams.get('tab') === 'approvals') setTab('approvals')
    if (linkedPayTicket) {
      setPayTicketId(linkedPayTicket)
      setFromTicketId(linkedPayTicket)
    }
  }
  // The department picked in the sidebar: its id, 'general', or null for everything.
  const [department, setDepartment] = useState<{ id: string; label: string } | null>(null)
  const departmentId = department?.id ?? null
  // Coming from a ticket, its department is picked, so its balance is on screen before and after paying.
  const { data: fromTicket } = useQuery({
    queryKey: ['ticket-settlement', selectedLocationId, fromTicketId, 'department'],
    queryFn: () => getTicketSettlementAPI(selectedLocationId, fromTicketId!),
    enabled: !!fromTicketId && !!selectedLocationId,
  })
  const ticketCategory = fromTicket?.categories.find((c) => c.id === fromTicket.defaultCategoryId)
  const [pickedFor, setPickedFor] = useState<string | null>(null)
  if (fromTicketId && ticketCategory?.departmentId && pickedFor !== fromTicketId) {
    setPickedFor(fromTicketId)
    setDepartment({ id: ticketCategory.departmentId, label: ticketCategory.departmentName })
  }
  const closeTicketPayment = () => {
    setPayTicketId(null)
    if (linkedPayTicket) setSearchParams({}, { replace: true })
  }
  // The Add Expense form: 'new', or the expense being edited.
  const [expense, setExpense] = useState<VendorPayment | 'new' | null>(null)
  const [viewingExpense, setViewingExpense] = useState<VendorPayment | null>(null)
  const [deletingExpense, setDeletingExpense] = useState<VendorPayment | null>(null)
  // The Pay form: 'new' asks who to pay; otherwise it opens with what was picked in the register.
  const [paying, setPaying] = useState<PayTarget | 'new' | null>(null)

  const editEntry = useCallback((entry: PettyCashEntry) => {
    if (entry.type === 'DEDUCT' && entry.expense) setEntryExpense({ expenseId: entry.expense.id, action: 'edit' })
    else setMoney(entry)
  }, [])
  const deleteEntry = useCallback((entry: PettyCashEntry) => {
    if (entry.type === 'DEDUCT' && entry.expense) setEntryExpense({ expenseId: entry.expense.id, action: 'delete' })
    else setDeleting(entry)
  }, [])

  // Tab counts follow the picked department; one row is enough to get the total.
  const { data: logCount } = usePettyCashEntries({ page: 1, limit: 1, ...(departmentId && { departmentId }) })
  const { data: vendorCount } = useVendorPayments({ page: 1, limit: 1, ...(departmentId && { departmentId }) })
  const logTotal = logCount?.data?.pagination?.total
  // Requests waiting for this person's decision, for the tab's count.
  const { data: approvalCounts } = useExpenseApprovals({ scope: 'mine', limit: 1 }, register.canView)
  const vendorTotal = vendorCount?.data?.pagination?.total

  // Spending limits, on the department cards. Only Super Admins may change them: they decide what needs approval.
  const { data: budgets } = useExpenseBudgets()
  const limits = useMemo(
    () => budgets && new Map(budgets.map((b) => [b.departmentId, b.isActive ? b.expenseLimit : null])),
    [budgets],
  )
  const [limitFor, setLimitFor] = useState<{ id: string; name: string } | null>(null)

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
        onEdit={editEntry}
        onDelete={deleteEntry}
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
          {fromTicketId && (
            <Link
              to={`/admin/tickets?ticketId=${fromTicketId}`}
              className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-[#005390] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to ticket {fromTicket?.ticket.ticketNumber}
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Petty Cash &amp; Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">
            What each department has in petty cash, what it spent, and what still has to be paid.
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
            <Button size="sm" variant="outline" onClick={() => setMoney('new')}>
              <Wallet className="mr-1.5 h-4 w-4" />
              Add Money
            </Button>
          )}
          {register.canCreate && (
            <Button size="sm" variant="outline" onClick={() => setPaying('new')}>
              <Banknote className="mr-1.5 h-4 w-4" />
              Pay
            </Button>
          )}
          {register.canCreate && (
            <Button size="sm" onClick={() => setExpense('new')} className="bg-[#2a517c] text-white hover:bg-[#476587]">
              <Plus className="mr-1.5 h-4 w-4" />
              Add Expense
            </Button>
          )}
        </div>
      </header>

      <section
        aria-labelledby="petty-cash-summary-heading"
        className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 sm:p-5"
      >
        <h2 id="petty-cash-summary-heading" className="text-base font-semibold text-slate-900">
          Petty cash at this property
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
            focus={fromTicketId ? (ticketCategory?.departmentId ?? null) : null}
            limits={limits}
            onEditLimit={isSuperAdmin ? setLimitFor : undefined}
            onSelect={(key, label) => setDepartment(key ? { id: key, label: label ?? 'Department' } : null)}
          />
        </div>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          {register.canView ? (
            <Tabs value={tab} onValueChange={setTab} className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList className="w-auto">
                  <TabsTrigger value="expenses">
                    Expenses <CountPill value={vendorTotal} />
                  </TabsTrigger>
                  <TabsTrigger value="cash-log">
                    Cash Log <CountPill value={logTotal} />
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
              <TabsContent value="expenses">
                <VendorPaymentsTab
                  key={`${selectedLocationId}-${departmentId ?? 'all'}`}
                  locationId={selectedLocationId}
                  departmentId={departmentId}
                  canCreate={register.canCreate}
                  canUpdate={register.canUpdate}
                  canDelete={register.canDelete}
                  onPay={setPaying}
                  onPayTicket={setPayTicketId}
                  onView={setViewingExpense}
                  onEdit={setExpense}
                  onDelete={setDeletingExpense}
                />
              </TabsContent>
              <TabsContent value="cash-log">{logSection}</TabsContent>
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
                  Cash Log <CountPill value={logTotal} />
                </h2>
                {filterChip}
              </div>
              {logSection}
            </div>
          )}
        </section>
      </div>

      {money && <AddMoneyModal entry={money === 'new' ? null : money} onClose={() => setMoney(null)} />}
      {entryExpense && <ExpenseOfEntry {...entryExpense} onClose={() => setEntryExpense(null)} />}
      {deleting && <DeleteEntryDialog entry={deleting} onClose={() => setDeleting(null)} />}
      {expense && <ExpenseModal record={expense === 'new' ? null : expense} onClose={() => setExpense(null)} />}
      {viewingExpense && (
        <VendorPaymentDetailsDialog
          record={viewingExpense}
          onClose={() => setViewingExpense(null)}
          canVoid={register.canDelete}
        />
      )}
      {paying && (
        <PayDialog
          locationId={selectedLocationId}
          target={paying === 'new' ? null : paying}
          onClose={() => setPaying(null)}
        />
      )}
      {payTicketId && register.canCreate && (
        <PayVendorDialog ticketId={payTicketId} locationId={selectedLocationId} onClose={closeTicketPayment} />
      )}
      {deletingExpense && (
        <DeleteVendorPaymentDialog record={deletingExpense} onClose={() => setDeletingExpense(null)} />
      )}
      {limitFor && (
        <SpendingLimitDialog department={limitFor} locationId={selectedLocationId} onClose={() => setLimitFor(null)} />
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
