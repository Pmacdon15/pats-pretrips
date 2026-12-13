import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repair } from '../helpers/fixtures'

// The trip's space check (src/lib/trip-space.ts): the trip is in the active
// space unless a test says otherwise (#137).
const space = vi.hoisted(() => ({ getTripInActiveSpace: vi.fn() }))
vi.mock('@/lib/trip-space', () => space)
beforeEach(() => {
	space.getTripInActiveSpace.mockResolvedValue({ tripid: 1 })
})

const mocks = vi.hoisted(() => ({
	email: vi.fn(),
	space: vi.fn(),
	listTripRepairsDb: vi.fn(),
	listDriverRepairsDb: vi.fn(),
	listTripsWithDefectsDb: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({
	getDriverEmail: mocks.email,
	getSpace: mocks.space,
}))
vi.mock('@/lib/db/repairs', () => ({
	listTripRepairsDb: mocks.listTripRepairsDb,
	listDriverRepairsDb: mocks.listDriverRepairsDb,
	listTripsWithDefectsDb: mocks.listTripsWithDefectsDb,
}))

import { fetchDefectRecord, fetchTripRepairs } from '@/lib/DAL/repairs'

beforeEach(() => {
	mocks.email.mockResolvedValue('pat@x.com')
	mocks.space.mockResolvedValue({ kind: 'personal', isAdmin: true })
	vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('fetchTripRepairs', () => {
	it('lists the signed-in driver’s repairs on a trip', async () => {
		mocks.listTripRepairsDb.mockResolvedValue([repair()])
		expect(await fetchTripRepairs(1)).toEqual([repair()])
		expect(mocks.listTripRepairsDb).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it('is empty for a trip in another space (#137)', async () => {
		space.getTripInActiveSpace.mockResolvedValue(undefined)
		expect(await fetchTripRepairs(1)).toEqual([])
		expect(space.getTripInActiveSpace).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.listTripRepairsDb).not.toHaveBeenCalled()
	})

	it('is empty when signed out, for a bad id, or when the query fails', async () => {
		expect(await fetchTripRepairs(Number.NaN)).toEqual([])
		mocks.email.mockResolvedValueOnce(null)
		expect(await fetchTripRepairs(1)).toEqual([])
		mocks.listTripRepairsDb.mockRejectedValueOnce(new Error('down'))
		expect(await fetchTripRepairs(1)).toEqual([])
	})
})

describe('fetchDefectRecord', () => {
	it('builds the record from the driver’s trips and repairs', async () => {
		mocks.listTripsWithDefectsDb.mockResolvedValue([
			{
				tripid: 1,
				date: '2026-01-02T00:00:00.000Z',
				truckplate: null,
				make: 'Volvo',
				model: 'VNL',
				defects: 'Cab, Horn',
			},
		])
		mocks.listDriverRepairsDb.mockResolvedValue([
			{
				...repair(),
				trip_date: '2026-01-02T00:00:00.000Z',
				truck_plate: null,
				make: 'Volvo',
				model: 'VNL',
			},
		])
		const record = await fetchDefectRecord()
		expect(record.open.map((d) => d.defect)).toEqual(['Horn'])
		expect(record.repaired).toHaveLength(1)
		// The personal space: trips started with no organization.
		expect(mocks.listTripsWithDefectsDb).toHaveBeenCalledWith(
			'pat@x.com',
			null,
		)
		expect(mocks.listDriverRepairsDb).toHaveBeenCalledWith(
			'pat@x.com',
			null,
		)
	})

	it('reads only the active organization’s trips in its space', async () => {
		mocks.space.mockResolvedValue({
			kind: 'org',
			orgId: 'org_1',
			isAdmin: false,
		})
		mocks.listTripsWithDefectsDb.mockResolvedValue([])
		mocks.listDriverRepairsDb.mockResolvedValue([])
		await fetchDefectRecord()
		expect(mocks.listTripsWithDefectsDb).toHaveBeenCalledWith(
			'pat@x.com',
			'org_1',
		)
		expect(mocks.listDriverRepairsDb).toHaveBeenCalledWith(
			'pat@x.com',
			'org_1',
		)
	})

	it('needs a signed-in driver', async () => {
		mocks.email.mockResolvedValueOnce(null)
		await expect(fetchDefectRecord()).rejects.toThrow('Email is required')
	})
})
