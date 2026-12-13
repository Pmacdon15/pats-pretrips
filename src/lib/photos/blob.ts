import { del, get, put } from '@vercel/blob'

/*
 * Defect photos in Vercel Blob, always with access 'private': a stored photo
 * has no public URL, and reading one needs the store's token, which only the
 * server has (BLOB_READ_WRITE_TOKEN, set by Vercel when the store is
 * connected to the project). The browser only ever sees /api/photos/{id},
 * which checks the photo is the signed-in driver's. See docs/defect-photos.md.
 */

/** Blob isn't set up on this server: no token. */
export class BlobNotConfiguredError extends Error {
	constructor() {
		super('BLOB_READ_WRITE_TOKEN is not set')
	}
}

export function blobConfigured() {
	return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

function requireBlob() {
	if (!blobConfigured()) throw new BlobNotConfiguredError()
}

/**
 * Stores a photo and returns its pathname. The trip id groups a trip's
 * photos; the name gets a random suffix so pathnames can't be guessed (and
 * can't be read without the token anyway). No email or name goes in it.
 */
export async function putPhoto(
	tripId: number,
	bytes: Buffer,
	contentType: string,
): Promise<string> {
	requireBlob()
	const result = await put(`defect-photos/${tripId}/photo.jpg`, bytes, {
		access: 'private',
		contentType,
		addRandomSuffix: true,
	})
	return result.pathname
}

/** A stored photo's bytes, or null when Blob no longer has it. */
export async function readPhoto(pathname: string): Promise<Buffer | null> {
	requireBlob()
	const result = await get(pathname, { access: 'private' })
	if (result?.statusCode !== 200) return null
	return Buffer.from(await new Response(result.stream).arrayBuffer())
}

/** Deletes stored photos. Missing ones are ignored. */
export async function deletePhotos(pathnames: string[]) {
	if (pathnames.length === 0) return
	requireBlob()
	await del(pathnames)
}
