import { recordEvents } from '@/lib/db/audit-events'
import {
	countTripPhotosDb,
	type DefectPhoto,
	deletePhotoDb,
	getPhotoDb,
	insertPhotoDb,
	listTripPhotosDb,
} from '@/lib/db/photos'
import { getTripDb } from '@/lib/db/trips'
import { errorForLog } from '@/lib/log'
import { FileError } from '@/lib/repairs/compress'
import type { Trip } from '@/lib/types/types'
import { parseDefects } from '@/lib/utils-defects'
import { blobConfigured, deletePhotos, putPhoto, readPhoto } from './blob'
import { compressPhoto } from './compress'
import { MAX_PHOTOS_PER_TRIP } from './places'

/*
 * Defect photos on a pre-trip: added while the trip can still be changed
 * (24 hours, like on-route defects), each optionally tagged with one of the
 * trip's defects. The image goes to the private Blob store, the row to
 * pt_defect_photos. See docs/defect-photos.md.
 */

const DAY_MS = 24 * 60 * 60 * 1000

export const tripIsEditable = (trip: Pick<Trip, 'date'>) =>
	Date.now() - new Date(trip.date).getTime() < DAY_MS

export type PhotoUpload = {
	bytes: Uint8Array
	/** One of the trip's defects, or empty for a general photo. */
	defect?: string | null
}

export type AddPhotosResult =
	| { ok: true; photos: DefectPhoto[] }
	| {
			ok: false
			status:
				| 'not_found'
				| 'locked'
				| 'too_many'
				| 'invalid_file'
				| 'not_configured'
			message: string
	  }

/** Adds photos to one of the driver's trips, in order. */
export async function addTripPhotos(
	driverEmail: string,
	tripId: number,
	uploads: PhotoUpload[],
	source: string,
	userId?: string | null,
	/** The trip, when the caller just read or created it. */
	knownTrip?: Trip,
): Promise<AddPhotosResult> {
	if (uploads.length === 0) return { ok: true, photos: [] }
	if (!blobConfigured()) {
		return {
			ok: false,
			status: 'not_configured',
			message: 'Photo storage isn’t set up on the server yet.',
		}
	}
	const trip = knownTrip ?? (await getTripDb(tripId, driverEmail))
	if (!trip) {
		return { ok: false, status: 'not_found', message: 'Trip not found.' }
	}
	if (!tripIsEditable(trip)) {
		return {
			ok: false,
			status: 'locked',
			message:
				'Photos can only be added within 24 hours of the pre-trip.',
		}
	}
	const existing = await countTripPhotosDb(tripId, driverEmail)
	if (existing + uploads.length > MAX_PHOTOS_PER_TRIP) {
		const left = Math.max(0, MAX_PHOTOS_PER_TRIP - existing)
		return {
			ok: false,
			status: 'too_many',
			message: left
				? `A pre-trip keeps up to ${MAX_PHOTOS_PER_TRIP} photos: you can add ${left} more.`
				: `This pre-trip already has ${MAX_PHOTOS_PER_TRIP} photos. Delete one to add another.`,
		}
	}

	// Every photo is read before any is stored, so a bad one stores none.
	const defects = parseDefects(trip.defects)
	let compressed: Awaited<ReturnType<typeof compressPhoto>>[]
	try {
		compressed = []
		for (const upload of uploads) {
			compressed.push(await compressPhoto(upload.bytes))
		}
	} catch (error) {
		if (error instanceof FileError) {
			return { ok: false, status: 'invalid_file', message: error.message }
		}
		throw error
	}

	const saved: DefectPhoto[] = []
	for (const [i, photo] of compressed.entries()) {
		const wanted = uploads[i].defect?.trim().toLowerCase()
		const defect = wanted
			? (defects.find((d) => d.toLowerCase() === wanted) ?? null)
			: null
		const pathname = await putPhoto(tripId, photo.bytes, photo.type)
		const row = await insertPhotoDb(driverEmail, {
			tripId,
			defect,
			pathname,
			contentType: photo.type,
			size: photo.bytes.length,
			originalSize: photo.originalSize,
			width: photo.width,
			height: photo.height,
			source,
			userId,
		}).catch(async (error) => {
			// Don't leave an image behind that no row points at.
			await deletePhotos([pathname]).catch(() => {})
			throw error
		})
		if (!row) {
			await deletePhotos([pathname]).catch(() => {})
			return {
				ok: false,
				status: 'not_found',
				message: 'Trip not found.',
			}
		}
		saved.push(row)
	}
	await recordEvents(
		{ email: driverEmail, userId },
		{
			action: 'photo.added',
			source,
			tripId,
			details: {
				count: saved.length,
				photo_ids: saved.map((p) => p.id),
				defects: saved.map((p) => p.defect),
			},
		},
	)
	return { ok: true, photos: saved }
}

export type RemovePhotoResult =
	| { ok: true; photo: DefectPhoto }
	| { ok: false; status: 'not_found' | 'locked'; message: string }

/** Deletes one of the driver's photos, row and image, while its trip can change. */
export async function removeTripPhoto(
	driverEmail: string,
	photoId: number,
	source: string,
	userId?: string | null,
): Promise<RemovePhotoResult> {
	const notFound = {
		ok: false,
		status: 'not_found',
		message: 'That photo was not found.',
	} as const
	if (!Number.isInteger(photoId) || photoId < 1) return notFound
	const photo = await getPhotoDb(photoId, driverEmail)
	if (!photo) return notFound
	const trip = await getTripDb(photo.trip_id, driverEmail)
	if (!trip || !tripIsEditable(trip)) {
		return {
			ok: false,
			status: 'locked',
			message:
				'This pre-trip is older than 24 hours, so its photos are kept.',
		}
	}
	const removed = await deletePhotoDb(photoId, driverEmail)
	if (!removed) return notFound
	try {
		await deletePhotos([removed.pathname])
	} catch (error) {
		// The row is gone, so nothing serves it; log the image left behind.
		console.error(
			`Defect photo ${removed.id}: could not delete its image from Blob:`,
			errorForLog(error),
		)
	}
	await recordEvents(
		{ email: driverEmail, userId },
		{
			action: 'photo.deleted',
			source,
			tripId: removed.trip_id,
			details: { photo_id: removed.id, defect: removed.defect },
		},
	)
	return { ok: true, photo: removed }
}

/** A photo with its image, for the PDF and the email. */
export type PhotoWithBytes = DefectPhoto & { bytes: Buffer }

/**
 * The trip's photos with their images, for the PDF and email. Photos that
 * can't be read are left out (and logged); none without Blob or the table.
 */
export async function loadTripPhotos(
	tripId: number,
	driverEmail: string,
): Promise<PhotoWithBytes[]> {
	if (!blobConfigured()) return []
	let photos: DefectPhoto[]
	try {
		photos = await listTripPhotosDb(tripId, driverEmail)
	} catch (error) {
		console.error('Could not list defect photos:', errorForLog(error))
		return []
	}
	const loaded = await Promise.all(
		photos.map(async (photo) => {
			try {
				const bytes = await readPhoto(photo.pathname)
				return bytes ? { ...photo, bytes } : null
			} catch (error) {
				console.error(
					`Could not read defect photo ${photo.id}:`,
					errorForLog(error),
				)
				return null
			}
		}),
	)
	return loaded.filter((p): p is PhotoWithBytes => p !== null)
}
