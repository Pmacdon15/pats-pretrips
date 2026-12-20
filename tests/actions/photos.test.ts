import { beforeEach, describe, expect, it, vi } from 'vitest'

// The trip's space check (src/lib/trip-space.ts): the trip is in the active
// space unless a test says otherwise (#137).
const space = vi.hoisted(() => ({ getTripInActiveSpace: vi.fn() }))
vi.mock('@/lib/trip-space', () => space)
beforeEach(() => {
	space.getTripInActiveSpace.mockResolvedValue({ tripid: 1 })
})

const mocks = vi.hoisted(() => ({
	email: vi.fn(),
	updateTag: vi.fn(),
	addTripPhotos: vi.fn(),
	removeTripPhoto: vi.fn(),
	getPhotoDb: vi.fn(),
	rateLimit: vi.fn(),
}))
vi.mock('@/lib/db/photos', () => ({ getPhotoDb: mocks.getPhotoDb }))
vi.mock('@/lib/rate-limit', async (original) => ({
	...(await original<typeof import('@/lib/rate-limit')>()),
	rateLimit: mocks.rateLimit,
}))
vi.mock('@/lib/auth', () => ({
	getDriver: async () => {
		const email = await mocks.email()
		return email
			? { userId: 'user_1', email, givenName: null, familyName: null }
			: null
	},
}))
vi.mock('next/cache', () => ({ updateTag: mocks.updateTag }))
vi.mock('@/lib/photos/photos', () => ({
	addTripPhotos: mocks.addTripPhotos,
	removeTripPhoto: mocks.removeTripPhoto,
}))

import { addDefectPhotos, deleteDefectPhoto } from '@/lib/actions/photos'

const form = (photos = 1) => {
	const f = new FormData()
	f.set('tripId', '1')
	for (let i = 0; i < photos; i++) {
		f.append(
			'photo',
			new File(['jpg'], `p${i}.jpg`, { type: 'image/jpeg' }),
		)
		f.append('defect', i === 0 ? 'Tires' : '')
	}
	return f
}

beforeEach(() => {
	mocks.email.mockResolvedValue('pat@x.com')
	mocks.rateLimit.mockResolvedValue({ ok: true })
	mocks.addTripPhotos.mockResolvedValue({ ok: true, photos: [{ id: 3 }] })
	mocks.removeTripPhoto.mockResolvedValue({ ok: true, photo: { id: 3 } })
	mocks.getPhotoDb.mockResolvedValue({ id: 3, trip_id: 1 })
})

describe('addDefectPhotos', () => {
	it('saves the photos for the signed-in driver and refreshes their trips', async () => {
		await expect(addDefectPhotos(form(2))).resolves.toEqual({
			value: [{ id: 3 }],
		})
		const [email, tripId, uploads, source, userId] =
			mocks.addTripPhotos.mock.calls[0]
		expect([email, tripId, source, userId]).toEqual([
			'pat@x.com',
			1,
			'web',
			'user_1',
		])
		expect(uploads.map((u: { defect: string }) => u.defect)).toEqual([
			'Tires',
			'',
		])
		expect(mocks.updateTag).toHaveBeenCalled()
	})

	it('refuses signed-out drivers, bad trips, empty forms and limits', async () => {
		mocks.email.mockResolvedValue(null)
		expect(await addDefectPhotos(form())).toEqual({
			errorMessage: 'Must be logged in',
		})
		mocks.email.mockResolvedValue('pat@x.com')
		const bad = form()
		bad.set('tripId', 'x')
		expect(await addDefectPhotos(bad)).toEqual({
			errorMessage: 'Trip not found',
		})
		expect(await addDefectPhotos(form(0))).toEqual({
			errorMessage: 'Add a photo first.',
		})
		mocks.rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 })
		expect(await addDefectPhotos(form())).toHaveProperty('errorMessage')
		expect(mocks.addTripPhotos).not.toHaveBeenCalled()
	})

	it('refuses a trip from another space (#137)', async () => {
		space.getTripInActiveSpace.mockResolvedValue(undefined)
		expect(await addDefectPhotos(form())).toEqual({
			errorMessage: 'Trip not found',
		})
		expect(space.getTripInActiveSpace).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.addTripPhotos).not.toHaveBeenCalled()
	})

	it('passes on why photos were refused, and hides other errors', async () => {
		mocks.addTripPhotos.mockResolvedValue({
			ok: false,
			status: 'locked',
			message: 'Too late',
		})
		expect(await addDefectPhotos(form())).toEqual({
			errorMessage: 'Too late',
		})
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.addTripPhotos.mockRejectedValue(new Error('secret'))
		expect(await addDefectPhotos(form())).toEqual({
			errorMessage: 'Could not save the photos. Please try again.',
		})
		log.mockRestore()
	})
})

describe('deleteDefectPhoto', () => {
	it('refuses a photo on a trip from another space, or not found (#137)', async () => {
		space.getTripInActiveSpace.mockResolvedValue(undefined)
		expect(await deleteDefectPhoto(3)).toEqual({
			errorMessage: 'That photo was not found.',
		})
		expect(space.getTripInActiveSpace).toHaveBeenCalledWith(1, 'pat@x.com')
		mocks.getPhotoDb.mockResolvedValue(undefined)
		expect(await deleteDefectPhoto(3)).toEqual({
			errorMessage: 'That photo was not found.',
		})
		expect(mocks.removeTripPhoto).not.toHaveBeenCalled()
	})

	it('refuses an id that is not a whole positive number, before the database', async () => {
		for (const id of [0, -1, 1.5, Number.NaN, '3' as unknown as number]) {
			expect(await deleteDefectPhoto(id)).toEqual({
				errorMessage: 'That photo was not found.',
			})
		}
		expect(mocks.getPhotoDb).not.toHaveBeenCalled()
		expect(mocks.removeTripPhoto).not.toHaveBeenCalled()
	})

	it('deletes the driver’s photo', async () => {
		await expect(deleteDefectPhoto(3)).resolves.toEqual({
			value: { id: 3 },
		})
		expect(mocks.removeTripPhoto).toHaveBeenCalledWith(
			'pat@x.com',
			3,
			'web',
			'user_1',
		)
		expect(mocks.updateTag).toHaveBeenCalled()
	})

	it('says why it could not', async () => {
		mocks.removeTripPhoto.mockResolvedValue({
			ok: false,
			status: 'not_found',
			message: 'That photo was not found.',
		})
		expect(await deleteDefectPhoto(3)).toEqual({
			errorMessage: 'That photo was not found.',
		})
		mocks.rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 })
		expect(await deleteDefectPhoto(3)).toHaveProperty('errorMessage')
		mocks.rateLimit.mockResolvedValue({ ok: true })
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.removeTripPhoto.mockRejectedValue(new Error('secret'))
		expect(await deleteDefectPhoto(3)).toEqual({
			errorMessage: 'Could not delete the photo. Please try again.',
		})
		log.mockRestore()
		mocks.email.mockResolvedValue(null)
		expect(await deleteDefectPhoto(3)).toEqual({
			errorMessage: 'Must be logged in',
		})
	})
})
