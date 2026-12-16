import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getAmenityArrivalLogAPI,
  getAmenityBookingHistoryAPI,
  type AmenityArrivalLogParams,
  type BookingHistoryParams,
} from '@/lib/services/amenitySlotService'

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

/** One page of the property's Amenities Staff arrival log. */
export const useAmenityArrivalLog = (locationId: string | null | undefined, params: AmenityArrivalLogParams) =>
  useQuery({
    queryKey: ['amenity-arrival-log', locationId, params],
    queryFn: () => getAmenityArrivalLogAPI(locationId!, params),
    enabled: !!locationId && !!params.from && !!params.to,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === locationId ? keepPreviousData(prev) : undefined),
  })
