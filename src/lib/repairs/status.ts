import type { DefectTrip, Repair, RepairWithTrip } from '@/lib/db/repairs'
import { parseDefects } from '@/lib/utils-defects'

/*
 * Which defects are open and which are repaired. No database or server code
 * here, so the web app's client components can use it too.
 */

export type DefectStatus = { defect: string; repair: Repair | null }

/** Each of a trip's defects, with its repair when it has one. */
export function defectStatuses(
	defects: string | null | undefined,
	repairs: Repair[],
): DefectStatus[] {
	return parseDefects(defects).map((defect) => ({
		defect,
		repair:
			repairs.find(
				(r) => r.defect.toLowerCase() === defect.toLowerCase(),
			) ?? null,
	}))
}

export type OpenDefect = {
	trip_id: number
	trip_date: string
	truck_plate: string | null
	make: string
	model: string
	defect: string
	/** The trip's remarks: the driver's notes on what they found. */
	remarks: string | null
}

export type DefectRecord = {
	open: OpenDefect[]
	repaired: RepairWithTrip[]
}

/** Every defect the driver reported: still open, or repaired. */
export function buildDefectRecord(
	trips: DefectTrip[],
	repairs: RepairWithTrip[],
): DefectRecord {
	const fixed = new Set(
		repairs.map((r) => `${r.trip_id}:${r.defect.toLowerCase()}`),
	)
	const open: OpenDefect[] = []
	for (const trip of trips) {
		for (const defect of parseDefects(trip.defects)) {
			if (fixed.has(`${trip.tripid}:${defect.toLowerCase()}`)) continue
			open.push({
				trip_id: trip.tripid,
				trip_date: trip.date,
				truck_plate: trip.truckplate,
				make: trip.make,
				model: trip.model,
				defect,
				remarks: trip.remarks ?? null,
			})
		}
	}
	return { open, repaired: repairs }
}

/** One thing the driver wrote, and how many trips said much the same. */
export type DefectNote = { text: string; count: number }

/** One open defect on a truck, across every trip that reported it. */
export type TruckDefect = {
	defect: string
	/** The trips that reported it, newest first. */
	trips: OpenDefect[]
	/** The driver's notes on those trips, similar ones merged, most said first. */
	notes: DefectNote[]
}

/** A truck's open defects. */
export type TruckDefects = {
	key: string
	make: string
	model: string
	truck_plate: string | null
	/** Newest first. */
	trips: { trip_id: number; trip_date: string; defects: string[] }[]
	defects: TruckDefect[]
}

/** Words that say nothing about the defect itself. */
const FILLER = new Set([
	'a',
	'an',
	'and',
	'are',
	'at',
	'came',
	'comes',
	'found',
	'has',
	'have',
	'in',
	'is',
	'it',
	'its',
	'my',
	'of',
	'on',
	'still',
	'the',
	'there',
	'to',
	'was',
	'were',
	'with',
])

/** Remarks that only say nothing was wrong. */
const NOTHING = /^(no|zero|nil)( defects?)?( found| noted| to report)?$/

function words(text: string) {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9\s]/g, ' ')
		.split(/\s+/)
		.filter((w) => w !== '' && !FILLER.has(w))
}

/**
 * Whether two notes say much the same thing: one's words are all in the
 * other ("engine light" and "check engine light on"), or most are shared.
 */
export function similarNotes(a: string, b: string) {
	const wa = new Set(words(a))
	const wb = new Set(words(b))
	if (wa.size === 0 || wb.size === 0) return false
	const shared = [...wa].filter((w) => wb.has(w)).length
	if (shared === Math.min(wa.size, wb.size)) return true
	return shared / new Set([...wa, ...wb]).size >= 0.6
}

/** A trip's remarks as separate notes: one per line or sentence. */
export function splitRemarks(remarks: string | null | undefined): string[] {
	if (!remarks) return []
	return remarks
		.split(/[\n;]+|\.(?:\s+|$)/)
		.map((n) => n.trim().replace(/\s+/g, ' '))
		.filter((n) => n !== '' && !NOTHING.test(words(n).join(' ')))
}

/** Notes merged when they say much the same, keeping the fuller wording. */
export function mergeNotes(texts: string[]): DefectNote[] {
	const merged: DefectNote[] = []
	for (const text of texts) {
		const same = merged.find((n) => similarNotes(n.text, text))
		if (!same) {
			merged.push({ text, count: 1 })
			continue
		}
		same.count++
		if (text.length > same.text.length) same.text = text
	}
	return merged.sort((a, b) => b.count - a.count)
}

const truckKey = (d: OpenDefect) =>
	d.truck_plate
		? `plate:${d.truck_plate.toUpperCase().replace(/\s+/g, '')}`
		: `name:${d.make} ${d.model}`.toLowerCase()

/**
 * Open defects grouped by truck, the truck with the newest defect first. A
 * defect each truck has is listed once, with every trip that reported it and
 * the driver's notes on them, similar notes merged.
 */
export function groupOpenDefects(open: OpenDefect[]): TruckDefects[] {
	const sorted = [...open].sort((a, b) =>
		b.trip_date.localeCompare(a.trip_date),
	)
	const trucks = new Map<string, TruckDefects>()
	const notes = new Map<TruckDefect, string[]>()
	for (const d of sorted) {
		const key = truckKey(d)
		let truck = trucks.get(key)
		if (!truck) {
			truck = {
				key,
				make: d.make,
				model: d.model,
				truck_plate: d.truck_plate,
				trips: [],
				defects: [],
			}
			trucks.set(key, truck)
		}
		let trip = truck.trips.find((t) => t.trip_id === d.trip_id)
		if (!trip) {
			trip = { trip_id: d.trip_id, trip_date: d.trip_date, defects: [] }
			truck.trips.push(trip)
		}
		trip.defects.push(d.defect)
		let defect = truck.defects.find(
			(x) => x.defect.toLowerCase() === d.defect.toLowerCase(),
		)
		if (!defect) {
			defect = { defect: d.defect, trips: [], notes: [] }
			truck.defects.push(defect)
			notes.set(defect, [])
		}
		defect.trips.push(d)
		notes.get(defect)?.push(...splitRemarks(d.remarks))
	}
	for (const [defect, texts] of notes) defect.notes = mergeNotes(texts)
	for (const truck of trucks.values())
		truck.defects.sort((a, b) => b.trips.length - a.trips.length)
	return [...trucks.values()]
}

/** Who repaired it: the mechanic, the shop, or both. */
export function repairedBy(repair: {
	mechanic_name: string | null
	shop_name: string | null
}) {
	return (
		[repair.mechanic_name, repair.shop_name].filter(Boolean).join(', ') ||
		'Unknown'
	)
}

/** YYYY-MM-DD as "Jan 5, 2026", without shifting it to another day. */
export function formatRepairDate(value: string) {
	return new Date(`${value}T12:00:00Z`).toLocaleDateString('en-CA', {
		dateStyle: 'medium',
		timeZone: 'UTC',
	})
}

/** One line on a repair for emails and PDFs: when, who and the invoice. */
export function repairLine(repair: Repair) {
	const invoice = repair.invoice_number
		? `, invoice ${repair.invoice_number}`
		: ''
	return `Repaired ${formatRepairDate(repair.repaired_on)} by ${repairedBy(repair)}${invoice}`
}
