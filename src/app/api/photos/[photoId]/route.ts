import { getDriverEmail } from '@/lib/auth'
import { getPhotoDb } from '@/lib/db/photos'
import { fileResponse } from '@/lib/file-response'
import { errorForLog } from '@/lib/log'
import { readPhoto } from '@/lib/photos/blob'
import { getTripInActiveSpace } from '@/lib/trip-space'

/*
 * A defect photo, for the signed-in driver who took it. The image is in a
 * private Blob store, so it has no URL of its own: this route reads it with
 * the server's token and serves it sandboxed, see fileResponse.
 * ?download=1 saves it instead.
 */
export async function GET(
	request: Request,
	ctx: RouteContext<'/api/photos/[photoId]'>,
) {
	const { photoId } = await ctx.params
	const id = Number(photoId)
	if (!Number.isInteger(id) || id < 1) {
		return new Response('Not found', { status: 404 })
	}
	const email = await getDriverEmail()
	if (!email) return new Response('Sign in first', { status: 401 })

	const photo = await getPhotoDb(id, email)
	// Only from a trip started in the active space (#137).
	if (!photo || !(await getTripInActiveSpace(photo.trip_id, email))) {
		return new Response('Not found', { status: 404 })
	}

	let bytes: Buffer | null
	try {
		bytes = await readPhoto(photo.pathname)
	} catch (error) {
		console.error(`Could not read defect photo ${id}:`, errorForLog(error))
		return new Response('Could not load the photo', { status: 502 })
	}
	if (!bytes) return new Response('Not found', { status: 404 })

	return fileResponse({
		bytes,
		type: photo.content_type,
		name: `defect-photo-${id}.jpg`,
		download: new URL(request.url).searchParams.has('download'),
		maxAge: 3600,
	})
}
