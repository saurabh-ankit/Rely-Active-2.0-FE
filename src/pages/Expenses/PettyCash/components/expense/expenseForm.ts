import { z } from 'zod'
import { format } from 'date-fns'
import type {
  VendorAcknowledgementChannel,
  VendorDocumentUpload,
  VendorPayment,
  VendorPaymentInput,
} from '@/lib/types/vendorPayment'
import { isNoVendorName } from '../../vendorConstants'
import { LIMITS, MAX_AMOUNT } from '../vendor/inputFilters'
import type { Path, UseFormReturn } from 'react-hook-form'

export const todayYmd = () => format(new Date(), 'yyyy-MM-dd')
export const money = (value: number) => Math.round(value * 100) / 100

const upTo = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`)

// Required checks live in superRefine below, so every missing field is flagged at once.
const lineSchema = z.object({
  itemName: upTo(LIMITS.itemName),
  quantity: z.string().trim(),
  unitPrice: z.string().trim(),
})

export const expenseSchema = z
  .object({
    expenseDate: z.string().min(1, 'Date is required'),
    /** The total, when the items are not listed one by one. */
    amount: z.string().trim(),
    itemised: z.boolean(),
    lineItems: z.array(lineSchema).min(1, 'Add at least one item'),
    particulars: upTo(LIMITS.particulars).min(1, 'Say what it was for'),
    paymentStatus: z.enum(['UNPAID', 'PARTIALLY_PAID', 'UNDER_VERIFICATION', 'PAID']),
    paidAmount: z.string().trim(),
    paymentMode: z.string(),
    fundingSource: z.enum(['BANK_EXTERNAL', 'PETTY_CASH']),
    vendorMode: z.enum(['REGISTERED', 'DIRECT']),
    supplierId: z.string(),
    vendorName: upTo(LIMITS.name),
    vendorPhone: z.string().trim(),
    vendorEmail: upTo(LIMITS.email),
    vendorAddress: upTo(LIMITS.address),
    residentId: z.string(),
    residentCharge: z.string().trim(),
    billNumber: upTo(LIMITS.billNumber),
    bankName: upTo(LIMITS.bank),
    referenceNumber: upTo(LIMITS.reference),
    paymentDate: z.string(),
    newPaymentDescription: upTo(LIMITS.paymentNote),
    remarks: upTo(LIMITS.remarks),
    acknowledgementChannel: z.enum(['NOT_SHARED', 'MANUAL', 'OTHER']),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string | (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path: Array.isArray(path) ? path : [path], message })
    if (v.expenseDate > todayYmd()) issue('expenseDate', 'Date cannot be in the future')
    if (v.paymentDate && v.paymentDate > todayYmd()) issue('paymentDate', 'Payment date cannot be in the future')

    // Someone is still owed money, so it has to be clear who.
    if (v.paymentStatus !== 'PAID') {
      if (v.vendorMode === 'REGISTERED' && !v.supplierId) issue('supplierId', 'Select who is owed')
      if (v.vendorMode === 'DIRECT' && !v.vendorName) issue('vendorName', 'Enter who is owed')
    }
    if (v.vendorMode === 'DIRECT') {
      const contact = v.vendorPhone || v.vendorEmail || v.vendorAddress
      if (v.paymentStatus === 'PAID' && contact && !v.vendorName) issue('vendorName', 'Enter the vendor’s name')
      if (v.vendorPhone && !/^\d{10}$/.test(v.vendorPhone)) issue('vendorPhone', 'Enter a 10-digit phone number')
      if (v.vendorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.vendorEmail))
        issue('vendorEmail', 'Enter a valid email')
    }
    if (v.residentId && Number(v.residentCharge) > MAX_AMOUNT) issue('residentCharge', 'That amount is too large')

    const payable = payableOf(v)
    if (!v.itemised) {
      if (!v.amount) issue('amount', 'Amount is required')
      else if (!(payable > 0)) issue('amount', 'Amount must be above 0')
      else if (payable > MAX_AMOUNT) issue('amount', 'That amount is too large')
    } else {
      v.lineItems.forEach((l, i) => {
        if (!l.itemName) issue(['lineItems', i, 'itemName'], 'Item name is required')
        if (!l.quantity) issue(['lineItems', i, 'quantity'], 'Quantity is required')
        else if (!(Number(l.quantity) > 0)) issue(['lineItems', i, 'quantity'], 'Quantity must be above 0')
        if (!l.unitPrice) issue(['lineItems', i, 'unitPrice'], 'Unit price is required')
      })
      // Missing item fields are flagged under each item; the total is only checked once they are filled.
      if (!v.lineItems.some((l) => !l.itemName || !l.quantity || !l.unitPrice) && payable <= 0)
        issue('lineItems', 'The total must be above 0')
      else if (payable > MAX_AMOUNT) issue('lineItems', 'The total is too large')
    }

    if (v.paymentStatus === 'PARTIALLY_PAID') {
      const paid = Number(v.paidAmount)
      if (!(paid > 0)) issue('paidAmount', 'Enter the amount paid so far')
      else if (paid > payable + 0.01) issue('paidAmount', 'It cannot be more than the total')
    }
    if (v.paymentStatus === 'UNDER_VERIFICATION' && v.paidAmount && Number(v.paidAmount) > payable + 0.01)
      issue('paidAmount', 'It cannot be more than the total')
  })

export type ExpenseFormValues = z.infer<typeof expenseSchema>

export const payableOf = (v: Pick<ExpenseFormValues, 'itemised' | 'amount' | 'lineItems'>): number =>
  money(
    v.itemised
      ? v.lineItems.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0)
      : Number(v.amount) || 0,
  )

export const paidOf = (v: Pick<ExpenseFormValues, 'paymentStatus' | 'paidAmount'>, payable: number): number =>
  v.paymentStatus === 'PAID' ? payable : v.paymentStatus === 'UNPAID' ? 0 : money(Number(v.paidAmount) || 0)

/** One line that only repeats the expense itself is shown as a plain amount. */
const isPlain = (record: VendorPayment) => {
  const [line, ...others] = record.lineItems ?? []
  return (
    !line || (others.length === 0 && Number(line.quantity) === 1 && line.itemName === shortName(record.particulars))
  )
}
const shortName = (particulars: string) => particulars.trim().slice(0, LIMITS.itemName)

/** What the resident is billed now. An older petty cash entry with no price of its own is billed at cost. */
const chargeOf = (record: VendorPayment): string => {
  if (record.residentCharge != null) return String(Number(record.residentCharge))
  return record.sourceType === 'PETTY_CASH' && record.residentId ? String(Number(record.payableAmount)) : ''
}

export const toForm = (record: VendorPayment | null | undefined): ExpenseFormValues => {
  const direct = record && !record.supplierId ? record : null
  return {
    expenseDate: record ? record.expenseDate.slice(0, 10) : todayYmd(),
    amount: record ? String(Number(record.payableAmount)) : '',
    itemised: !!record && !isPlain(record),
    lineItems: record?.lineItems?.length
      ? record.lineItems.map((l) => ({
          itemName: l.itemName,
          quantity: String(Number(l.quantity)),
          unitPrice: String(Number(l.unitPrice)),
        }))
      : [{ itemName: '', quantity: '1', unitPrice: '' }],
    particulars: record?.particulars ?? '',
    // A new expense is most often a small one, already paid from petty cash.
    paymentStatus: record?.paymentStatus ?? 'PAID',
    paidAmount: record && Number(record.paidAmount) > 0 ? String(Number(record.paidAmount)) : '',
    paymentMode: record?.paymentMode && record.paymentMode !== 'PETTY_CASH' ? record.paymentMode : 'CASH',
    fundingSource: record?.fundingSource ?? 'PETTY_CASH',
    vendorMode: record?.supplierId ? 'REGISTERED' : 'DIRECT',
    supplierId: record?.supplierId ?? '',
    vendorName: direct && !isNoVendorName(direct.vendorName) ? direct.vendorName : '',
    vendorPhone: direct?.vendorPhone ?? '',
    vendorEmail: direct?.vendorEmail ?? '',
    vendorAddress: direct?.vendorAddress ?? '',
    residentId: record?.residentId ?? '',
    residentCharge: record ? chargeOf(record) : '',
    billNumber: record?.billNumber ?? '',
    bankName: record?.bankName ?? '',
    referenceNumber: record?.referenceNumber ?? '',
    paymentDate: record?.paymentDate ? record.paymentDate.slice(0, 10) : '',
    newPaymentDescription: '',
    remarks: record?.remarks ?? '',
    acknowledgementChannel:
      record?.acknowledgementChannel === 'MANUAL' || record?.acknowledgementChannel === 'OTHER'
        ? record.acknowledgementChannel
        : 'NOT_SHARED',
  }
}

/** What is sent. The category and the documents are kept outside the form, so they are added by the caller. */
export const toInput = (
  v: ExpenseFormValues,
  record: VendorPayment | null | undefined,
  documents: VendorDocumentUpload[],
): VendorPaymentInput => {
  const payable = payableOf(v)
  const input: VendorPaymentInput = {
    expenseDate: v.expenseDate,
    particulars: v.particulars,
    billNumber: v.billNumber,
    lineItems: v.itemised
      ? v.lineItems.map((l) => ({
          itemName: l.itemName,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          payableAmount: money(Number(l.quantity) * Number(l.unitPrice)),
        }))
      : [{ itemName: shortName(v.particulars), quantity: 1, unitPrice: payable, payableAmount: payable }],
    paymentStatus: v.paymentStatus,
    paidAmount: paidOf(v, payable),
    paymentMode: v.paymentMode,
    fundingSource: v.fundingSource,
    bankName: v.bankName,
    referenceNumber: v.referenceNumber,
    remarks: v.remarks,
    newPaymentDescription: v.newPaymentDescription,
    acknowledgementChannel: v.acknowledgementChannel as Extract<
      VendorAcknowledgementChannel,
      'NOT_SHARED' | 'MANUAL' | 'OTHER'
    >,
    documents,
  }
  if (v.paymentDate) input.paymentDate = v.paymentDate
  else if (record) input.paymentDate = ''
  // Paid the day it was spent, unless another day was given.
  else if (v.paymentStatus !== 'UNPAID') input.paymentDate = v.expenseDate

  if (v.vendorMode === 'REGISTERED' && v.supplierId) {
    input.supplierId = v.supplierId
  } else {
    input.vendorName = v.vendorMode === 'DIRECT' ? v.vendorName : ''
    input.vendorPhone = v.vendorMode === 'DIRECT' ? v.vendorPhone : ''
    input.vendorEmail = v.vendorMode === 'DIRECT' ? v.vendorEmail : ''
    input.vendorAddress = v.vendorMode === 'DIRECT' ? v.vendorAddress : ''
    if (record) input.supplierId = ''
  }
  // Once on the resident's invoice, who is billed and how much stay as they are.
  if (!record?.invoiced) {
    if (v.residentId) input.residentId = v.residentId
    else if (record) input.residentId = ''
    input.residentCharge = v.residentId && v.residentCharge ? Number(v.residentCharge) : ''
  }
  return input
}

/** Registers a field that only ever holds what `filter` lets through, whether typed or pasted. */
export const filteredField = (
  form: Pick<UseFormReturn<ExpenseFormValues>, 'register' | 'setValue'>,
  name: Path<ExpenseFormValues>,
  filter: (value: string) => string,
) =>
  form.register(name, {
    onChange: (event: { target: HTMLInputElement }) => {
      const next = filter(event.target.value)
      if (next === event.target.value) return
      event.target.value = next
      form.setValue(name, next as never, { shouldDirty: true })
    },
  })
