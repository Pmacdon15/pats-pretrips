import { getDriverEmail } from '@/lib/auth'
import { type DefectPhoto, listTripPhotosDb } from '@/lib/db/photos'
import { errorForLog } from '@/lib/log'
import { getTripInActiveSpace } from '@/lib/trip-space'

/* The web app's defect photo reads, for the signed-in driver. */

/**
 * The photos on one of the driver's trips; none when they can't be read
 * (e.g. before src/lib/sql/2026-12-13-defect-photos.sql has run).
 */
export async function fetchTripPhotos(tripId: number): Promise<DefectPhoto[]> {
	const email = await getDriverEmail()
	if (!email || !Number.isInteger(tripId)) return []
	try {
		// Only for a trip in the active space, like the trip itself (#137).
		if (!(await getTripInActiveSpace(tripId, email))) return []
		return await listTripPhotosDb(tripId, email)
	} catch (error) {
		console.error('Error fetching defect photos:', errorForLog(error))
		return []
	}
}
