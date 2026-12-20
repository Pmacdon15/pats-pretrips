'use server'

import { getDriver } from '@/lib/auth'
import { revalidateDriverTrips } from '@/lib/cache/revalidate'
import { type DefectPhoto, getPhotoDb } from '@/lib/db/photos'
import { errorForLog } from '@/lib/log'
import { photoUploadsFromForm } from '@/lib/photos/form'
import { addTripPhotos, removeTripPhoto } from '@/lib/photos/photos'
import { rateLimit, rateLimitMessage } from '@/lib/rate-limit'
import { PHOTO_WRITES } from '@/lib/rate-limit/limits'
import { getTripInActiveSpace } from '@/lib/trip-space'

/*
 * Defect photos from the web app. The form posts FormData: the trip id and
 * one or more `photo` files, each with a `defect` entry in the same order
 * (empty for a general photo). Photos are shrunk in the browser first; the
 * server compresses them again before they go to the private Blob store.
 */

export async function addDefectPhotos(
	form: FormData,
): Promise<{ value: DefectPhoto[] } | { errorMessage: string }> {
	const driver = await getDriver()
	if (!driver) return { errorMessage: 'Must be logged in' }
	const { email } = driver
	const limited = await rateLimit(PHOTO_WRITES, email)
	if (!limited.ok) {
		return { errorMessage: rateLimitMessage(limited.retryAfter) }
	}
	const tripId = Number(form.get('tripId'))
	if (!Number.isInteger(tripId) || tripId < 1) {
		return { errorMessage: 'Trip not found' }
	}
	try {
		const uploads = await photoUploadsFromForm(form)
		if (uploads.length === 0) return { errorMessage: 'Add a photo first.' }
		// Only on a trip started in the active space (#137).
		const trip = await getTripInActiveSpace(tripId, email)
		if (!trip) return { errorMessage: 'Trip not found' }
		const result = await addTripPhotos(
			email,
			tripId,
			uploads,
			'web',
			driver.userId,
			trip,
		)
		if (!result.ok) return { errorMessage: result.message }
		revalidateDriverTrips(email)
		return { value: result.photos }
	} catch (error) {
		console.error('Error saving defect photos:', errorForLog(error))
		return { errorMessage: 'Could not save the photos. Please try again.' }
	}
}

export async function deleteDefectPhoto(
	photoId: number,
): Promise<{ value: { id: number } } | { errorMessage: string }> {
	const driver = await getDriver()
	if (!driver) return { errorMessage: 'Must be logged in' }
	const { email } = driver
	const limited = await rateLimit(PHOTO_WRITES, email)
	if (!limited.ok) {
		return { errorMessage: rateLimitMessage(limited.retryAfter) }
	}
	// A server action can be called with anything: only a real id reaches
	// the database, as on the photo route.
	if (!Number.isInteger(photoId) || photoId < 1) {
		return { errorMessage: 'That photo was not found.' }
	}
	try {
		// Only from a trip started in the active space (#137).
		const photo = await getPhotoDb(photoId, email)
		if (!photo || !(await getTripInActiveSpace(photo.trip_id, email))) {
			return { errorMessage: 'That photo was not found.' }
		}
		const result = await removeTripPhoto(
			email,
			photoId,
			'web',
			driver.userId,
		)
		if (!result.ok) return { errorMessage: result.message }
		revalidateDriverTrips(email)
		return { value: { id: result.photo.id } }
	} catch (error) {
		console.error('Error deleting defect photo:', errorForLog(error))
		return { errorMessage: 'Could not delete the photo. Please try again.' }
	}
}
