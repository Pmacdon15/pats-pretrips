import type { PhotoUpload } from './photos'
import { MAX_PHOTOS_PER_TRIP } from './places'

/**
 * The photos in a FormData: each `photo` file with the `defect` entry at the
 * same position. Empty files are skipped; at most one trip's worth is read.
 */
export async function photoUploadsFromForm(
	form: FormData,
): Promise<PhotoUpload[]> {
	const files = form.getAll('photo')
	const defects = form.getAll('defect')
	const uploads: PhotoUpload[] = []
	for (const [i, file] of files.entries()) {
		if (!(file instanceof File) || file.size === 0) continue
		if (uploads.length >= MAX_PHOTOS_PER_TRIP + 1) break
		const defect = defects[i]
		uploads.push({
			bytes: new Uint8Array(await file.arrayBuffer()),
			defect: typeof defect === 'string' ? defect.slice(0, 60) : null,
		})
	}
	return uploads
}
