import React from 'react'
import { Package } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { TableCell, TableRow } from '@/components/ui/table'
import { useResidentAssetsQuery } from '@/hooks/react-query/resident'
import { formatDisplayDate } from '@/lib/utils'
import { ClinicalCard, ClinicalErrorBanner, ClinicalTable } from './ClinicalShared'

interface AssignAssetTabProps {
  residentId: string
}

export const AssignAssetTab: React.FC<AssignAssetTabProps> = ({ residentId }) => {
  const assetsQuery = useResidentAssetsQuery(residentId)
  const assets = assetsQuery.data ?? []
  const isLoading = assetsQuery.isLoading

  return (
    <>
      {assetsQuery.isError && <ClinicalErrorBanner message="Failed to load assets for this resident." />}
      <ClinicalCard
        icon={Package}
        iconClassName="text-[#005390]"
        title="Assign Asset"
        count={isLoading ? undefined : assets.length}
      >
        <ClinicalTable
          columns={[
            { label: 'Asset', className: 'w-[24%]' },
            { label: 'Category', className: 'w-[14%]' },
            { label: 'Assigned On', className: 'w-[13%]' },
            { label: 'Expected Return', className: 'w-[13%]' },
            { label: 'Status', className: 'w-[10%]' },
            { label: 'Returned On', className: 'w-[13%]' },
            { label: 'Assigned By', className: 'w-[13%]' },
          ]}
          isLoading={isLoading}
          loadingLabel="Loading assets..."
          isEmpty={assets.length === 0}
          empty={{
            icon: Package,
            title: 'No assets assigned',
            description: 'Assets assigned to this resident appear here.',
          }}
        >
          {assets.map((asset) => (
            <TableRow key={asset.assignmentId} className="align-top hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
              <TableCell className="px-4 py-3.5">
                <div className="font-semibold text-gray-900 dark:text-white">{asset.assetName}</div>
                {(asset.serialNumber || asset.assetTag) && (
                  <div className="text-[11px] text-gray-400 break-all">{asset.serialNumber || asset.assetTag}</div>
                )}
              </TableCell>
              <TableCell className="px-4 py-3.5">{asset.categoryName || '-'}</TableCell>
              <TableCell className="px-4 py-3.5 whitespace-nowrap">{formatDisplayDate(asset.assignedAt)}</TableCell>
              <TableCell className="px-4 py-3.5 whitespace-nowrap">
                {asset.expectedReturnDate ? formatDisplayDate(asset.expectedReturnDate) : '-'}
              </TableCell>
              <TableCell className="px-4 py-3.5">
                {asset.status === 'returned' ? (
                  <Badge className="bg-gray-100 text-gray-800 border-gray-200">Returned</Badge>
                ) : (
                  <Badge className="bg-blue-100 text-blue-800 border-blue-200">Active</Badge>
                )}
              </TableCell>
              <TableCell className="px-4 py-3.5 whitespace-nowrap">
                {asset.returnedAt ? formatDisplayDate(asset.returnedAt) : '-'}
              </TableCell>
              <TableCell className="px-4 py-3.5">{asset.assignedByName || '-'}</TableCell>
            </TableRow>
          ))}
        </ClinicalTable>
      </ClinicalCard>
    </>
  )
}

export default AssignAssetTab
