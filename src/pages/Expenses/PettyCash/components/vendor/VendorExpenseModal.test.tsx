import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VendorPayment } from '@/lib/types/vendorPayment'
import VendorExpenseModal from './VendorExpenseModal'

const createMutate = vi.fn()
const updateMutate = vi.fn()

vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashCategories: () => ({
    data: { data: { categories: [{ id: 'c1', name: 'Housekeeping', isActive: true }] } },
  }),
}))
vi.mock('@/hooks/react-query/vendorPayment', () => ({
  useVendorPaymentOptions: () => ({
    data: { data: { vendors: [], residents: [{ id: 'r1', name: 'Saroj Devi' }] } },
  }),
  useCreateVendorPayment: () => ({ mutate: createMutate, isPending: false }),
  useUpdateVendorPayment: () => ({ mutate: updateMutate, isPending: false }),
}))

describe('VendorExpenseModal', () => {
  afterEach(cleanup)

  beforeEach(() => {
    createMutate.mockReset()
    updateMutate.mockReset()
  })

  it('submits an unpaid direct-vendor expense with its items as the payable amount', async () => {
    const user = userEvent.setup()
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)

    await user.type(screen.getByLabelText(/vendor name/i), 'Corner Store')
    await user.type(screen.getByLabelText('Address'), '12 MG Road, Pune 411001')
    await user.type(screen.getByLabelText(/particulars/i), 'Cleaning supplies')
    await user.type(screen.getByLabelText('Item 1 name'), 'Mops')
    await user.type(screen.getByLabelText('Item 1 unit price'), '250')
    await user.clear(screen.getByLabelText('Item 1 quantity'))
    await user.type(screen.getByLabelText('Item 1 quantity'), '2')
    expect(screen.getByText('Total payable:')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add Expense' }))

    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1))
    const input = createMutate.mock.calls[0]![0]
    expect(input).toMatchObject({
      vendorName: 'Corner Store',
      vendorAddress: '12 MG Road, Pune 411001',
      particulars: 'Cleaning supplies',
      paymentStatus: 'UNPAID',
      paidAmount: 0,
      fundingSource: 'BANK_EXTERNAL',
      lineItems: [{ itemName: 'Mops', quantity: 2, unitPrice: 250, payableAmount: 500 }],
    })
    expect(input.supplierId).toBeUndefined()
  })

  it('flags a missing item name, quantity and price on the item', async () => {
    const user = userEvent.setup()
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)
    await user.type(screen.getByLabelText(/vendor name/i), 'Corner Store')
    await user.type(screen.getByLabelText(/particulars/i), 'Something')
    await user.clear(screen.getByLabelText('Item 1 quantity'))
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))

    expect(await screen.findByText(/Item name is required/)).toBeInTheDocument()
    expect(screen.getByText(/Quantity is required/)).toBeInTheDocument()
    expect(screen.getByText(/Unit price is required/)).toBeInTheDocument()
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('only takes digits in the phone number, at most 10, and needs all 10', async () => {
    const user = userEvent.setup()
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)
    const phone = screen.getByLabelText('Phone')

    await user.type(phone, '98a74-563111222')
    expect(phone).toHaveValue('9874563111')

    await user.clear(phone)
    await user.paste('+91 98745 63111')
    expect(phone).toHaveValue('9198745631')

    await user.clear(phone)
    await user.type(phone, '98745')
    await user.type(screen.getByLabelText(/vendor name/i), 'Corner Store')
    await user.type(screen.getByLabelText(/particulars/i), 'Something')
    await user.type(screen.getByLabelText('Item 1 name'), 'Mops')
    await user.type(screen.getByLabelText('Item 1 unit price'), '10')
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))
    expect(await screen.findByText('Enter a 10-digit phone number')).toBeInTheDocument()
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('only takes numbers with up to two decimals in quantity and price', async () => {
    const user = userEvent.setup()
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)
    const price = screen.getByLabelText('Item 1 unit price')
    const qty = screen.getByLabelText('Item 1 quantity')

    await user.type(price, '-12e3.456')
    expect(price).toHaveValue('123.45')
    await user.clear(qty)
    await user.type(qty, '1.2.5x')
    expect(qty).toHaveValue('1.25')
    expect(screen.getByText('Total payable:').parentElement).toHaveTextContent('154.31')
  })

  it('blocks a submit without a vendor name or an amount', async () => {
    const user = userEvent.setup()
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)
    await user.type(screen.getByLabelText(/particulars/i), 'Something')
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))

    expect(await screen.findByText('Vendor name is required')).toBeInTheDocument()
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('edits a record: keeps the category untouched and clears the registered vendor link only for direct vendors', async () => {
    const user = userEvent.setup()
    const record = {
      id: 'vp1',
      paymentNumber: 'VP-261217-0001',
      expenseDate: '2026-12-10T00:00:00.000Z',
      paymentDate: null,
      categoryId: 'c1',
      categoryName: 'Housekeeping',
      vendorType: 'DIRECT',
      supplierId: null,
      vendorName: 'Corner Store',
      vendorPhone: null,
      vendorEmail: null,
      vendorAddress: '5 Park Lane',
      residentId: null,
      residentCharge: null,
      particulars: 'Cleaning supplies',
      billNumber: null,
      payableAmount: '500.00',
      paidAmount: '0.00',
      paymentMode: null,
      fundingSource: 'BANK_EXTERNAL',
      paymentStatus: 'UNPAID',
      acknowledgementChannel: 'NOT_SHARED',
      lineItems: [
        { id: 'l1', itemName: 'Soap', quantity: '2', unitPrice: '250', payableAmount: '500', paidAmount: '0' },
      ],
      documents: [],
    } as unknown as VendorPayment
    render(<VendorExpenseModal open onOpenChange={() => undefined} record={record} />)

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(updateMutate).toHaveBeenCalledTimes(1))
    const { id, input } = updateMutate.mock.calls[0]![0]
    expect(id).toBe('vp1')
    expect(input.categoryId).toBeUndefined()
    expect(input.supplierId).toBe('')
    expect(input.vendorName).toBe('Corner Store')
    expect(input.vendorAddress).toBe('5 Park Lane')
  })

  it('limits the address to 500 characters', () => {
    render(<VendorExpenseModal open onOpenChange={() => undefined} />)
    expect(screen.getByLabelText('Address')).toHaveAttribute('maxlength', '500')
  })

  it('locks the resident and charge once they are on the resident invoice', () => {
    const record = {
      id: 'vp2',
      paymentNumber: 'VP-261217-0002',
      expenseDate: '2026-12-10T00:00:00.000Z',
      categoryId: 'c1',
      categoryName: 'Housekeeping',
      vendorType: 'DIRECT',
      supplierId: null,
      vendorName: 'Corner Store',
      residentId: 'r1',
      residentCharge: '120.00',
      invoiced: true,
      particulars: 'Cleaning supplies',
      payableAmount: '500.00',
      paidAmount: '0.00',
      fundingSource: 'BANK_EXTERNAL',
      paymentStatus: 'UNPAID',
      acknowledgementChannel: 'NOT_SHARED',
      lineItems: [
        { id: 'l1', itemName: 'Soap', quantity: '2', unitPrice: '250', payableAmount: '500', paidAmount: '0' },
      ],
      documents: [],
    } as unknown as VendorPayment
    render(<VendorExpenseModal open onOpenChange={() => undefined} record={record} />)

    expect(screen.getByLabelText('Charge to resident (₹)')).toBeDisabled()
    expect(screen.getByText(/already on the resident’s invoice/i)).toBeInTheDocument()
  })
})
