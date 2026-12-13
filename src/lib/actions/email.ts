'use server'

import type { PhotoPlace } from '@/lib/photos/places'
import { emailTripDAL, saveEmailSettingsDAL } from '../DAL/email'

export async function emailTrip(data: {
	tripId: number
	recipients: string
	copyToMe?: boolean
	timeZone?: string
	defectPhotos?: PhotoPlace
}) {
	const result = await emailTripDAL(data)
	return result.match(
		(value) => ({ value }),
		(err) => ({ errorMessage: err.reason }),
	)
}

export async function saveEmailSettings(data: {
	recipients: string
	autoSend: boolean
	timeZone?: string
	defectPhotos?: PhotoPlace
}) {
	const result = await saveEmailSettingsDAL(data)
	return result.match(
		(value) => ({ value }),
		(err) => ({ errorMessage: err.reason }),
	)
}
