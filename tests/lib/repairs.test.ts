import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repair, trip } from '../helpers/fixtures'

const mocks = vi.hoisted(() => ({
	getTripDb: vi.fn(),
	listTripRepairsDb: vi.fn(),
	createRepairDb: vi.fn(),
	deleteRepairDb: vi.fn(),
	compressInvoice: vi.fn(),
	compressSignature: vi.fn(),
	recordOwner: vi.fn(),
	recordEvents: vi.fn(),
}))
vi.mock('@/lib/db/owner-stamps', () => ({ recordOwner: mocks.recordOwner }))
vi.mock('@/lib/db/audit-events', () => ({ recordEvents: mocks.recordEvents }))
vi.mock('@/lib/db/trips', () => ({ getTripDb: mocks.getTripDb }))
vi.mock('@/lib/db/repairs', () => ({
	listTripRepairsDb: mocks.listTripRepairsDb,
	createRepairDb: mocks.createRepairDb,
	deleteRepairDb: mocks.deleteRepairDb,
}))
vi.mock('@/lib/repairs/compress', async (original) => ({
	...(await original<typeof import('@/lib/repairs/compress')>()),
	compressInvoice: mocks.compressInvoice,
	compressSignature: mocks.compressSignature,
}))

import { FileError } from '@/lib/repairs/compress'
import { recordRepair, today, undoRepair } from '@/lib/repairs/repairs'
import {
	buildDefectRecord,
	defectStatuses,
	groupOpenDefects,
	mergeNotes,
	type OpenDefect,
	repairedBy,
	similarNotes,
	splitRemarks,
} from '@/lib/repairs/status'

const details = {
	tripId: 1,
	defect: 'tires',
	mechanicName: 'Sam Wrench',
	shopName: ' ',
	invoiceNumber: 'INV-1',
	repairedOn: '2026-01-05',
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-01-06T12:00:00Z') })
	mocks.getTripDb.mockResolvedValue(trip({ defects: 'Cab, Tires' }))
	mocks.listTripRepairsDb.mockResolvedValue([])
	mocks.createRepairDb.mockImplementation(async (_e, r) =>
		repair({ defect: r.defect }),
	)
	mocks.compressInvoice.mockResolvedValue({
		bytes: Buffer.from('jpg'),
		type: 'image/jpeg',
		name: 'a.jpg',
		originalSize: 9,
	})
	mocks.compressSignature.mockResolvedValue({
		bytes: Buffer.from('png'),
		type: 'image/png',
	})
})

describe('recordRepair', () => {
	it('saves the repair under the trip’s spelling, with compressed files', async () => {
		const result = await recordRepair(
			'pat@x.com',
			details,
			{
				invoice: { bytes: new Uint8Array([1]), name: 'a.png' },
				signature: new Uint8Array([2]),
			},
			'web',
		)
		expect(result).toMatchObject({ ok: true, repair: { defect: 'Tires' } })
		expect(mocks.getTripDb).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.compressInvoice).toHaveBeenCalledWith(
			new Uint8Array([1]),
			'a.png',
		)
		expect(mocks.createRepairDb).toHaveBeenCalledWith('pat@x.com', {
			tripId: 1,
			defect: 'Tires',
			repairedOn: '2026-01-05',
			mechanicName: 'Sam Wrench',
			shopName: undefined,
			invoiceNumber: 'INV-1',
			notes: undefined,
			signature: { bytes: Buffer.from('png'), type: 'image/png' },
			invoice: expect.objectContaining({ name: 'a.jpg' }),
			source: 'web',
		})
		// No user ID given: recordOwner skips the stamp.
		expect(mocks.recordOwner).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: undefined },
			{ table: 'repair', repairId: repair().id },
		)
		// The audit trail: what was recorded, never the files.
		expect(mocks.recordEvents).toHaveBeenCalledTimes(1)
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: undefined },
			{
				action: 'repair.recorded',
				source: 'web',
				tripId: 1,
				repairId: 7,
				details: {
					defect: 'Tires',
					repaired_on: '2026-01-05',
					invoice_number: 'INV-1',
					invoice_attached: true,
					signature_attached: true,
				},
			},
		)
	})

	it('records an AI app’s repair under the source it was saved with', async () => {
		mocks.createRepairDb.mockResolvedValueOnce(
			repair({
				defect: 'Tires',
				has_invoice: false,
				has_signature: false,
				invoice_number: null,
				source: 'AI: Claude',
			}),
		)
		await recordRepair('pat@x.com', details, {}, 'AI: Claude', 'user_1')
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: 'user_1' },
			expect.objectContaining({
				action: 'repair.recorded',
				source: 'AI: Claude',
				details: expect.objectContaining({
					invoice_number: null,
					invoice_attached: false,
					signature_attached: false,
				}),
			}),
		)
	})

	it("stamps the new repair with the driver's Clerk user", async () => {
		await recordRepair('pat@x.com', details, {}, 'web', 'user_1')
		expect(mocks.recordOwner).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: 'user_1' },
			{ table: 'repair', repairId: repair().id },
		)
	})

	it('needs only the mechanic or the shop', async () => {
		await recordRepair(
			'pat@x.com',
			{ ...details, mechanicName: undefined, shopName: 'Highway Truck' },
			{},
			'web',
		)
		expect(mocks.createRepairDb).toHaveBeenLastCalledWith(
			'pat@x.com',
			expect.objectContaining({
				mechanicName: undefined,
				shopName: 'Highway Truck',
			}),
		)
		await recordRepair('pat@x.com', details, {}, 'web')
		expect(mocks.createRepairDb).toHaveBeenLastCalledWith(
			'pat@x.com',
			expect.objectContaining({
				mechanicName: 'Sam Wrench',
				shopName: undefined,
			}),
		)
	})

	it('defaults the date to today and saves without files', async () => {
		await recordRepair(
			'pat@x.com',
			{ ...details, repairedOn: undefined },
			{},
			'AI',
		)
		expect(mocks.createRepairDb).toHaveBeenCalledWith(
			'pat@x.com',
			expect.objectContaining({
				repairedOn: '2026-01-06',
				invoice: null,
				signature: null,
			}),
		)
		expect(today()).toBe('2026-01-06')
	})

	it('checks the details', async () => {
		const bad = await recordRepair(
			'pat@x.com',
			{
				...details,
				mechanicName: ' ',
				shopName: undefined,
				repairedOn: '2027-01-01',
			},
			{},
			'web',
		)
		expect(bad).toMatchObject({ ok: false, status: 'invalid' })
		expect(bad.ok || bad.message).toMatch('Add the mechanic or the shop')
		expect(bad.ok || bad.message).toMatch(/future/)
		const notDate = await recordRepair(
			'pat@x.com',
			{ ...details, repairedOn: '2026-02-31x' },
			{},
			'web',
		)
		expect(notDate).toMatchObject({ status: 'invalid' })
		const notReal = await recordRepair(
			'pat@x.com',
			{ ...details, repairedOn: '2026-13-45' },
			{},
			'web',
		)
		expect(notReal.ok || notReal.message).toMatch('Not a real date')
		expect(mocks.getTripDb).not.toHaveBeenCalled()
	})

	it('needs the driver’s trip and one of its defects', async () => {
		mocks.getTripDb.mockResolvedValueOnce(undefined)
		expect(await recordRepair('pat@x.com', details, {}, 'web')).toEqual({
			ok: false,
			status: 'not_found',
			message: "Trip 1 wasn't found.",
		})

		expect(
			await recordRepair(
				'pat@x.com',
				{ ...details, defect: 'Horn' },
				{},
				'web',
			),
		).toEqual({
			ok: false,
			status: 'not_a_defect',
			message:
				'"Horn" isn\'t a defect on trip 1. Its defects are: Cab, Tires.',
			defects: ['Cab', 'Tires'],
		})

		mocks.getTripDb.mockResolvedValueOnce(trip({ defects: '' }))
		expect(
			await recordRepair('pat@x.com', details, {}, 'web'),
		).toMatchObject({
			status: 'not_a_defect',
			message: 'Trip 1 has no defects to repair.',
		})
	})

	it('repairs a defect once', async () => {
		mocks.listTripRepairsDb.mockResolvedValueOnce([
			repair({ defect: 'Tires' }),
		])
		expect(
			await recordRepair('pat@x.com', details, {}, 'web'),
		).toMatchObject({ ok: false, status: 'already_repaired' })

		// Another request got there between the check and the insert.
		mocks.createRepairDb.mockResolvedValueOnce(undefined)
		expect(
			await recordRepair('pat@x.com', details, {}, 'web', 'user_1'),
		).toMatchObject({ ok: false, status: 'already_repaired' })
		// Nothing saved, nothing stamped or recorded.
		expect(mocks.recordOwner).not.toHaveBeenCalled()
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})

	it('says what is wrong with a file, and rethrows anything else', async () => {
		mocks.compressSignature.mockRejectedValueOnce(
			new FileError('The signature is empty.'),
		)
		expect(
			await recordRepair(
				'pat@x.com',
				details,
				{ signature: new Uint8Array() },
				'web',
			),
		).toEqual({
			ok: false,
			status: 'invalid_file',
			message: 'The signature is empty.',
		})
		mocks.compressInvoice.mockRejectedValueOnce(new Error('boom'))
		await expect(
			recordRepair(
				'pat@x.com',
				details,
				{ invoice: { bytes: new Uint8Array([1]) } },
				'web',
			),
		).rejects.toThrow('boom')
	})
})

describe('undoRepair', () => {
	const removed = {
		id: 7,
		trip_id: 1,
		defect: 'Tires',
		repaired_on: '2026-01-05',
		invoice_number: 'INV-1',
		has_signature: true,
		has_invoice: true,
		source: 'AI: Claude',
	}

	it('deletes the driver’s repair, and records what was removed', async () => {
		mocks.deleteRepairDb.mockResolvedValue(removed)
		// Callers get what they always did; the rest is for the audit trail.
		expect(await undoRepair('pat@x.com', 7, 'web', 'user_1')).toEqual({
			id: 7,
			trip_id: 1,
			defect: 'Tires',
		})
		expect(mocks.deleteRepairDb).toHaveBeenCalledWith(7, 'pat@x.com')
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: 'user_1' },
			{
				action: 'repair.deleted',
				source: 'web',
				tripId: 1,
				repairId: 7,
				details: {
					defect: 'Tires',
					repaired_on: '2026-01-05',
					invoice_number: 'INV-1',
					invoice_attached: true,
					signature_attached: true,
					recorded_by: 'AI: Claude',
				},
			},
		)
	})

	it('records nothing when there was nothing to delete', async () => {
		mocks.deleteRepairDb.mockResolvedValue(undefined)
		expect(await undoRepair('pat@x.com', 7, 'web')).toBeUndefined()
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})

	it('ignores ids that cannot exist', async () => {
		expect(await undoRepair('pat@x.com', 0, 'web')).toBeUndefined()
		expect(await undoRepair('pat@x.com', 1.5, 'web')).toBeUndefined()
		expect(mocks.deleteRepairDb).not.toHaveBeenCalled()
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})
})

describe('defectStatuses', () => {
	it('pairs each defect with its repair', () => {
		const fixed = repair({ defect: 'tires' })
		expect(defectStatuses('Cab, Tires, None', [fixed])).toEqual([
			{ defect: 'Cab', repair: null },
			{ defect: 'Tires', repair: fixed },
		])
		expect(defectStatuses(null, [])).toEqual([])
	})
})

describe('buildDefectRecord', () => {
	it('lists open defects across trips and the repaired ones', () => {
		const trips = [
			{
				tripid: 2,
				date: '2026-01-03T00:00:00.000Z',
				truckplate: 'TRK1',
				make: 'Volvo',
				model: 'VNL',
				defects: 'Horn, Tires',
				remarks: 'Horn is quiet',
			},
			{
				tripid: 1,
				date: '2026-01-02T00:00:00.000Z',
				truckplate: null,
				make: 'Volvo',
				model: 'VNL',
				defects: 'Cab',
				remarks: null,
			},
		]
		const repaired = [
			{
				...repair({ trip_id: 2, defect: 'TIRES' }),
				trip_date: '2026-01-03T00:00:00.000Z',
				truck_plate: 'TRK1',
				make: 'Volvo',
				model: 'VNL',
			},
		]
		const record = buildDefectRecord(trips, repaired)
		expect(record.repaired).toBe(repaired)
		expect(record.open.map((d) => [d.trip_id, d.defect])).toEqual([
			[2, 'Horn'],
			[1, 'Cab'],
		])
		expect(record.open[1]).toEqual({
			trip_id: 1,
			trip_date: '2026-01-02T00:00:00.000Z',
			truck_plate: null,
			make: 'Volvo',
			model: 'VNL',
			defect: 'Cab',
			remarks: null,
		})
	})
})

const open = (over: Partial<OpenDefect>): OpenDefect => ({
	trip_id: 1,
	trip_date: '2026-01-01T00:00:00.000Z',
	truck_plate: 'CLC-2872',
	make: 'Ford',
	model: 'F-150',
	defect: 'General',
	remarks: null,
	...over,
})

describe('similarNotes', () => {
	it('matches notes that say much the same thing', () => {
		expect(similarNotes('Check engine light', 'engine light on')).toBe(true)
		expect(
			similarNotes('Check engine light is on', 'Check engine light'),
		).toBe(true)
		expect(similarNotes('Engine light', 'Low tire pressure')).toBe(false)
		expect(similarNotes('', 'Engine light')).toBe(false)
	})
})

describe('splitRemarks', () => {
	it('splits remarks into notes and drops "no defects"', () => {
		expect(
			splitRemarks('Engine light on. Wiper torn\nNo defects found'),
		).toEqual(['Engine light on', 'Wiper torn'])
		expect(splitRemarks(null)).toEqual([])
		expect(splitRemarks('No defects found.')).toEqual([])
	})
})

describe('mergeNotes', () => {
	it('merges similar notes, keeps the fuller wording and counts them', () => {
		expect(
			mergeNotes([
				'engine light',
				'Check engine light on',
				'Wiper torn',
				'Engine light',
			]),
		).toEqual([
			{ text: 'Check engine light on', count: 3 },
			{ text: 'Wiper torn', count: 1 },
		])
	})
})

describe('groupOpenDefects', () => {
	it('groups defects by truck and merges each defect across trips', () => {
		const groups = groupOpenDefects([
			open({ trip_id: 1, remarks: 'Engine light' }),
			open({
				trip_id: 3,
				trip_date: '2026-01-03T00:00:00.000Z',
				remarks: 'Check engine light on',
			}),
			open({
				trip_id: 3,
				trip_date: '2026-01-03T00:00:00.000Z',
				defect: 'Tires',
				remarks: 'Check engine light on',
			}),
			open({
				trip_id: 2,
				trip_date: '2026-01-02T00:00:00.000Z',
				truck_plate: 'BVD 14',
				make: 'Dodge',
				model: 'Ram 5500',
			}),
			open({ trip_id: 4, truck_plate: 'clc-2872', defect: 'general' }),
		])
		expect(groups.map((g) => g.truck_plate)).toEqual(['CLC-2872', 'BVD 14'])
		const [ford] = groups
		expect(ford.trips.map((t) => [t.trip_id, t.defects])).toEqual([
			[3, ['General', 'Tires']],
			[1, ['General']],
			[4, ['general']],
		])
		expect(ford.defects.map((d) => [d.defect, d.trips.length])).toEqual([
			['General', 3],
			['Tires', 1],
		])
		expect(ford.defects[0].notes).toEqual([
			{ text: 'Check engine light on', count: 2 },
		])
	})

	it('groups trucks with no plate by make and model', () => {
		const groups = groupOpenDefects([
			open({ trip_id: 1, truck_plate: null }),
			open({ trip_id: 2, truck_plate: null }),
		])
		expect(groups).toHaveLength(1)
		expect(groups[0].trips).toHaveLength(2)
	})
})

describe('repairedBy', () => {
	it('names the mechanic, the shop, or both', () => {
		expect(repairedBy({ mechanic_name: 'Sam', shop_name: 'Shop' })).toBe(
			'Sam, Shop',
		)
		expect(repairedBy({ mechanic_name: null, shop_name: 'Shop' })).toBe(
			'Shop',
		)
		expect(repairedBy({ mechanic_name: 'Sam', shop_name: null })).toBe(
			'Sam',
		)
		expect(repairedBy({ mechanic_name: null, shop_name: null })).toBe(
			'Unknown',
		)
	})
})
