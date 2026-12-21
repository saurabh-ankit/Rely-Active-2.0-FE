import type { PettyCashUserRef } from './pettyCash'

export type VendorPaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'UNDER_VERIFICATION' | 'PAID'

export type VendorPaymentMode =
  'CASH' | 'UPI' | 'DD' | 'CHEQUE' | 'CARD' | 'NET_BANKING' | 'ONLINE' | 'PETTY_CASH' | 'OTHER'

export type VendorFundingSource = 'PETTY_CASH' | 'BANK_EXTERNAL'

export type VendorType = 'REGISTERED' | 'DIRECT'

export type VendorPaymentSourceType = 'MANUAL' | 'PO' | 'PETTY_CASH' | 'ASSET'

export type VendorAcknowledgementChannel = 'NOT_SHARED' | 'MANUAL' | 'OTHER' | 'WHATSAPP' | 'EMAIL'

export type VendorDocumentType = 'BILL' | 'RECEIPT' | 'OTHER'

export interface VendorPaymentHistoryEntry {
  id: string
  /** Display timestamp, e.g. "17 Dec 2026, 14:05". */
  at: string
  status: string
  amountPaid?: number
  mode?: string | null
  bankName?: string | null
  referenceNumber?: string | null
  note: string
  updatedByName?: string | null
  source?: string | null
}

export interface VendorPaymentLineItem {
  id: string
  itemName: string
  billNumber: string | null
  quantity: number | string
  unitPrice: number | string
  payableAmount: number | string
  paidAmount: number | string
  notes: string | null
  sortOrder: number
}

export interface VendorPaymentDocument {
  id: string
  documentType: VendorDocumentType
  documentName: string
  fileUrl: string
  mimeType: string | null
  fileSize: number | null
  createdAt?: string
}

export interface VendorPayment {
  id: string
  locationId: string
  paymentNumber: string
  expenseDate: string
  paymentDate: string | null
  categoryId: string | null
  categoryName: string
  vendorType: VendorType
  supplierId: string | null
  vendorName: string
  vendorPhone: string | null
  vendorEmail: string | null
  vendorAddress: string | null
  residentId: string | null
  residentCharge: number | string | null
  /** The resident's charge is on their invoice: who, how much and when can no longer change. */
  invoiced?: boolean
  particulars: string
  transactionDetails: string | null
  billNumber: string | null
  poId: string | null
  poNumber: string | null
  /** Set on a record that mirrors a completed asset service (sourceType ASSET). */
  serviceLogId?: string | null
  assetVendorId?: string | null
  payableAmount: number | string
  paidAmount: number | string
  paymentMode: VendorPaymentMode | null
  fundingSource: VendorFundingSource
  paymentStatus: VendorPaymentStatus
  bankName: string | null
  referenceNumber: string | null
  remarks: string | null
  paymentHistory: VendorPaymentHistoryEntry[]
  acknowledgementChannel: VendorAcknowledgementChannel
  acknowledgementSentAt: string | null
  acknowledgementNotes: string | null
  sourceType: VendorPaymentSourceType
  pettyCashId: string | null
  allocationGroupId: string | null
  createdAt: string
  lineItems?: VendorPaymentLineItem[]
  documents?: VendorPaymentDocument[]
  supplier?: { id: string; name: string } | null
  resident?: { id: string; firstName: string; lastName: string | null } | null
  createdByUser?: PettyCashUserRef | null
}

export interface VendorPaymentSummary {
  totalRecords: number
  totalPayable: number
  totalPaid: number
  outstandingPayable: number
  unpaidCount: number
  partialCount: number
  verificationCount: number
  paidCount: number
  pettyCashSpent: number
}

export interface NamedOption {
  id: string
  name: string
}

export interface VendorPaymentFilterOptions {
  vendors: string[]
  categories: string[]
  bankNames: string[]
  residents: NamedOption[]
  addedByUsers: NamedOption[]
}

export interface VendorPaymentPagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface VendorPaymentList {
  records: VendorPayment[]
  pagination: VendorPaymentPagination
  summary: VendorPaymentSummary
  filterOptions: VendorPaymentFilterOptions
}

export interface VendorPaymentFormOptions {
  vendors: Array<{ id: string; name: string; phone: string | null; email: string | null }>
  residents: NamedOption[]
}

export type VendorPaymentSortField =
  | 'paymentNumber'
  | 'expenseDate'
  | 'paymentDate'
  | 'categoryName'
  | 'vendorName'
  | 'payableAmount'
  | 'paidAmount'
  | 'paymentStatus'
  | 'paymentMode'
  | 'createdAt'
  | 'resident'
  | 'addedBy'

export interface VendorPaymentQueryParams {
  page?: number
  limit?: number
  sortBy?: VendorPaymentSortField
  sortOrder?: 'ASC' | 'DESC'
  search?: string
  dateField?: 'expenseDate' | 'paymentDate'
  startDate?: string
  endDate?: string
  /** A department id, or 'general' for records with no department. */
  departmentId?: string
  category?: string
  vendorName?: string
  supplierId?: string
  residentId?: string
  paymentMode?: string
  paymentStatus?: VendorPaymentStatus
  bankName?: string
  acknowledgementChannel?: VendorAcknowledgementChannel
  fundingSource?: VendorFundingSource
  poLinked?: 'PO' | 'NON_PO'
  addedBy?: string
}

export interface VendorLineItemInput {
  itemName: string
  billNumber?: string
  quantity: number
  unitPrice: number
  payableAmount: number
  notes?: string
}

export interface VendorDocumentUpload {
  file: File
  documentType: VendorDocumentType
  documentName: string
}

export interface VendorPaymentInput {
  expenseDate: string
  paymentDate?: string
  categoryId?: string
  categoryIds?: string[]
  categoryDistributions?: Array<{ categoryId: string; percentage: number }>
  supplierId?: string
  vendorName?: string
  vendorPhone?: string
  vendorEmail?: string
  vendorAddress?: string
  residentId?: string
  residentCharge?: number | ''
  particulars: string
  billNumber?: string
  lineItems?: VendorLineItemInput[]
  payableAmount?: number
  paidAmount?: number
  paymentMode?: string
  fundingSource?: VendorFundingSource
  paymentStatus?: VendorPaymentStatus
  bankName?: string
  referenceNumber?: string
  remarks?: string
  newPaymentDescription?: string
  acknowledgementChannel?: 'NOT_SHARED' | 'MANUAL' | 'OTHER'
  acknowledgementNotes?: string
  documents?: VendorDocumentUpload[]
  removedDocIds?: string[]
}

/** A purchase order with something left to pay. */
export interface PayablePurchaseOrder {
  id: string
  poNumber: string
  status: string
  supplierId: string
  supplierName: string
  createdAt: string
  total: number
  paid: number
  outstanding: number
}

export interface PoPayment {
  id: string
  paymentNumber: string
  poId: string
  amountPaid: number | string
  paymentMethod: string
  paymentReference: string | null
  bankName: string | null
  paymentDate: string | null
  notes: string | null
  invoiceUrl: string | null
  pettyCashId: string | null
  allocationGroupId: string | null
  createdAt: string
  createdByName: string | null
}

export interface PoPaymentList {
  purchaseOrder: PayablePurchaseOrder
  payments: PoPayment[]
}

export interface PoPaymentInput {
  poAllocations: Array<{ poId: string; amount: number }>
  /** Fully paid settles every order's balance; the others pay the amounts given. */
  paymentStatus?: Exclude<VendorPaymentStatus, 'UNPAID'>
  paymentMode: string
  fundingSource: VendorFundingSource
  paymentReference?: string
  bankName?: string
  paymentDate?: string
  notes?: string
  categoryId?: string
  categoryIds?: string[]
  categoryDistributions?: Array<{ categoryId: string; percentage: number }>
  acknowledgementChannel?: 'NOT_SHARED' | 'MANUAL' | 'OTHER'
  invoice?: File | null
}

/** A completed asset service with something left to pay its vendor. */
export interface PayableAssetService {
  id: string
  serviceType: string
  serviceDate: string
  completedDate: string | null
  description: string | null
  assetId: string
  assetName: string
  /** "Laptop · SN123 · TAG-7": the asset as it is named in lists. */
  assetLabel: string
  assetVendorId: string
  assetVendorName: string
  total: number
  paid: number
  outstanding: number
}

export interface AssetServicePayment {
  id: string
  paymentNumber: string
  serviceLogId: string
  amountPaid: number | string
  paymentMethod: string
  paymentReference: string | null
  bankName: string | null
  paymentDate: string | null
  notes: string | null
  invoiceUrl: string | null
  pettyCashId: string | null
  allocationGroupId: string | null
  createdAt: string
  createdByName: string | null
}

export interface AssetServicePaymentList {
  service: PayableAssetService
  payments: AssetServicePayment[]
}

export interface AssetServicePaymentInput extends Omit<PoPaymentInput, 'poAllocations'> {
  serviceAllocations: Array<{ serviceLogId: string; amount: number }>
}
