import { getSpace } from '@/lib/auth'
import { getTripDb } from '@/lib/db/trips'
import type { Trip } from '@/lib/types/types'

/*
 * A trip belongs to the space it was started in (PTTrips.clerk_org_id, see
 * docs/organizations.md). The web app shows and changes a trip only in that
 * space: an organization's trip in that organization, a personal trip in the
 * personal space. Opened from any other space it's "not found", as if it
 * didn't exist (issue #137).
 */

/** The active organization's id, or null in the personal space. */
export async function activeOrgId(): Promise<string | null> {
	const space = await getSpace()
	return space?.kind === 'org' ? space.orgId : null
}

/** Whether a trip was started in the space `orgId` (null: personal). */
export function isTripInSpace(
	trip: Pick<Trip, 'clerk_org_id'>,
	orgId: string | null,
) {
	return (trip.clerk_org_id ?? null) === orgId
}

/**
 * One of the driver's trips, when it was started in the active space;
 * undefined when it isn't theirs, doesn't exist, or belongs to another space.
 */
export async function getTripInActiveSpace(
	tripId: number,
	driverEmail: string,
): Promise<Trip | undefined> {
	if (!Number.isInteger(tripId) || tripId < 1) return undefined
	const [trip, orgId] = await Promise.all([
		getTripDb(tripId, driverEmail),
		activeOrgId(),
	])
	return trip && isTripInSpace(trip, orgId) ? trip : undefined
}
