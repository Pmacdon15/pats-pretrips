import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	listTripsDb: vi.fn(),
	getTripDb: vi.fn(),
	getUser: vi.fn(),
	getSpace: vi.fn(),
}))

vi.mock('@/lib/db/trips', () => ({
	listTripsDb: mocks.listTripsDb,
	getTripDb: mocks.getTripDb,
}))
// Stands in for Clerk's current user: `getUser` gives the user or null.
vi.mock('@/lib/auth', () => ({
	getDriverEmail: async () =>
		((await mocks.getUser()) as { email?: string } | null)?.email ?? null,
	getSpace: mocks.getSpace,
}))

import { fetchCurrentTrips, fetchPastTrips, fetchTrip } from '@/lib/DAL/trips'

beforeEach(() => {
	mocks.getUser.mockResolvedValue({ email: 'pat@x.com' })
	mocks.getSpace.mockResolvedValue({ kind: 'personal', isAdmin: true })
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'log').mockImplementation(() => {})
})

const trip = { tripid: 1, carrier: 'Acme' }
const page = { trips: [trip], hasMore: true }

describe.each([
	['fetchCurrentTrips', fetchCurrentTrips, 'current'],
	['fetchPastTrips', fetchPastTrips, 'past'],
] as const)('%s', (_name, fetch, when) => {
	it("reads a page of the signed-in driver's trips", async () => {
		mocks.listTripsDb.mockResolvedValue(page)
		await expect(fetch(2, 5)).resolves.toBe(page)
		expect(mocks.listTripsDb).toHaveBeenCalledWith(
			'pat@x.com',
			when,
			2,
			5,
			null,
		)
	})

	it("lists only the active organization's trips (issue #89)", async () => {
		mocks.getSpace.mockResolvedValue({
			kind: 'org',
			orgId: 'org_1',
			isAdmin: false,
		})
		mocks.listTripsDb.mockResolvedValue(page)
		await fetch()
		expect(mocks.listTripsDb).toHaveBeenCalledWith(
			'pat@x.com',
			when,
			1,
			7,
			'org_1',
		)
	})

	it('defaults to the first page of seven', async () => {
		mocks.listTripsDb.mockResolvedValue(page)
		await fetch()
		expect(mocks.listTripsDb).toHaveBeenCalledWith(
			'pat@x.com',
			when,
			1,
			7,
			null,
		)
	})

	it('requires a signed-in driver', async () => {
		mocks.getUser.mockResolvedValue(null)
		await expect(fetch()).rejects.toThrow('Email is required')
		expect(mocks.listTripsDb).not.toHaveBeenCalled()
	})
})

describe('database errors', () => {
	it('fetchCurrentTrips rethrows', async () => {
		const error = new Error('down')
		mocks.listTripsDb.mockRejectedValue(error)
		await expect(fetchCurrentTrips()).rejects.toBe(error)
	})

	it('fetchPastTrips returns an empty page', async () => {
		mocks.listTripsDb.mockRejectedValue(new Error('down'))
		await expect(fetchPastTrips()).resolves.toEqual({
			trips: [],
			hasMore: false,
		})
	})
})

describe('fetchTrip', () => {
	it("returns the signed-in driver's trip", async () => {
		mocks.getTripDb.mockResolvedValue(trip)
		await expect(fetchTrip(1)).resolves.toBe(trip)
		expect(mocks.getTripDb).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it("doesn't open another organization's trip after switching (#137)", async () => {
		mocks.getTripDb.mockResolvedValue({ ...trip, clerk_org_id: 'org_1' })
		mocks.getSpace.mockResolvedValue({
			kind: 'org',
			orgId: 'org_2',
			isAdmin: false,
		})
		await expect(fetchTrip(1)).resolves.toBeUndefined()
		mocks.getSpace.mockResolvedValue({ kind: 'personal', isAdmin: true })
		await expect(fetchTrip(1)).resolves.toBeUndefined()
		mocks.getSpace.mockResolvedValue({
			kind: 'org',
			orgId: 'org_1',
			isAdmin: false,
		})
		await expect(fetchTrip(1)).resolves.toEqual({
			...trip,
			clerk_org_id: 'org_1',
		})
	})

	it('requires a signed-in driver', async () => {
		mocks.getUser.mockResolvedValue({})
		await expect(fetchTrip(1)).rejects.toThrow('Email is required')
	})

	it('returns undefined when the query fails', async () => {
		mocks.getTripDb.mockRejectedValue(new Error('down'))
		await expect(fetchTrip(1)).resolves.toBeUndefined()
	})
})
