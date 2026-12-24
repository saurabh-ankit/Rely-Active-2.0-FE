import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Edit2, Plus, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { Input } from '@/components/ui/input'
import { useLocationBudgetsQuery } from '@/hooks/react-query/departmentBudget'
import { useManagedDepartmentsQuery, useUpdateDepartmentMutation } from '@/hooks/react-query/rbac'
import { useAuth } from '@/hooks/useAuth'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { ManagedDepartmentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { formatCurrencyINR } from '@/pages/Expenses/PettyCash/constants'
import { DepartmentDialog } from './DepartmentDialog'
import { ManageBudgetDialog } from './ManageBudgetDialog'

const readApiError = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

/**
 * Departments in Global Settings: the standard ones (one per workflow) and custom ones an admin
 * made, each working in one workflow. Custom departments can be renamed
 * and switched off once nobody works in them. Every department has designations (job titles) that
 * Super Admins manage. All departments apply to every property.
 */
export function DepartmentsTab() {
  const { data: departments = [], isLoading } = useManagedDepartmentsQuery()
  const updateDepartment = useUpdateDepartmentMutation()
  const [searchTerm, setSearchTerm] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ManagedDepartmentItem | null>(null)
  // Budgets are kept per property and managed by Super Admins; the table shows the selected property's.
  const { isSuperAdmin } = useAuth()
  const selectedLocationId = useLocationStore((s) => s.selectedLocationId)
  const { data: budgets = [] } = useLocationBudgetsQuery(isSuperAdmin ? selectedLocationId : null)
  const budgetOf = useMemo(() => new Map(budgets.map((b) => [b.departmentId, b])), [budgets])
  const [budgetFor, setBudgetFor] = useState<ManagedDepartmentItem | null>(null)

  const rows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return [...departments]
      .filter(
        (d) =>
          !term ||
          d.name.toLowerCase().includes(term) ||
          (d.flowName || '').toLowerCase().includes(term) ||
          d.jobCategories.some((j) => j.name.toLowerCase().includes(term)) ||
          (d.designations || []).some((x) => x.name.toLowerCase().includes(term)),
      )
      .sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          Number(a.isCustom) - Number(b.isCustom) ||
          a.name.localeCompare(b.name),
      )
  }, [departments, searchTerm])

  const openCreate = () => {
    setEditing(null)
    setDialogOpen(true)
  }
  const openEdit = (d: ManagedDepartmentItem) => {
    setEditing(d)
    setDialogOpen(true)
  }

  const reactivate = async (d: ManagedDepartmentItem) => {
    try {
      await updateDepartment.mutateAsync({ id: d.id, isActive: true })
      notifySuccess(`Department "${d.name}" activated`)
    } catch (error) {
      notifyError('Could not activate the department', readApiError(error, 'Please try again.'))
    }
  }

  const columns = useMemo<ColumnDef<ManagedDepartmentItem>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Department',
        cell: ({ row }) => (
          <div className="min-w-[200px]">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-gray-900">{row.original.name}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  row.original.isCustom ? 'bg-blue-50 text-[#005390]' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {row.original.isCustom ? 'Custom' : 'Standard'}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">{row.original.code}</p>
          </div>
        ),
      },
      {
        accessorKey: 'flowName',
        header: 'Workflow',
        cell: ({ row }) =>
          row.original.flowName ? (
            <span className="text-sm text-gray-700">{row.original.flowName}</span>
          ) : (
            <span className="text-sm text-gray-500 italic">None (Admins only)</span>
          ),
      },
      {
        id: 'designations',
        header: 'Designations',
        cell: ({ row }) => {
          const active = (row.original.designations || []).filter((x) => x.isActive)
          return (
            <div className="flex flex-wrap gap-1 max-w-[320px]">
              {active.map((x) => (
                <span
                  key={x.id}
                  className="rounded-full bg-blue-50 border border-blue-100 px-2 py-0.5 text-[11px] text-[#005390]"
                >
                  {x.name}
                </span>
              ))}
              {active.length === 0 && <span className="text-[11px] font-semibold text-amber-600">None yet</span>}
            </div>
          )
        },
      },
      {
        id: 'jobCategories',
        header: 'Job Categories',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1 max-w-[320px]">
            {row.original.jobCategories
              .filter((j) => j.isActive)
              .map((j) => (
                <span key={j.id} className="rounded-full bg-gray-50 border border-gray-200 px-2 py-0.5 text-[11px]">
                  {j.name}
                </span>
              ))}
          </div>
        ),
      },
      ...(isSuperAdmin
        ? [
            {
              id: 'budget',
              header: 'Budget',
              cell: ({ row }: { row: { original: ManagedDepartmentItem } }) => {
                const b = budgetOf.get(row.original.id)
                if (!b) return <span className="text-[11px] font-semibold text-gray-400">Not set</span>
                return (
                  <div className="text-xs" title="Available · per-expense limit, at the selected property">
                    <p className={`font-semibold ${b.availableAmount < 0 ? 'text-rose-600' : 'text-gray-900'}`}>
                      {formatCurrencyINR(b.availableAmount)}
                    </p>
                    <p className="text-gray-500">
                      Limit {b.expenseLimit == null ? 'none' : formatCurrencyINR(b.expenseLimit)}
                    </p>
                  </div>
                )
              },
            } satisfies ColumnDef<ManagedDepartmentItem>,
          ]
        : []),
      {
        accessorKey: 'staffCount',
        header: 'People',
        cell: ({ row }) => (
          <span className="text-sm text-gray-700" title="Operational Staff · Admins">
            {row.original.staffCount}
            {row.original.adminCount ? <span className="text-gray-400"> · {row.original.adminCount} admin</span> : null}
          </span>
        ),
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              row.original.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
            }`}
          >
            {row.original.isActive ? 'Active' : 'Inactive'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const d = row.original
          const manageBudget = isSuperAdmin && d.isActive && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBudgetFor(d)}
              className="cursor-pointer text-[#005390]"
              aria-label={`Manage budget of ${d.name}`}
            >
              <Wallet className="w-3.5 h-3.5" /> Manage Budget
            </Button>
          )
          if (!d.isCustom) {
            return (
              <div className="flex items-center justify-end gap-2">
                {manageBudget}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => openEdit(d)}
                  className="p-2 rounded-lg text-[#005390] hover:bg-blue-50 cursor-pointer"
                  title="Designations"
                  aria-label={`Designations of ${d.name}`}
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
              </div>
            )
          }
          return (
            <div className="flex items-center justify-end gap-2">
              {manageBudget}
              {d.isActive && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => openEdit(d)}
                  className="p-2 rounded-lg text-[#005390] hover:bg-blue-50 cursor-pointer"
                  title="Edit department"
                  aria-label="Edit department"
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
              )}
              {!d.isActive && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => reactivate(d)}
                  isLoading={updateDepartment.isPending}
                >
                  Activate
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateDepartment.isPending, isSuperAdmin, budgetOf],
  )

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Departments</h2>
        <p className="text-sm text-gray-500">
          Make your own departments and pick the workflow each one works in. Give every department its designations (job
          titles): each Operational Staff and Admin role is given one when they are added. Departments apply to all
          properties.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by department, workflow, job category or designation"
          className="sm:max-w-sm"
        />
        <Button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#005390] px-4 py-2 h-auto text-xs font-bold text-white shadow-sm hover:bg-[#004274] cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add Department
        </Button>
      </div>

      <DataTable columns={columns} data={rows} isLoading={isLoading} pageSize={10} />

      <DepartmentDialog open={dialogOpen} onOpenChange={setDialogOpen} department={editing} />
      <ManageBudgetDialog
        open={!!budgetFor}
        onOpenChange={(open) => !open && setBudgetFor(null)}
        department={budgetFor}
      />
    </div>
  )
}
