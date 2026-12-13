import {
	FileError,
	MAX_UPLOAD_BYTES,
	SHARP_INPUT,
	sniff,
} from '@/lib/repairs/compress'

/*
 * Defect photos are re-encoded before they're stored, whether the browser
 * already shrank them or not: a JPEG no larger than 1600px, turned the right
 * way up, with the camera's metadata (GPS position included) dropped.
 */

/** A JPEG this size at this quality is a few hundred KB, at most a few MB. */
const PHOTO_PX = 1600

export type CompressedPhoto = {
	bytes: Buffer
	type: 'image/jpeg'
	width: number
	height: number
	originalSize: number
}

export async function compressPhoto(
	input: Uint8Array,
): Promise<CompressedPhoto> {
	if (input.length === 0) throw new FileError('The photo is empty.')
	if (input.length > MAX_UPLOAD_BYTES) {
		throw new FileError('The photo is larger than 8 MB.')
	}
	const kind = sniff(input)
	if (!kind || kind === 'pdf') {
		throw new FileError(
			'A defect photo must be a JPEG, PNG, WebP or HEIC image.',
		)
	}
	const sharp = (await import('sharp')).default
	let out: { data: Buffer; info: { width: number; height: number } }
	try {
		// sharp drops EXIF (and with it any GPS position) unless asked to keep it.
		out = await sharp(input, SHARP_INPUT)
			.rotate()
			.resize(PHOTO_PX, PHOTO_PX, {
				fit: 'inside',
				withoutEnlargement: true,
			})
			.flatten({ background: '#ffffff' })
			.jpeg({ quality: 72, mozjpeg: true })
			.toBuffer({ resolveWithObject: true })
	} catch {
		throw new FileError(
			kind === 'heic'
				? 'This HEIC photo could not be read. Send it as a JPEG.'
				: 'The photo could not be read.',
		)
	}
	return {
		bytes: out.data,
		type: 'image/jpeg',
		width: out.info.width,
		height: out.info.height,
		originalSize: input.length,
	}
}
