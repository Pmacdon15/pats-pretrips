/*
 * Where defect photos go when a pre-trip is emailed. Client-safe: the email
 * settings form and the "Email this pre-trip" form use these too.
 */

export const PHOTO_PLACES = ['both', 'pdf', 'email', 'none'] as const
export type PhotoPlace = (typeof PHOTO_PLACES)[number]

export const DEFAULT_PHOTO_PLACE: PhotoPlace = 'both'

export const PHOTO_PLACE_LABELS: Record<PhotoPlace, string> = {
	both: 'In the PDF and the email',
	pdf: 'In the PDF only',
	email: 'In the email only',
	none: 'Leave them out',
}

export function isPhotoPlace(value: unknown): value is PhotoPlace {
	return (PHOTO_PLACES as readonly unknown[]).includes(value)
}

/** A stored value as a place; anything unknown is the default. */
export function toPhotoPlace(value: unknown): PhotoPlace {
	return isPhotoPlace(value) ? value : DEFAULT_PHOTO_PLACE
}

export const photosInPdf = (place: PhotoPlace) =>
	place === 'both' || place === 'pdf'
export const photosInEmail = (place: PhotoPlace) =>
	place === 'both' || place === 'email'

/** Most photos one trip keeps. */
export const MAX_PHOTOS_PER_TRIP = 8
