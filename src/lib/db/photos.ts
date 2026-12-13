import { neon } from '@neondatabase/serverless'
import { cacheLife, cacheTag } from 'next/cache'
import { CACHE_TAGS } from '../cache/tags'

/*
 * Defect photos (pt_defect_photos, src/lib/sql/2026-12-13-defect-photos.sql).
 * The rows only: the images are in the private Blob store (src/lib/photos/blob.ts).
 * Every query takes the driver's email, so a driver only ever sees and
 * changes their own.
 */

export type DefectPhoto = {
	id: number
	trip_id: number
	/** The defect it shows; null for a general photo. */
	defect: string | null
	pathname: string
	content_type: string
	size: number
	width: number | null
	height: number | null
	source: string
	created_at: string
}

export type NewPhoto = {
	tripId: number
	defect: string | null
	pathname: string
	contentType: string
	size: number
	originalSize: number
	width: number
	height: number
	source: string
	userId?: string | null
}

const sql = () => neon(`${process.env.DATABASE_URL}`)

const num = (value: unknown) => (value == null ? null : Number(value))

function toPhoto(row: Record<string, unknown>): DefectPhoto {
	return {
		id: Number(row.id),
		trip_id: Number(row.trip_id),
		defect: (row.defect as string | null) || null,
		pathname: String(row.pathname),
		content_type: String(row.content_type),
		size: Number(row.size),
		width: num(row.width),
		height: num(row.height),
		source: String(row.source),
		created_at: new Date(row.created_at as string).toISOString(),
	}
}

/** Saves a photo's row on one of the driver's trips; undefined when it isn't theirs. */
export async function insertPhotoDb(
	driverEmail: string,
	photo: NewPhoto,
): Promise<DefectPhoto | undefined> {
	const [row] = await sql()`
        INSERT INTO pt_defect_photos (
            trip_id, driver_email, clerk_user_id, defect, pathname,
            content_type, size, original_size, width, height, source
        )
        SELECT t.tripId, ${driverEmail}, ${photo.userId || null}, ${photo.defect},
            ${photo.pathname}, ${photo.contentType}, ${photo.size}::int,
            ${photo.originalSize}::int, ${photo.width}::int, ${photo.height}::int,
            ${photo.source}
        FROM PTTrips t
        WHERE t.tripId = ${photo.tripId} AND t.driverEmail = ${driverEmail}
        RETURNING *
    `
	return row ? toPhoto(row) : undefined
}

/** The photos on one of the driver's trips, oldest first, cached with their trips. */
export async function listTripPhotosDb(
	tripId: number,
	driverEmail: string,
): Promise<DefectPhoto[]> {
	'use cache'
	cacheTag(CACHE_TAGS.driverTrips(driverEmail))
	cacheLife('hours')

	const rows = await sql()`
        SELECT id, trip_id, defect, pathname, content_type, size, width,
            height, source, created_at
        FROM pt_defect_photos
        WHERE trip_id = ${tripId} AND driver_email = ${driverEmail}
        ORDER BY id
    `
	return rows.map(toPhoto)
}

/** How many photos a trip has, uncached, for the per-trip limit. */
export async function countTripPhotosDb(
	tripId: number,
	driverEmail: string,
): Promise<number> {
	const [row] = await sql()`
        SELECT COUNT(*)::int AS count FROM pt_defect_photos
        WHERE trip_id = ${tripId} AND driver_email = ${driverEmail}
    `
	// COUNT(*) always answers one row.
	return Number(row.count)
}

/** One of the driver's photos, or undefined. */
export async function getPhotoDb(
	photoId: number,
	driverEmail: string,
): Promise<DefectPhoto | undefined> {
	const [row] = await sql()`
        SELECT id, trip_id, defect, pathname, content_type, size, width,
            height, source, created_at
        FROM pt_defect_photos
        WHERE id = ${photoId} AND driver_email = ${driverEmail}
    `
	return row ? toPhoto(row) : undefined
}

/** Removes one of the driver's photo rows and returns it (its Blob is the caller's to delete). */
export async function deletePhotoDb(
	photoId: number,
	driverEmail: string,
): Promise<DefectPhoto | undefined> {
	const [row] = await sql()`
        DELETE FROM pt_defect_photos
        WHERE id = ${photoId} AND driver_email = ${driverEmail}
        RETURNING *
    `
	return row ? toPhoto(row) : undefined
}
