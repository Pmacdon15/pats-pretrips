'use server'

import { getDriver } from '@/lib/auth'
import { revalidateDriverTrips } from '@/lib/cache/revalidate'
import { getRepairTripIdDb, type Repair } from '@/lib/db/repairs'
import { errorForLog } from '@/lib/log'
import { rateLimit, rateLimitMessage } from '@/lib/rate-limit'
import { REPAIR_UPLOADS } from '@/lib/rate-limit/limits'
import { fromBase64 } from '@/lib/repairs/compress'
import { recordRepair, undoRepair } from '@/lib/repairs/repairs'
import { getTripInActiveSpace } from '@/lib/trip-space'

/*
 * Marking defects repaired from the web app. The form posts FormData: the
 * details, the drawn signature as a PNG data URL and, optionally, the invoice
 * file (photos are already shrunk in the browser; the server compresses
 * everything again before saving).
 */

const field = (form: FormData, name: string) => {
	const value = form.get(name)
	return typeof value === 'string' ? value : undefined
}

export async function markDefectRepaired(
	form: FormData,
): Promise<{ value: Repair } | { errorMessage: string }> {
	const driver = await getDriver()
	if (!driver) return { errorMessage: 'Must be logged in' }
	const { email } = driver
	const limited = await rateLimit(REPAIR_UPLOADS, email)
	if (!limited.ok) {
		return { errorMessage: rateLimitMessage(limited.retryAfter) }
	}

	const signature = field(form, 'signature')
	if (!signature?.startsWith('data:image/')) {
		return { errorMessage: 'Sign in the box to confirm the repair.' }
	}
	const file = form.get('invoice')
	const invoice =
		file instanceof File && file.size > 0
			? {
					bytes: new Uint8Array(await file.arrayBuffer()),
					name: file.name,
				}
			: null

	const tripId = Number(field(form, 'tripId'))
	try {
		// Only on a trip started in the active space (#137).
		if (!(await getTripInActiveSpace(tripId, email))) {
			return { errorMessage: `Trip ${tripId} wasn't found.` }
		}
		const result = await recordRepair(
			email,
			{
				tripId,
				defect: field(form, 'defect') ?? '',
				repairedOn: field(form, 'repairedOn') || undefined,
				mechanicName: field(form, 'mechanicName'),
				shopName: field(form, 'shopName'),
				invoiceNumber: field(form, 'invoiceNumber'),
				notes: field(form, 'notes'),
			},
			{ invoice, signature: fromBase64(signature) },
			'web',
			driver.userId,
		)
		if (!result.ok) return { errorMessage: result.message }
		revalidateDriverTrips(email)
		return { value: result.repair }
	} catch (error) {
		console.error('Error saving repair:', errorForLog(error))
		return { errorMessage: 'Could not save the repair. Please try again.' }
	}
}

export async function undoDefectRepair(
	repairId: number,
): Promise<{ value: { id: number } } | { errorMessage: string }> {
	const driver = await getDriver()
	if (!driver) return { errorMessage: 'Must be logged in' }
	const { email } = driver
	try {
		// Only on a trip started in the active space (#137).
		const tripId = Number.isInteger(repairId)
			? await getRepairTripIdDb(repairId, email)
			: undefined
		if (
			tripId === undefined ||
			!(await getTripInActiveSpace(tripId, email))
		) {
			return { errorMessage: 'That repair was not found.' }
		}
		const removed = await undoRepair(email, repairId, 'web', driver.userId)
		if (!removed) return { errorMessage: 'That repair was not found.' }
		revalidateDriverTrips(email)
		return { value: { id: removed.id } }
	} catch (error) {
		console.error('Error undoing repair:', errorForLog(error))
		return { errorMessage: 'Could not undo the repair. Please try again.' }
	}
}
