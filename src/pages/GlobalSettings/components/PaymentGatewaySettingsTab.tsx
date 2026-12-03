import React, { useState } from 'react'
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import PageLoader from '@/components/shared/PageLoader'
import { usePaymentGatewaySettings, useUpdatePaymentGatewaySettings } from '@/hooks/react-query/billing'
import type { GatewayChoice, PaymentGateway, PaymentGatewaySettings } from '@/lib/types/billing'
import { GATEWAY_LABEL } from '@/pages/BillingManagement/components/billingFormat'

const GATEWAYS: PaymentGateway[] = ['RAZORPAY', 'ZOHO_PAYMENTS']
/** Select value for a property that follows the default. */
const USE_DEFAULT = 'DEFAULT'

const choiceLabel = (choice: GatewayChoice) => (choice === 'NONE' ? 'Off (no online payment)' : GATEWAY_LABEL[choice])

export const PaymentGatewaySettingsTab: React.FC = () => {
  const { data, isLoading } = usePaymentGatewaySettings()
  if (isLoading) return <PageLoader isVisible={true} message="Loading..." />
  if (!data) return null
  return <PaymentGatewaySettingsForm key={JSON.stringify(data)} initial={data} />
}

const PaymentGatewaySettingsForm: React.FC<{ initial: PaymentGatewaySettings }> = ({ initial }) => {
  const save = useUpdatePaymentGatewaySettings()
  const [defaultGateway, setDefaultGateway] = useState<GatewayChoice>(initial.defaultGateway)
  const [overrides, setOverrides] = useState<Record<string, GatewayChoice | null>>(() =>
    Object.fromEntries(initial.properties.map((p) => [p.propertyId, p.gateway])),
  )

  const configured = initial.configured
  /** A gateway can be chosen only when its keys are on the server (or it is already chosen, to show it). */
  const options = (current: GatewayChoice | null): GatewayChoice[] => [
    ...GATEWAYS.filter((g) => configured[g] || g === current),
    'NONE',
  ]
  const notConfigured = (choice: GatewayChoice | null) => !!choice && choice !== 'NONE' && !configured[choice]
  const invalid = notConfigured(defaultGateway) || Object.values(overrides).some((choice) => notConfigured(choice))

  const handleSave = () =>
    save.mutate({
      defaultGateway,
      properties: initial.properties.map((p) => ({
        propertyId: p.propertyId,
        gateway: overrides[p.propertyId] ?? null,
      })),
    })

  return (
    <div className="w-full space-y-6">
      <Card className="gap-0 rounded-3xl border border-white/40 bg-white/80 p-6 shadow-lg backdrop-blur-xl">
        <CardHeader className="flex flex-col justify-between gap-4 p-0 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-[#005390]/10 p-3.5 text-[#005390]">
              <CreditCard className="h-7 w-7" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold text-gray-900">Payment Gateway</CardTitle>
              <CardDescription className="mt-1 text-xs text-gray-500">
                Which gateway residents pay bills through — payment links sent from Billing and the Pay button in the
                resident app. Set a default, and choose another gateway for a property if needed.
              </CardDescription>
            </div>
          </div>
          <Button
            onClick={handleSave}
            disabled={save.isPending || invalid}
            className="gap-2 rounded-xl bg-[#005390] text-white hover:bg-[#004475]"
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </Button>
        </CardHeader>
      </Card>

      <Card className="rounded-3xl border border-gray-100 bg-white shadow-sm">
        <CardContent className="space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {GATEWAYS.map((g) => (
              <div key={g} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50/70 p-3">
                {configured[g] ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{GATEWAY_LABEL[g]}</p>
                  <p className="text-xs text-gray-500">
                    {configured[g]
                      ? 'Keys configured on the server'
                      : 'Not configured — add its keys to the server env'}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="max-w-sm">
            <Label htmlFor="default-gateway" className="mb-1.5 block">
              Default gateway
            </Label>
            <NativeSelect
              id="default-gateway"
              className="w-full"
              value={defaultGateway}
              onChange={(e) => setDefaultGateway(e.target.value as GatewayChoice)}
            >
              {options(defaultGateway).map((choice) => (
                <NativeSelectOption key={choice} value={choice}>
                  {choiceLabel(choice)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {!initial.saved && (
              <p className="mt-1.5 text-xs text-gray-500">Not saved yet — this is the first gateway with keys.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border border-gray-100 bg-white shadow-sm">
        <CardHeader className="px-6 pt-6 pb-2">
          <CardTitle className="text-base font-bold text-gray-900">Properties</CardTitle>
          <CardDescription className="text-xs text-gray-500">
            Each property uses the default unless you choose another gateway (e.g. a society with its own account).
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-gray-100 px-6 pb-4">
          {initial.properties.length === 0 && <p className="py-4 text-sm text-gray-500">No properties yet.</p>}
          {initial.properties.map((p) => {
            const value = overrides[p.propertyId] ?? null
            return (
              <div
                key={p.propertyId}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-sm font-medium text-gray-900">{p.propertyName}</p>
                <NativeSelect
                  aria-label={`Payment gateway for ${p.propertyName}`}
                  className="w-full sm:w-64"
                  value={value ?? USE_DEFAULT}
                  onChange={(e) =>
                    setOverrides((prev) => ({
                      ...prev,
                      [p.propertyId]: e.target.value === USE_DEFAULT ? null : (e.target.value as GatewayChoice),
                    }))
                  }
                >
                  <NativeSelectOption value={USE_DEFAULT}>
                    Use default ({choiceLabel(defaultGateway)})
                  </NativeSelectOption>
                  {options(value).map((choice) => (
                    <NativeSelectOption key={choice} value={choice}>
                      {choiceLabel(choice)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
