import { z } from 'zod'
import { type DefectPhoto, getPhotoDb, listTripPhotosDb } from '@/lib/db/photos'
import { appUrl } from '@/lib/email/config'
import { errorForLog } from '@/lib/log'
import { blobConfigured } from '@/lib/photos/blob'
import { photoPath } from '@/lib/photos/paths'
import {
	addTripPhotos,
	loadTripPhotos,
	removeTripPhoto,
	tripIsEditable,
} from '@/lib/photos/photos'
import { MAX_PHOTOS_PER_TRIP } from '@/lib/photos/places'
import { FileError, fromBase64 } from '@/lib/repairs/compress'
import type { Trip } from '@/lib/types/types'
import { repairSource } from './repair-tools'
import { findTripInSpace, isToolResult, tripOrganizationId } from './spaces'
import type { McpCaller, ToolResult } from './tools'

/*
 * Defect photos over MCP: the photos on a trip (as links, and as images the
 * assistant can look at), adding photos the driver sends and deleting one.
 * The same rules as the web app (src/lib/photos/photos.ts): up to
 * MAX_PHOTOS_PER_TRIP per trip, added or deleted within 24 hours.
 */

/** A photo as the assistant sees it, with its link in the app. */
export function photoView(photo: DefectPhoto) {
	return {
		photo_id: photo.id,
		trip_id: photo.trip_id,
		defect: photo.defect,
		url: appUrl() + photoPath(photo.id),
		width: photo.width,
		height: photo.height,
		size_bytes: photo.size,
		added_by: photo.source,
		added_at: photo.created_at,
	}
}

/** A trip's photos for get_trip; none when they can't be listed. */
export async function tripPhotos(caller: McpCaller, trip: Trip) {
	if (!trip.tripid) return []
	try {
		const photos = await listTripPhotosDb(trip.tripid, caller.email)
		return photos.map(photoView)
	} catch (error) {
		console.error('MCP: could not list defect photos:', errorForLog(error))
		return []
	}
}

const tripId = z
	.number()
	.int()
	.positive()
	.describe('The trip, from list_trips, get_trip or start_trip')

export const addDefectPhotosInputSchema = z.object({
	trip_id: tripId,
	organization_id: tripOrganizationId,
	photos: z
		.array(
			z.object({
				image_base64: z
					.string()
					.min(8)
					.max(12_000_000)
					.describe(
						'The photo (JPEG, PNG, WebP or HEIC) as base64. It is resized and compressed before it is saved.',
					),
				defect: z
					.string()
					.trim()
					.max(60)
					.optional()
					.describe(
						'The defect it shows, as listed on the trip (e.g. "Tires"). Leave it out for a general photo.',
					),
			}),
		)
		.min(1)
		.max(MAX_PHOTOS_PER_TRIP)
		.describe(
			`Up to ${MAX_PHOTOS_PER_TRIP} photos a trip keeps in all, counting those already on it`,
		),
})

export async function addDefectPhotos(
	caller: McpCaller,
	args: z.input<typeof addDefectPhotosInputSchema>,
): Promise<ToolResult> {
	const input = addDefectPhotosInputSchema.parse(args)
	// Only on a trip in the space the call names (#137).
	const found = await findTripInSpace(
		caller,
		input.trip_id,
		input.organization_id,
	)
	if (isToolResult(found)) return found
	let uploads: { bytes: Uint8Array; defect?: string }[]
	try {
		uploads = input.photos.map((p) => ({
			bytes: fromBase64(p.image_base64),
			defect: p.defect,
		}))
	} catch (error) {
		if (error instanceof FileError) {
			return {
				summary: error.message,
				data: { status: 'invalid_file' },
				isError: true,
			}
		}
		throw error
	}
	const result = await addTripPhotos(
		caller.email,
		input.trip_id,
		uploads,
		repairSource(caller),
		caller.userId,
		found.trip,
	)
	if (!result.ok) {
		return {
			summary: result.message,
			data: { status: result.status },
			isError: true,
		}
	}
	const photos = result.photos.map(photoView)
	const untagged = input.photos.filter(
		(p, i) => p.defect?.trim() && !result.photos[i].defect,
	).length
	return {
		summary: `Added ${photos.length} photo${photos.length === 1 ? '' : 's'} to trip ${input.trip_id}.${untagged ? ` ${untagged} named a defect that isn't on the trip, so ${untagged === 1 ? 'it was' : 'they were'} saved as general photos.` : ''}`,
		data: { status: 'added', photos },
	}
}

export const getDefectPhotosInputSchema = z.object({
	trip_id: tripId,
	organization_id: tripOrganizationId,
	photo_id: z
		.number()
		.int()
		.positive()
		.optional()
		.describe(
			'Only this photo. Leave it out for all of the trip’s photos.',
		),
})

export async function getDefectPhotos(
	caller: McpCaller,
	args: z.input<typeof getDefectPhotosInputSchema>,
): Promise<ToolResult> {
	const input = getDefectPhotosInputSchema.parse(args)
	// Only a trip in the space the call names (#137).
	const found = await findTripInSpace(
		caller,
		input.trip_id,
		input.organization_id,
	)
	if (isToolResult(found)) return found
	const { trip } = found
	if (!blobConfigured()) {
		return {
			summary: 'Photo storage isn’t set up on the server yet.',
			data: { status: 'not_configured' },
			isError: true,
		}
	}
	const loaded = (await loadTripPhotos(input.trip_id, caller.email)).filter(
		(p) => !input.photo_id || p.id === input.photo_id,
	)
	if (input.photo_id && !loaded.length) {
		return {
			summary: `Photo ${input.photo_id} wasn't found on trip ${input.trip_id}.`,
			data: { status: 'not_found' },
			isError: true,
		}
	}
	const can = tripIsEditable(trip)
	return {
		summary: loaded.length
			? `${loaded.length} photo${loaded.length === 1 ? '' : 's'} on trip ${input.trip_id}, shown below in order.`
			: `Trip ${input.trip_id} has no defect photos.${can ? ' Use add_defect_photos to add some.' : ''}`,
		data: {
			trip_id: input.trip_id,
			can_add_photos: can,
			photos: loaded.map(photoView),
		},
		images: loaded.map((p) => ({
			data: p.bytes.toString('base64'),
			mimeType: p.content_type,
		})),
	}
}

export const deleteDefectPhotoInputSchema = z.object({
	photo_id: z
		.number()
		.int()
		.positive()
		.describe('From get_trip, get_defect_photos or add_defect_photos'),
	organization_id: tripOrganizationId,
})

export async function deleteDefectPhoto(
	caller: McpCaller,
	args: z.input<typeof deleteDefectPhotoInputSchema>,
): Promise<ToolResult> {
	const input = deleteDefectPhotoInputSchema.parse(args)
	// Only from a trip in the space the call names (#137).
	const photo = await getPhotoDb(input.photo_id, caller.email)
	if (!photo) {
		return {
			summary: `Photo ${input.photo_id} wasn't found.`,
			data: { status: 'not_found' },
			isError: true,
		}
	}
	const found = await findTripInSpace(
		caller,
		photo.trip_id,
		input.organization_id,
	)
	if (isToolResult(found)) return found
	const result = await removeTripPhoto(
		caller.email,
		input.photo_id,
		repairSource(caller),
		caller.userId,
	)
	if (!result.ok) {
		return {
			summary: result.message,
			data: { status: result.status },
			isError: true,
		}
	}
	return {
		summary: `Deleted photo ${result.photo.id} from trip ${result.photo.trip_id}.`,
		data: { status: 'deleted', photo_id: result.photo.id },
	}
}
