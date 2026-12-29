import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Plus, ReceiptIndianRupee, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  useServiceBillingSettings,
  useRemoveServiceBillingRule,
  useServiceBillingHistory,
} from '@/hooks/react-query/serviceBilling'
import { useLocation } from '@/hooks/useLocation'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import type { RuleChoices, ServiceBillingRule } from '@/lib/types/serviceBilling'
import { RuleDialog } from './components/RuleDialog'
import { chargingOf, displayValue, staffText, FIELD_LABELS } from './ruleForm'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

type Editing = { kind: 'new' } | { kind: 'override'; rule: ServiceBillingRule }

const TermsSummary = ({ terms }: { terms: RuleChoices }) => (
  <div className="space-y-1">
    <p className="text-sm font-semibold text-gray-900">
      {chargingOf(terms).label}
      {terms.defaultServiceAmount !== null && (
        <span className="font-normal text-gray-600">
          , usually {displayValue('defaultServiceAmount', String(terms.defaultServiceAmount))}
        </span>
      )}
    </p>
    <p className="text-sm text-gray-600">{chargingOf(terms).hint}</p>
    <p className="text-xs text-gray-500">{staffText(terms)}</p>
  </div>
)

/** Settings → Service Billing: how the property bills Repair & Maintenance and Concierge tickets. */
const ServiceBillingPage = () => {
  const navigate = useNavigate()
  const { hasResourcePermission, selectedLocationId } = useLocation()
  const canEdit = hasResourcePermission(RESOURCE.SETTINGS_SERVICE_BILLING, 'update')
  const { data, isLoading, isError, refetch } = useServiceBillingSettings()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [removing, setRemoving] = useState<ServiceBillingRule | null>(null)

  const defaultTerms = data ? (data.defaultRule ?? data.fallback) : null
  const jobCategoryOf = (rule: ServiceBillingRule) => data?.jobCategories.find((c) => c.id === rule.jobCategoryId)
  const overrides = data
    ? data.jobCategories.flatMap((c) => data.overrides.filter((rule) => rule.jobCategoryId === c.id))
    : []
  const unused = data?.jobCategories.filter((c) => !overrides.some((rule) => rule.jobCategoryId === c.id)) ?? []

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        icon={ReceiptIndianRupee}
        title="Service Billing"
        description="How residents are charged for Repair & Maintenance and Concierge work."
        onBack={() => navigate('/admin/settings')}
        backLabel="Back to Settings"
      />

      {isLoading && <p className="py-10 text-center text-sm text-gray-500">Loading billing rules…</p>}
      {isError && (
        <div className="space-y-3 py-10 text-center text-sm text-red-600">
          <p>Could not load the billing rules.</p>
          <Button type="button" variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && defaultTerms && (
        <>
          <Card className="gap-4 p-5">
            <div>
              <h3 className="text-base font-bold text-gray-900">Property default</h3>
              <p className="text-xs text-gray-500">
                Used for every job category without its own rule. Nothing to set up.
              </p>
            </div>
            <TermsSummary terms={defaultTerms} />
          </Card>

          <Card className="gap-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Job category rules</h3>
                <p className="text-xs text-gray-500">Replace the default for one kind of work, such as Plumbing.</p>
              </div>
              {canEdit && unused.length > 0 && (
                <Button type="button" size="sm" onClick={() => setEditing({ kind: 'new' })}>
                  <Plus /> Add rule
                </Button>
              )}
            </div>
            {overrides.length === 0 ? (
              <p className="py-4 text-center text-sm text-gray-500">Every job category uses the property default.</p>
            ) : (
              <ul className="space-y-3">
                {overrides.map((rule) => {
                  const category = jobCategoryOf(rule)
                  return (
                    <li key={rule.id} className="space-y-3 rounded-xl border border-gray-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{category?.name}</p>
                          <p className="text-xs text-gray-500">{category?.departmentName}</p>
                        </div>
                        {canEdit && (
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit ${category?.name} rule`}
                              onClick={() => setEditing({ kind: 'override', rule })}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove ${category?.name} rule`}
                              onClick={() => setRemoving(rule)}
                            >
                              <Trash2 className="text-red-600" />
                            </Button>
                          </div>
                        )}
                      </div>
                      <TermsSummary terms={rule} />
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card className="gap-2 p-5">
            <h3 className="text-base font-bold text-gray-900">Change history</h3>
            <RuleHistory key={selectedLocationId} />
          </Card>

          {editing && (
            <RuleDialog
              rule={editing.kind === 'override' ? editing.rule : null}
              initial={defaultTerms}
              jobCategories={editing.kind === 'new' ? unused : data.jobCategories}
              onClose={() => setEditing(null)}
            />
          )}
          {removing && (
            <RemoveRuleDialog
              ruleId={removing.id}
              name={jobCategoryOf(removing)?.name ?? 'job category'}
              onClose={() => setRemoving(null)}
            />
          )}
        </>
      )}
    </div>
  )
}

interface RemoveRuleDialogProps {
  ruleId: string
  name: string
  onClose: () => void
}

/** Removing a rule needs a reason, kept in the history. Mount fresh for each rule. */
function RemoveRuleDialog({ ruleId, name, onClose }: RemoveRuleDialogProps) {
  const [reason, setReason] = useState('')
  const mutation = useRemoveServiceBillingRule()
  const trimmed = reason.trim()

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remove the {name} rule?</DialogTitle>
          <DialogDescription>New {name} tickets will use the property default.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="sb-remove-reason">
            Reason <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="sb-remove-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!trimmed || mutation.isPending}
            onClick={() => mutation.mutate({ ruleId, reason: trimmed }, { onSuccess: onClose })}
          >
            {mutation.isPending ? 'Removing...' : 'Remove'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const ACTIONS = { CREATED: 'added', UPDATED: 'changed', REMOVED: 'removed' } as const

const when = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

/** Who changed which billing rule, when and why. Mount fresh for each property. */
function RuleHistory() {
  const [page, setPage] = useState(1)
  const { data, isLoading, isError } = useServiceBillingHistory(page, true)

  if (isLoading) return <p className="py-6 text-center text-sm text-gray-500">Loading history…</p>
  if (isError || !data) return <p className="py-6 text-center text-sm text-red-600">Could not load the history.</p>
  if (!data.items.length) return <p className="py-6 text-center text-sm text-gray-500">No changes yet.</p>

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-gray-100">
        {data.items.map((item) => (
          <li key={item.changeId} className="py-3">
            <div className="flex flex-wrap justify-between gap-x-4 text-sm">
              <p className="font-semibold text-gray-900">
                {item.label} {ACTIONS[item.action]}
              </p>
              <p className="text-xs text-gray-500">
                {item.performedByName}, {when(item.at)}
              </p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-gray-600">
              {item.changes
                .map(({ field, oldValue, newValue }) => {
                  const label = FIELD_LABELS[field] ?? field
                  if (item.action === 'CREATED') return `${label}: ${displayValue(field, newValue)}`
                  if (item.action === 'REMOVED') return `${label}: ${displayValue(field, oldValue)}`
                  return `${label}: ${displayValue(field, oldValue)} → ${displayValue(field, newValue)}`
                })
                .join(' · ')}
            </p>
            {item.reason && <p className="mt-1 text-xs text-gray-600">Reason: {item.reason}</p>}
          </li>
        ))}
      </ul>
      {data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-3 text-xs text-gray-600">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          Page {page} of {data.pagination.totalPages}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Older
          </Button>
        </div>
      )}
    </div>
  )
}

export default ServiceBillingPage
