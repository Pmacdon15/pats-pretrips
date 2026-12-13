import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DefectPhoto } from '@/lib/db/photos'
import { trip } from '../helpers/fixtures'

const mocks = vi.hoisted(() => ({
	listTripPhotosDb: vi.fn(),
	getTripDb: vi.fn(),
	blobConfigured: vi.fn(),
	addTripPhotos: vi.fn(),
	loadTripPhotos: vi.fn(),
	removeTripPhoto: vi.fn(),
	getPhotoDb: vi.fn(),
}))
vi.mock('@/lib/db/photos', () => ({
	listTripPhotosDb: mocks.listTripPhotosDb,
	getPhotoDb: mocks.getPhotoDb,
}))
vi.mock('@/lib/db/trips', () => ({ getTripDb: mocks.getTripDb }))
vi.mock('@/lib/photos/blob', () => ({ blobConfigured: mocks.blobConfigured }))
vi.mock('@/lib/photos/photos', async (original) => ({
	...(await original<typeof import('@/lib/photos/photos')>()),
	addTripPhotos: mocks.addTripPhotos,
	loadTripPhotos: mocks.loadTripPhotos,
	removeTripPhoto: mocks.removeTripPhoto,
}))

import {
	addDefectPhotos,
	deleteDefectPhoto,
	getDefectPhotos,
	photoView,
	tripPhotos,
} from '@/mcp/photo-tools'

const caller = { email: 'pat@x.com', client: 'Claude', userId: 'user_1' }

const photo = (over: Partial<DefectPhoto> = {}): DefectPhoto => ({
	id: 4,
	trip_id: 1,
	defect: 'Tires',
	pathname: 'defect-photos/1/photo.jpg',
	content_type: 'image/jpeg',
	size: 1200,
	width: 1600,
	height: 1200,
	source: 'web',
	created_at: '2026-12-13T00:00:00.000Z',
	...over,
})

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')

beforeEach(() => {
	vi.stubEnv('APP_URL', 'https://app.test/')
	mocks.blobConfigured.mockReturnValue(true)
	mocks.getTripDb.mockResolvedValue(trip({ date: new Date() }))
	mocks.getPhotoDb.mockResolvedValue(photo())
	vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('photoView', () => {
	it('links to the photo in the app', () => {
		expect(photoView(photo())).toEqual({
			photo_id: 4,
			trip_id: 1,
			defect: 'Tires',
			url: 'https://app.test/api/photos/4',
			width: 1600,
			height: 1200,
			size_bytes: 1200,
			added_by: 'web',
			added_at: '2026-12-13T00:00:00.000Z',
		})
	})
})

describe('tripPhotos', () => {
	it("lists the trip's photos", async () => {
		mocks.listTripPhotosDb.mockResolvedValue([photo()])
		expect(await tripPhotos(caller, trip())).toEqual([
			expect.objectContaining({ photo_id: 4 }),
		])
		expect(mocks.listTripPhotosDb).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it('lists none without a trip id or when the list fails', async () => {
		expect(await tripPhotos(caller, trip({ tripid: undefined }))).toEqual(
			[],
		)
		mocks.listTripPhotosDb.mockRejectedValue(new Error('no table'))
		expect(await tripPhotos(caller, trip())).toEqual([])
		expect(console.error).toHaveBeenCalled()
	})
})

describe('addDefectPhotos', () => {
	it('adds the photos with the AI app as their source', async () => {
		mocks.addTripPhotos.mockResolvedValue({
			ok: true,
			photos: [photo(), photo({ id: 5, defect: null })],
		})
		const result = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [
				{ image_base64: JPEG, defect: 'tires' },
				{ image_base64: `data:image/jpeg;base64,${JPEG}` },
			],
		})
		expect(result.summary).toBe('Added 2 photos to trip 1.')
		expect(result.data.photos).toHaveLength(2)
		const [email, tripId, uploads, source, userId] =
			mocks.addTripPhotos.mock.calls[0]
		expect([email, tripId, source, userId]).toEqual([
			'pat@x.com',
			1,
			'AI: Claude',
			'user_1',
		])
		expect(uploads).toEqual([
			{ bytes: expect.any(Uint8Array), defect: 'tires' },
			{ bytes: expect.any(Uint8Array), defect: undefined },
		])
	})

	it('says when a named defect is not on the trip', async () => {
		mocks.addTripPhotos.mockResolvedValue({
			ok: true,
			photos: [photo({ defect: null })],
		})
		const one = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [{ image_base64: JPEG, defect: 'Horn' }],
		})
		expect(one.summary).toBe(
			"Added 1 photo to trip 1. 1 named a defect that isn't on the trip, so it was saved as general photos.",
		)
		mocks.addTripPhotos.mockResolvedValue({
			ok: true,
			photos: [photo({ defect: null }), photo({ defect: null })],
		})
		const two = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [
				{ image_base64: JPEG, defect: 'Horn' },
				{ image_base64: JPEG, defect: 'Cab' },
			],
		})
		expect(two.summary).toContain('so they were saved')
	})

	it('refuses bad base64 before saving anything', async () => {
		const result = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [{ image_base64: 'not base64!!' }],
		})
		expect(result).toMatchObject({
			isError: true,
			data: { status: 'invalid_file' },
		})
		expect(mocks.addTripPhotos).not.toHaveBeenCalled()
	})

	it('passes on a refusal', async () => {
		mocks.addTripPhotos.mockResolvedValue({
			ok: false,
			status: 'locked',
			message:
				'Photos can only be added within 24 hours of the pre-trip.',
		})
		const result = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [{ image_base64: JPEG }],
		})
		expect(result).toMatchObject({
			isError: true,
			summary:
				'Photos can only be added within 24 hours of the pre-trip.',
			data: { status: 'locked' },
		})
	})

	it('rethrows anything else', async () => {
		const spy = vi.spyOn(Buffer, 'from').mockImplementationOnce(() => {
			throw new Error('boom')
		})
		await expect(
			addDefectPhotos(caller, {
				trip_id: 1,
				photos: [{ image_base64: JPEG }],
			}),
		).rejects.toThrow('boom')
		spy.mockRestore()
	})
})

describe('getDefectPhotos', () => {
	const loaded = (over: Partial<DefectPhoto> = {}) => ({
		...photo(over),
		bytes: Buffer.from('jpeg'),
	})

	it('returns the photos as images', async () => {
		mocks.loadTripPhotos.mockResolvedValue([loaded(), loaded({ id: 5 })])
		const result = await getDefectPhotos(caller, { trip_id: 1 })
		expect(result.summary).toBe('2 photos on trip 1, shown below in order.')
		expect(result.data).toMatchObject({ trip_id: 1, can_add_photos: true })
		expect(result.images).toEqual([
			{
				data: Buffer.from('jpeg').toString('base64'),
				mimeType: 'image/jpeg',
			},
			{
				data: Buffer.from('jpeg').toString('base64'),
				mimeType: 'image/jpeg',
			},
		])
		expect(mocks.loadTripPhotos).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it('returns one photo by id', async () => {
		mocks.loadTripPhotos.mockResolvedValue([loaded(), loaded({ id: 5 })])
		const result = await getDefectPhotos(caller, {
			trip_id: 1,
			photo_id: 5,
		})
		expect(result.summary).toBe('1 photo on trip 1, shown below in order.')
		expect(result.data.photos).toEqual([
			expect.objectContaining({ photo_id: 5 }),
		])
	})

	it('says when the photo is not on the trip', async () => {
		mocks.loadTripPhotos.mockResolvedValue([loaded()])
		const result = await getDefectPhotos(caller, {
			trip_id: 1,
			photo_id: 9,
		})
		expect(result).toMatchObject({
			isError: true,
			summary: "Photo 9 wasn't found on trip 1.",
		})
	})

	it('says when the trip has none, offering to add some while it can', async () => {
		mocks.loadTripPhotos.mockResolvedValue([])
		const fresh = await getDefectPhotos(caller, { trip_id: 1 })
		expect(fresh.summary).toBe(
			'Trip 1 has no defect photos. Use add_defect_photos to add some.',
		)
		expect(fresh.images).toEqual([])
		mocks.getTripDb.mockResolvedValue(
			trip({ date: new Date('2020-01-01T00:00:00.000Z') }),
		)
		const old = await getDefectPhotos(caller, { trip_id: 1 })
		expect(old.summary).toBe('Trip 1 has no defect photos.')
		expect(old.data.can_add_photos).toBe(false)
	})

	it('says when the trip is not found or storage is not set up', async () => {
		mocks.getTripDb.mockResolvedValueOnce(undefined)
		expect(await getDefectPhotos(caller, { trip_id: 1 })).toMatchObject({
			isError: true,
			data: { status: 'not_found' },
		})
		mocks.blobConfigured.mockReturnValue(false)
		expect(await getDefectPhotos(caller, { trip_id: 1 })).toMatchObject({
			isError: true,
			data: { status: 'not_configured' },
		})
	})
})

describe('deleteDefectPhoto', () => {
	it('deletes the photo', async () => {
		mocks.removeTripPhoto.mockResolvedValue({ ok: true, photo: photo() })
		const result = await deleteDefectPhoto(caller, { photo_id: 4 })
		expect(result).toEqual({
			summary: 'Deleted photo 4 from trip 1.',
			data: { status: 'deleted', photo_id: 4 },
		})
		expect(mocks.removeTripPhoto).toHaveBeenCalledWith(
			'pat@x.com',
			4,
			'AI: Claude',
			'user_1',
		)
	})

	it('refuses a photo not found, or on a trip in another space (#137)', async () => {
		mocks.getPhotoDb.mockResolvedValueOnce(undefined)
		expect(await deleteDefectPhoto(caller, { photo_id: 4 })).toMatchObject({
			isError: true,
			summary: "Photo 4 wasn't found.",
			data: { status: 'not_found' },
		})
		mocks.getTripDb.mockResolvedValue(
			trip({ date: new Date(), clerk_org_id: 'org_1' }),
		)
		expect(await deleteDefectPhoto(caller, { photo_id: 4 })).toMatchObject({
			isError: true,
			data: { status: 'not_found', space: 'personal' },
		})
		expect(mocks.removeTripPhoto).not.toHaveBeenCalled()
	})

	it('passes on a refusal', async () => {
		mocks.removeTripPhoto.mockResolvedValue({
			ok: false,
			status: 'not_found',
			message: 'That photo was not found.',
		})
		expect(await deleteDefectPhoto(caller, { photo_id: 4 })).toMatchObject({
			isError: true,
			data: { status: 'not_found' },
		})
	})
})

describe('photos on a trip in another space (#137)', () => {
	beforeEach(() => {
		mocks.getTripDb.mockResolvedValue(
			trip({ date: new Date(), clerk_org_id: 'org_1' }),
		)
	})

	it("doesn't add photos to it", async () => {
		const result = await addDefectPhotos(caller, {
			trip_id: 1,
			photos: [{ image_base64: JPEG }],
		})
		expect(result).toMatchObject({
			isError: true,
			data: { status: 'not_found', space: 'personal' },
		})
		expect(mocks.addTripPhotos).not.toHaveBeenCalled()
	})

	it("doesn't show its photos", async () => {
		const result = await getDefectPhotos(caller, { trip_id: 1 })
		expect(result).toMatchObject({
			isError: true,
			data: { status: 'not_found' },
		})
		expect(mocks.loadTripPhotos).not.toHaveBeenCalled()
	})
})
