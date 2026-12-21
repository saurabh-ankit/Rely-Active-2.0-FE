import { useState, type FormEvent } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  useCreatePettyCashCategory,
  useDeletePettyCashCategory,
  usePettyCashCategories,
  useUpdatePettyCashCategory,
} from '@/hooks/react-query/pettyCash'
import type { PettyCashCategory } from '@/lib/types/pettyCash'

interface ManageCategoriesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
}

const ManageCategoriesDialog = ({
  open,
  onOpenChange,
  canCreate,
  canUpdate,
  canDelete,
}: ManageCategoriesDialogProps) => {
  const { data, isLoading } = usePettyCashCategories()
  // Only the categories the user made; the ones that follow the Departments settings are not managed here.
  const categories = (data?.data?.categories ?? [])
    .filter((category) => !category.isSystem)
    .sort((a, b) => a.name.localeCompare(b.name))

  const createMutation = useCreatePettyCashCategory()
  const updateMutation = useUpdatePettyCashCategory()
  const deleteMutation = useDeletePettyCashCategory()

  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [deleting, setDeleting] = useState<PettyCashCategory | null>(null)

  const add = (e: FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    createMutation.mutate({ name }, { onSuccess: () => setNewName('') })
  }

  const saveRename = (category: PettyCashCategory) => {
    const name = editName.trim()
    if (!name || name === category.name) {
      setEditingId(null)
      return
    }
    updateMutation.mutate({ id: category.id, input: { name } }, { onSuccess: () => setEditingId(null) })
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex h-[80vh] max-h-[40rem] flex-col gap-4 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Petty Cash Categories</DialogTitle>
            <DialogDescription>
              Entries are booked against these categories. A category in use cannot be deleted; switch it off instead.
            </DialogDescription>
          </DialogHeader>

          {canCreate && (
            <form onSubmit={add} className="flex shrink-0 gap-2">
              <Input
                value={newName}
                maxLength={100}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New category name"
                aria-label="New category name"
              />
              <Button type="submit" disabled={!newName.trim() || createMutation.isPending}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add
              </Button>
            </form>
          )}

          <div className="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border">
            {isLoading ? (
              <div className="space-y-2 p-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : categories.length === 0 ? (
              <p className="p-4 text-center text-sm text-gray-500">No categories yet.</p>
            ) : (
              categories.map((category) => (
                <div key={category.id} className="flex items-center gap-2 p-2.5">
                  {editingId === category.id ? (
                    <>
                      <Input
                        ref={(el) => el?.focus()}
                        value={editName}
                        maxLength={100}
                        className="h-8"
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveRename(category)
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Save name"
                        disabled={updateMutation.isPending}
                        onClick={() => saveRename(category)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Cancel rename" onClick={() => setEditingId(null)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{category.name}</span>
                      {canUpdate && (
                        <>
                          <Switch
                            checked={category.isActive}
                            disabled={updateMutation.isPending}
                            aria-label={category.isActive ? 'Deactivate category' : 'Activate category'}
                            onCheckedChange={(checked) =>
                              updateMutation.mutate({ id: category.id, input: { isActive: checked } })
                            }
                            className="data-checked:bg-green-600"
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label="Rename category"
                            onClick={() => {
                              setEditingId(category.id)
                              setEditName(category.name)
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Delete category"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => setDeleting(category)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(next) => !next && setDeleting(null)}
        title="Delete category?"
        description={`"${deleting?.name ?? ''}" will be removed. This only works if no petty cash entry uses it.`}
        isPending={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </>
  )
}

export default ManageCategoriesDialog
