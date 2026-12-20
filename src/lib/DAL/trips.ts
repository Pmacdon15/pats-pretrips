import { getDriverEmail } from '@/lib/auth'
import { listTripsDb } from '@/lib/db/trips'
import { errorForLog } from '@/lib/log'
import { activeOrgId, getTripInActiveSpace } from '@/lib/trip-space'
import type { Trip } from '@/lib/types/types'

/*
 * The web app's trip reads. This layer checks who's signed in; the cached
 * queries live in src/lib/db/trips.ts and take the driver's email, so each
 * driver gets their own cache entries. A failed query isn't cached, so an
 * empty fallback here never sticks around.
 */

async function requireDriverEmail() {
	const email = await getDriverEmail()
	if (!email) throw new Error('Email is required')
	return email
}

/** The last page of trips the web app reads; list_trips stops there too. */
export const MAX_TRIP_PAGE = 1000

/**
 * The page asked for, as a whole number from 1 to MAX_TRIP_PAGE. It comes
 * from the URL (?page=), so a fraction, an exponent or a huge number would
 * otherwise reach the query's OFFSET (a database error) and the cache key.
 */
export function tripPage(page: number) {
	return Number.isSafeInteger(page)
		? Math.min(Math.max(page, 1), MAX_TRIP_PAGE)
		: 1
}

export async function fetchCurrentTrips(page: number = 1, limit: number = 7) {
	const email = await requireDriverEmail()
	const orgId = await activeOrgId()
	try {
		return await listTripsDb(email, 'current', tripPage(page), limit, orgId)
	} catch (error) {
		console.error('Error fetching trips:', errorForLog(error))
		throw error
	}
}

export async function fetchPastTrips(page: number = 1, limit: number = 7) {
	const email = await requireDriverEmail()
	const orgId = await activeOrgId()
	try {
		return await listTripsDb(email, 'past', tripPage(page), limit, orgId)
	} catch (error) {
		console.error('Error fetching past trips:', errorForLog(error))
		return { trips: [] as Trip[], hasMore: false }
	}
}

/**
 * One of the driver's trips, only in the space it was started in: opened
 * from another organization or the personal space it's not found (#137).
 */
export async function fetchTrip(tripId: number) {
	const email = await requireDriverEmail()
	try {
		return await getTripInActiveSpace(tripId, email)
	} catch (error: unknown) {
		console.error('Error fetching trip:', errorForLog(error))
	}
}
