import { Search } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useTaskAllocationQuery } from '@/hooks/react-query/taskChecklist'
import type { TaskAllocationKind, TaskDashboardParams } from '@/lib/types/taskChecklist'
import { AllocationTable } from './AllocationTable'
import { Card2, PillGroup } from './dashboardShared'
import { TablePagination } from './TablePagination'

const KIND_OPTIONS: ReadonlyArray<{ value: TaskAllocationKind | ''; label: string }> = [
  { value: '', label: 'All' },
  { value: 'Team', label: 'Teams' },
  { value: 'Individual', label: 'Individuals' },
]

/**
 * "Staff & team allocation": individuals and teams with their completion rates, paged by the server, with a
 * name search and a teams / individuals switch. Mount it with a `key` that changes with the dashboard's filters
 * so the page and search start over when they do.
 */
export default function AllocationCard({
  kind,
  filters,
  subtitle,
}: {
  kind: 'super-admin' | 'department'
  filters: TaskDashboardParams
  subtitle: string
}) {
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [type, setType] = useState<TaskAllocationKind | ''>('')

  const { data, isLoading } = useTaskAllocationQuery(kind, {
    ...filters,
    page,
    limit,
    ...(type ? { kind: type } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  })

  return (
    <Card2
      title="Staff & team allocation"
      subtitle={subtitle}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              className="h-9 rounded-xl bg-slate-50 pl-8 text-xs"
              placeholder="Search name"
              aria-label="Search staff or team"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <PillGroup<TaskAllocationKind | ''>
            label="Show"
            value={type}
            onChange={(v) => {
              setType(v)
              setPage(1)
            }}
            options={KIND_OPTIONS}
          />
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-2 p-5">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : (
        <AllocationTable rows={data?.items ?? []} />
      )}
      {data && (
        <TablePagination
          page={data.pagination.page}
          limit={data.pagination.limit}
          total={data.pagination.total}
          totalPages={data.pagination.totalPages}
          onPage={setPage}
          onLimit={(n) => {
            setLimit(n)
            setPage(1)
          }}
        />
      )}
    </Card2>
  )
}
