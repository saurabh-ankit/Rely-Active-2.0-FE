import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAmenityBookingHistoryAPI, type BookingHistoryParams } from '@/lib/services/amenitySlotService'

/** One page of amenity booking history (all amenities when amenityId is null). */
export const useAmenityBookingHistory = (
  locationId: string | null | undefined,
  amenityId: string | null,
  params: BookingHistoryParams,
) =>
  useQuery({
    queryKey: ['amenity-booking-history', locationId, amenityId, params],
    queryFn: () => getAmenityBookingHistoryAPI(locationId!, amenityId, params),
    enabled: !!locationId && !!params.from && !!params.to,
    // Keep the last page on screen while the next loads, but never another property's or amenity's.
    placeholderData: (prev, prevQuery) =>
      prevQuery?.queryKey[1] === locationId && prevQuery?.queryKey[2] === amenityId
        ? keepPreviousData(prev)
        : undefined,
    staleTime: 30_000,
  })
