import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	email: vi.fn(),
	listTripPhotosDb: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ getDriverEmail: mocks.email }))
vi.mock('@/lib/db/photos', () => ({
	listTripPhotosDb: mocks.listTripPhotosDb,
}))

import { fetchTripPhotos } from '@/lib/DAL/photos'

beforeEach(() => {
	mocks.email.mockResolvedValue('pat@x.com')
	mocks.listTripPhotosDb.mockResolvedValue([{ id: 3 }])
})

describe('fetchTripPhotos', () => {
	it("reads the signed-in driver's photos on a trip", async () => {
		await expect(fetchTripPhotos(1)).resolves.toEqual([{ id: 3 }])
		expect(mocks.listTripPhotosDb).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it('has none signed out, for a bad id, or when they cannot be read', async () => {
		await expect(fetchTripPhotos(Number.NaN)).resolves.toEqual([])
		mocks.email.mockResolvedValue(null)
		await expect(fetchTripPhotos(1)).resolves.toEqual([])
		mocks.email.mockResolvedValue('pat@x.com')
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.listTripPhotosDb.mockRejectedValue(new Error('no table'))
		await expect(fetchTripPhotos(1)).resolves.toEqual([])
		expect(log).toHaveBeenCalled()
		log.mockRestore()
		expect(mocks.listTripPhotosDb).toHaveBeenCalledTimes(1)
	})
})
