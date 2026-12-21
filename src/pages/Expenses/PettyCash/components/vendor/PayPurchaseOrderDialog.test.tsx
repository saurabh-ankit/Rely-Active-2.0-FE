import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PayPurchaseOrderDialog from './PayPurchaseOrderDialog'

const mutate = vi.fn()
const mutateService = vi.fn()
const refresh = vi.fn()
let poPayments: Array<Record<string, unknown>> = []
let servicePayments: Array<Record<string, unknown>> = []
let poDetail: { status: string; receipts: unknown[] } = { status: 'approved', receipts: [] }

vi.mock('@/lib/stores/locationStore', () => ({
  useLocationStore: (select: (s: { selectedLocationId: string }) => string) => select({ selectedLocationId: 'loc1' }),
}))
vi.mock('@/hooks/react-query/centerInventory', () => ({
  useCenterData: (_loc: string, _path: string, _params: unknown, enabled = true) => ({
    isLoading: false,
    data: enabled
      ? {
          id: 'po1',
          poNumber: 'PO-1',
          items: [
            { id: 'l1', itemName: 'Paracetamol', orderedDisplay: '4 Strips', agreedPrice: 100 },
            { id: 'l2', itemName: 'Gloves', orderedDisplay: '3 Boxes', agreedPrice: 100 },
          ],
          ...poDetail,
        }
      : undefined,
  }),
}))
vi.mock('@/pages/Inventory/PurchaseOrderForm', () => ({
  PurchaseOrderForm: ({ record, onSaved }: { record: { poNumber: string }; onSaved: (id: string) => void }) => (
    <div role="dialog" aria-label="Edit Purchase Order">
      Editing {record.poNumber}
      <button onClick={() => onSaved('po1')}>Save PO items</button>
    </div>
  ),
}))

vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashCategories: () => ({
    data: { data: { categories: [{ id: 'c1', name: 'Housekeeping', isActive: true }] } },
  }),
}))
vi.mock('@/hooks/react-query/vendorPayment', () => ({
  usePayablePurchaseOrders: () => ({
    isLoading: false,
    data: {
      data: [
        {
          id: 'po1',
          poNumber: 'PO-1',
          status: 'approved',
          supplierId: 's1',
          supplierName: 'Acme',
          createdAt: '',
          total: 700,
          paid: 300,
          outstanding: 400,
        },
        {
          id: 'po2',
          poNumber: 'PO-2',
          status: 'received',
          supplierId: 's1',
          supplierName: 'Acme',
          createdAt: '',
          total: 300,
          paid: 0,
          outstanding: 300,
        },
        {
          id: 'po3',
          poNumber: 'PO-3',
          status: 'approved',
          supplierId: 's2',
          supplierName: 'Other',
          createdAt: '',
          total: 100,
          paid: 0,
          outstanding: 100,
        },
      ],
    },
  }),
  usePayableAssetServices: () => ({
    isLoading: false,
    data: {
      data: [
        {
          id: 'sv1',
          serviceType: 'repair',
          serviceDate: '2026-12-01T00:00:00.000Z',
          completedDate: '2026-12-05T00:00:00.000Z',
          description: null,
          assetId: 'a1',
          assetName: 'Laptop',
          assetLabel: 'Laptop · SN1',
          assetVendorId: 'av1',
          assetVendorName: 'FixIt',
          total: 5000,
          paid: 2000,
          outstanding: 3000,
        },
        {
          id: 'sv2',
          serviceType: 'cleaning',
          serviceDate: '2026-12-02T00:00:00.000Z',
          completedDate: '2026-12-06T00:00:00.000Z',
          description: null,
          assetId: 'a2',
          assetName: 'Printer',
          assetLabel: 'Printer · SN2',
          assetVendorId: 'av1',
          assetVendorName: 'FixIt',
          total: 800,
          paid: 0,
          outstanding: 800,
        },
      ],
    },
  }),
  useAssetServicePayments: (id: string | null | undefined) => ({
    data: id ? { data: { payments: servicePayments } } : undefined,
  }),
  useRecordAssetServicePayment: () => ({ mutate: mutateService, isPending: false }),
  useRecordPoPayment: () => ({ mutate, isPending: false }),
  useRefreshPayablePurchaseOrders: () => refresh,
  usePurchaseOrderPayments: (poId: string | null | undefined) => ({
    data: poId ? { data: { payments: poPayments } } : undefined,
  }),
}))

const chooseStatus = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
  await user.click(screen.getByLabelText('Payment status'))
  await user.click(await screen.findByRole('option', { name: label }))
}

describe('PayPurchaseOrderDialog', () => {
  afterEach(cleanup)
  beforeEach(() => {
    mutate.mockReset()
    mutateService.mockReset()
    servicePayments = []
    refresh.mockReset()
    poDetail = { status: 'approved', receipts: [] }
    poPayments = []
  })

  it('opens on the chosen order with its outstanding balance and records a bank payment', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    // One order at a time by default: the chosen one with its balance filled in and its items listed.
    expect(screen.getByLabelText('Amount to pay on PO-1')).toHaveValue(400)
    expect(screen.getByText('Paracetamol')).toBeInTheDocument()
    expect(screen.queryByLabelText('Amount to pay on PO-2')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/reference/i), 'UTR1')
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
    expect(mutate.mock.calls[0]![0]).toMatchObject({
      paymentStatus: 'PAID',
      poAllocations: [{ poId: 'po1', amount: 400 }],
      paymentMode: 'NET_BANKING',
      fundingSource: 'BANK_EXTERNAL',
      paymentReference: 'UTR1',
    })
  })

  it('refuses more than the outstanding balance and nothing is sent', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await chooseStatus(user, 'Partially paid')
    const amount = screen.getByLabelText('Amount to pay on PO-1')
    await user.type(amount, '500')
    expect(screen.getByText(/Cannot exceed .*400\.00/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/more than the .*400\.00 outstanding/)
    expect(mutate).not.toHaveBeenCalled()
  })

  it('shows what is paid, what is outstanding and the last partial payment', () => {
    poPayments = [
      { id: 'p1', amountPaid: '100', paymentMethod: 'UPI', paymentDate: '2026-12-10T00:00:00.000Z', createdAt: '' },
      {
        id: 'p2',
        amountPaid: '200',
        paymentMethod: 'NET_BANKING',
        paymentDate: '2026-12-15T00:00:00.000Z',
        createdAt: '',
      },
    ]
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    // PO-1: total 700, paid 300, outstanding 400.
    expect(screen.getByText('Paid so far').nextElementSibling).toHaveTextContent('300.00')
    expect(screen.getByText('Paid so far').parentElement).toHaveClass('text-emerald-700')
    expect(screen.getByText('Outstanding').nextElementSibling).toHaveTextContent('400.00')
    expect(screen.getByText('Outstanding').parentElement).toHaveClass('text-amber-700')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '43')
    // The latest payment, not the first.
    expect(screen.getByText(/Last payment/)).toHaveTextContent(/200\.00 on 15 Dec 2026 via Net banking/)
  })

  it('shows no last payment for an order nobody has paid yet', () => {
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)
    expect(screen.queryByText(/Last payment/)).not.toBeInTheDocument()
  })

  it('paying from petty cash switches Net banking to Cash and only offers modes that deduct', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    expect(screen.getByLabelText('Payment mode')).toHaveTextContent('Net banking')
    await user.click(screen.getByLabelText('Paid from'))
    await user.click(await screen.findByRole('option', { name: 'Petty cash' }))

    expect(screen.getByLabelText('Payment mode')).toHaveTextContent('Cash')
    expect(screen.getByText(/will be deducted from the petty cash balance/)).toBeInTheDocument()
    await user.click(screen.getByLabelText('Payment mode'))
    const modes = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(modes).toEqual(['Cash', 'UPI'])
  })

  it('fully paid locks each order at its balance', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    const amount = screen.getByLabelText('Amount to pay on PO-1')
    expect(amount).toHaveAttribute('readonly')
    await user.type(amount, '5')
    expect(amount).toHaveValue(400)
  })

  it('partially paid asks which order and how much, and shows what remains', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await chooseStatus(user, 'Partially paid')
    const amount = screen.getByLabelText('Amount to pay on PO-1')
    expect(amount).not.toHaveAttribute('readonly')
    expect(amount).toHaveValue(null)

    // Nothing entered yet: refused.
    await user.click(screen.getByRole('button', { name: /Record payment/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter how much to pay on PO-1')
    expect(mutate).not.toHaveBeenCalled()

    await user.type(amount, '150')
    expect(screen.getByText(/Remaining after this payment/)).toHaveTextContent('250.00')
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))
    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
    expect(mutate.mock.calls[0]![0]).toMatchObject({
      paymentStatus: 'PARTIALLY_PAID',
      poAllocations: [{ poId: 'po1', amount: 150 }],
    })
  })

  it('partially paid across several orders pays the amount given for each', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await chooseStatus(user, 'Partially paid')
    await user.click(screen.getByRole('switch', { name: 'Select multiple POs' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }))
    await user.type(screen.getByLabelText('Amount to pay on PO-1'), '100')
    await user.type(screen.getByLabelText('Amount to pay on PO-2'), '300')
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
    expect(mutate.mock.calls[0]![0]).toMatchObject({
      paymentStatus: 'PARTIALLY_PAID',
      poAllocations: [
        { poId: 'po1', amount: 100 },
        { poId: 'po2', amount: 300 },
      ],
    })
  })

  it('under verification records the amount with that status', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await chooseStatus(user, 'Under verification')
    const amount = screen.getByLabelText('Amount to pay on PO-1')
    expect(amount).toHaveValue(400)
    await user.clear(amount)
    await user.type(amount, '250')
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
    expect(mutate.mock.calls[0]![0]).toMatchObject({
      paymentStatus: 'UNDER_VERIFICATION',
      poAllocations: [{ poId: 'po1', amount: 250 }],
    })
  })

  it('lets items be added to the chosen order only, and refreshes the balance after', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await user.click(screen.getByRole('button', { name: /Add items/ }))
    expect(screen.getByRole('dialog', { name: 'Edit Purchase Order' })).toHaveTextContent('Editing PO-1')
    await user.click(screen.getByRole('button', { name: 'Save PO items' }))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Edit Purchase Order' })).not.toBeInTheDocument()
  })

  it('does not allow adding items once stock is received', () => {
    poDetail = { status: 'approved', receipts: [{}] }
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)
    expect(screen.getByRole('button', { name: /Add items/ })).toBeDisabled()
    expect(screen.getByText(/no stock received yet/)).toBeInTheDocument()
  })

  it('selects several orders with the switch and Select all, with no add items', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialPoId="po1" />)

    await user.click(screen.getByRole('switch', { name: 'Select multiple POs' }))
    expect(screen.queryByRole('button', { name: /Add items/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Paracetamol')).not.toBeInTheDocument()
    // Only the vendor's own orders are listed.
    expect(screen.getByText('PO-2')).toBeInTheDocument()
    expect(screen.queryByText('PO-3')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Amount to pay on PO-2')).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Select all' }))
    expect(screen.getByLabelText('Amount to pay on PO-1')).toHaveValue(400)
    expect(screen.getByLabelText('Amount to pay on PO-2')).toHaveValue(300)
    await user.click(screen.getByRole('button', { name: /Record payment of/ }))
    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1))
    expect(mutate.mock.calls[0]![0].poAllocations).toEqual([
      { poId: 'po1', amount: 400 },
      { poId: 'po2', amount: 300 },
    ])

    await user.click(screen.getByRole('checkbox', { name: 'Select all' }))
    expect(screen.queryByLabelText('Amount to pay on PO-1')).not.toBeInTheDocument()
  })

  it('needs at least one order ticked', async () => {
    const user = userEvent.setup()
    render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} />)
    await user.click(screen.getByRole('button', { name: /Record payment/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one purchase order')
    expect(mutate).not.toHaveBeenCalled()
  })

  describe('asset vendors', () => {
    const pickVendor = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      await user.click(screen.getByLabelText('Vendor'))
      await user.click(await screen.findByRole('option', { name: new RegExp(`^${name}`) }))
    }

    it('lists inventory and asset vendors in one dropdown, each tagged', async () => {
      const user = userEvent.setup()
      render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} />)

      await user.click(screen.getByLabelText('Vendor'))
      const options = await screen.findAllByRole('option')
      const text = options.map((o) => o.textContent)
      expect(text).toContain('AcmeInventory')
      expect(text).toContain('FixItAsset')
      expect(text).toContain('OtherInventory')
    })

    it('shows the vendor’s completed services instead of purchase orders', async () => {
      const user = userEvent.setup()
      render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} />)

      await pickVendor(user, 'FixIt')
      expect(screen.getByText('Service', { selector: 'label' })).toBeInTheDocument()
      await user.click(screen.getByLabelText('Service'))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toEqual([
        expect.stringContaining('Repair · Laptop · SN1 · Outstanding'),
        expect.stringContaining('Cleaning · Printer · SN2 · Outstanding'),
      ])
      expect(screen.queryByRole('button', { name: /Add items/ })).not.toBeInTheDocument()
    })

    it('opens on a service from the register and pays its balance', async () => {
      const user = userEvent.setup()
      render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialServiceLogId="sv1" />)

      expect(screen.getByLabelText('Amount to pay on Repair · Laptop · SN1')).toHaveValue(3000)
      expect(screen.getByText('Paid so far').nextElementSibling).toHaveTextContent('2,000.00')
      expect(screen.queryByText('Items in this PO')).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /Record payment of/ }))
      await waitFor(() => expect(mutateService).toHaveBeenCalledTimes(1))
      expect(mutate).not.toHaveBeenCalled()
      const sent = mutateService.mock.calls[0]![0]
      expect(sent).toMatchObject({
        paymentStatus: 'PAID',
        serviceAllocations: [{ serviceLogId: 'sv1', amount: 3000 }],
        fundingSource: 'BANK_EXTERNAL',
      })
      expect(sent).not.toHaveProperty('poAllocations')
    })

    it('pays several services of the vendor at once', async () => {
      const user = userEvent.setup()
      render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} initialServiceLogId="sv1" />)

      await user.click(screen.getByRole('switch', { name: 'Select multiple services' }))
      await user.click(screen.getByRole('checkbox', { name: 'Select all' }))
      await user.click(screen.getByRole('button', { name: /Record payment of/ }))

      await waitFor(() => expect(mutateService).toHaveBeenCalledTimes(1))
      expect(mutateService.mock.calls[0]![0].serviceAllocations).toEqual([
        { serviceLogId: 'sv1', amount: 3000 },
        { serviceLogId: 'sv2', amount: 800 },
      ])
    })

    it('asks for a service, not a purchase order', async () => {
      const user = userEvent.setup()
      render(<PayPurchaseOrderDialog open onOpenChange={() => undefined} />)
      await pickVendor(user, 'FixIt')
      await user.click(screen.getByRole('button', { name: /Record payment/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one service')
      expect(mutateService).not.toHaveBeenCalled()
    })
  })
})
