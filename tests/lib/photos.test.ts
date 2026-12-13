import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { trip } from '../helpers/fixtures'

const mocks = vi.hoisted(() => ({
	put: vi.fn(),
	get: vi.fn(),
	del: vi.fn(),
	getTripDb: vi.fn(),
	countTripPhotosDb: vi.fn(),
	insertPhotoDb: vi.fn(),
	listTripPhotosDb: vi.fn(),
	getPhotoDb: vi.fn(),
	deletePhotoDb: vi.fn(),
	recordEvents: vi.fn(),
	compressPhoto: vi.fn(),
}))
vi.mock('@/lib/photos/compress', async (original) => {
	const real = await original<typeof import('@/lib/photos/compress')>()
	mocks.compressPhoto.mockImplementation(real.compressPhoto)
	return { ...real, compressPhoto: mocks.compressPhoto }
})
vi.mock('@vercel/blob', () => ({
	put: mocks.put,
	get: mocks.get,
	del: mocks.del,
}))
vi.mock('@/lib/db/trips', () => ({ getTripDb: mocks.getTripDb }))
vi.mock('@/lib/db/photos', () => ({
	countTripPhotosDb: mocks.countTripPhotosDb,
	insertPhotoDb: mocks.insertPhotoDb,
	listTripPhotosDb: mocks.listTripPhotosDb,
	getPhotoDb: mocks.getPhotoDb,
	deletePhotoDb: mocks.deletePhotoDb,
}))
vi.mock('@/lib/db/audit-events', () => ({ recordEvents: mocks.recordEvents }))

import { deletePhotos, putPhoto, readPhoto } from '@/lib/photos/blob'
import { compressPhoto } from '@/lib/photos/compress'
import { photoUploadsFromForm } from '@/lib/photos/form'
import {
	addTripPhotos,
	loadTripPhotos,
	removeTripPhoto,
} from '@/lib/photos/photos'
import {
	MAX_PHOTOS_PER_TRIP,
	photosInEmail,
	photosInPdf,
	toPhotoPlace,
} from '@/lib/photos/places'
import { FileError } from '@/lib/repairs/compress'

const jpeg = (width = 400, height = 300) =>
	sharp({
		create: { width, height, channels: 3, background: '#c33' },
	})
		.jpeg()
		.toBuffer()

/** A trip saved a moment ago, so photos can still be added. */
const fresh = (over = {}) =>
	trip({ date: new Date(), defects: 'Tires,Lights', ...over })

const row = (over = {}) => ({
	id: 3,
	trip_id: 1,
	defect: 'Tires',
	pathname: 'defect-photos/1/photo-abc.jpg',
	content_type: 'image/jpeg',
	size: 100,
	width: 400,
	height: 300,
	source: 'web',
	created_at: '2026-01-01T00:00:00.000Z',
	...over,
})

beforeEach(() => {
	vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_test')
	mocks.put.mockResolvedValue({ pathname: 'defect-photos/1/photo-abc.jpg' })
	mocks.del.mockResolvedValue(undefined)
	mocks.getTripDb.mockResolvedValue(fresh())
	mocks.countTripPhotosDb.mockResolvedValue(0)
	mocks.insertPhotoDb.mockImplementation(async (_email, photo) =>
		row({ defect: photo.defect, pathname: photo.pathname }),
	)
	mocks.recordEvents.mockResolvedValue(undefined)
})

describe('photo places', () => {
	it('say where photos go', () => {
		expect([photosInPdf('both'), photosInEmail('both')]).toEqual([
			true,
			true,
		])
		expect([photosInPdf('pdf'), photosInEmail('pdf')]).toEqual([
			true,
			false,
		])
		expect([photosInPdf('email'), photosInEmail('email')]).toEqual([
			false,
			true,
		])
		expect([photosInPdf('none'), photosInEmail('none')]).toEqual([
			false,
			false,
		])
		expect(toPhotoPlace('pdf')).toBe('pdf')
		expect(toPhotoPlace(null)).toBe('both')
		expect(toPhotoPlace('sideways')).toBe('both')
	})
})

describe('compressPhoto', () => {
	it('stores a JPEG no larger than 1600px, without its metadata', async () => {
		const big = await sharp({
			create: {
				width: 3200,
				height: 1600,
				channels: 3,
				background: '#333',
			},
		})
			.withMetadata({ exif: { IFD0: { Make: 'Phone' } } })
			.png()
			.toBuffer()
		const out = await compressPhoto(big)
		expect(out.type).toBe('image/jpeg')
		expect([out.width, out.height]).toEqual([1600, 800])
		expect(out.originalSize).toBe(big.length)
		const meta = await sharp(out.bytes).metadata()
		expect(meta.format).toBe('jpeg')
		expect(meta.exif).toBeUndefined()
	})

	it('refuses what is not an image', async () => {
		await expect(compressPhoto(new Uint8Array())).rejects.toThrow(FileError)
		await expect(
			compressPhoto(new Uint8Array(9 * 1024 * 1024).fill(0xff)),
		).rejects.toThrow('larger than 8 MB')
		const heic = new Uint8Array(32)
		heic.set(Buffer.from('ftypheic'), 4)
		await expect(compressPhoto(heic)).rejects.toThrow('Send it as a JPEG')
		await expect(
			compressPhoto(new Uint8Array(Buffer.from('%PDF-1.7'))),
		).rejects.toThrow('JPEG, PNG, WebP or HEIC')
		await expect(
			compressPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0, 1, 2])),
		).rejects.toThrow('could not be read')
	})
})

describe('the Blob store', () => {
	it('stores photos privately, under the trip, with a random suffix', async () => {
		await expect(putPhoto(1, Buffer.from('x'), 'image/jpeg')).resolves.toBe(
			'defect-photos/1/photo-abc.jpg',
		)
		expect(mocks.put).toHaveBeenCalledWith(
			'defect-photos/1/photo.jpg',
			Buffer.from('x'),
			{
				access: 'private',
				contentType: 'image/jpeg',
				addRandomSuffix: true,
			},
		)
	})

	it('reads private photos', async () => {
		mocks.get.mockResolvedValue({
			statusCode: 200,
			stream: new Response('jpg').body,
		})
		await expect(readPhoto('p.jpg')).resolves.toEqual(Buffer.from('jpg'))
		expect(mocks.get).toHaveBeenCalledWith('p.jpg', { access: 'private' })
		mocks.get.mockResolvedValue(null)
		await expect(readPhoto('p.jpg')).resolves.toBeNull()
	})

	it('deletes stored photos, and nothing for none', async () => {
		await deletePhotos([])
		expect(mocks.del).not.toHaveBeenCalled()
		await deletePhotos(['a', 'b'])
		expect(mocks.del).toHaveBeenCalledWith(['a', 'b'])
	})

	it('needs the token', async () => {
		vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
		await expect(
			putPhoto(1, Buffer.from('x'), 'image/jpeg'),
		).rejects.toThrow('BLOB_READ_WRITE_TOKEN')
	})
})

describe('photoUploadsFromForm', () => {
	it('pairs each photo with its defect, skipping empty files', async () => {
		const form = new FormData()
		form.append('photo', new File(['a'], 'a.jpg'))
		form.append('defect', 'Tires')
		form.append('photo', new File([], 'empty.jpg'))
		form.append('defect', 'Lights')
		form.append('photo', new File(['c'], 'c.jpg'))
		form.append('defect', '')
		const uploads = await photoUploadsFromForm(form)
		expect(uploads.map((u) => u.defect)).toEqual(['Tires', ''])
		expect(uploads[0].bytes).toEqual(new Uint8Array(Buffer.from('a')))
	})

	it('ignores text entries, missing defects and photos past the limit', async () => {
		const form = new FormData()
		form.append('photo', 'not a file')
		for (let i = 0; i < MAX_PHOTOS_PER_TRIP + 3; i++) {
			form.append('photo', new File(['x'], `${i}.jpg`))
		}
		const uploads = await photoUploadsFromForm(form)
		// One more than a trip keeps, so the limit check can refuse them.
		expect(uploads).toHaveLength(MAX_PHOTOS_PER_TRIP + 1)
		expect(uploads[0].defect).toBeNull()
	})
})

describe('addTripPhotos', () => {
	it('compresses, stores and records each photo, tagged with a defect on the trip', async () => {
		const result = await addTripPhotos(
			'pat@x.com',
			1,
			[
				{ bytes: await jpeg(), defect: 'tires' },
				{ bytes: await jpeg(), defect: 'Brakes' },
			],
			'web',
			'user_1',
		)
		expect(result.ok).toBe(true)
		expect(mocks.put).toHaveBeenCalledTimes(2)
		const [first, second] = mocks.insertPhotoDb.mock.calls.map((c) => c[1])
		expect(first).toMatchObject({
			tripId: 1,
			defect: 'Tires',
			contentType: 'image/jpeg',
			pathname: 'defect-photos/1/photo-abc.jpg',
			width: 400,
			height: 300,
			source: 'web',
			userId: 'user_1',
		})
		// Not a defect on the trip: a general photo.
		expect(second.defect).toBeNull()
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: 'user_1' },
			expect.objectContaining({ action: 'photo.added', tripId: 1 }),
		)
	})

	it('refuses trips that are not the driver’s, or older than a day', async () => {
		mocks.getTripDb.mockResolvedValue(undefined)
		const upload = [{ bytes: await jpeg() }]
		expect(
			await addTripPhotos('pat@x.com', 1, upload, 'web'),
		).toMatchObject({
			ok: false,
			status: 'not_found',
		})
		mocks.getTripDb.mockResolvedValue(
			fresh({ date: new Date(Date.now() - 25 * 60 * 60 * 1000) }),
		)
		expect(
			await addTripPhotos('pat@x.com', 1, upload, 'web'),
		).toMatchObject({
			ok: false,
			status: 'locked',
		})
		expect(mocks.put).not.toHaveBeenCalled()
	})

	it('keeps at most a trip’s worth of photos', async () => {
		mocks.countTripPhotosDb.mockResolvedValue(MAX_PHOTOS_PER_TRIP - 1)
		const upload = { bytes: await jpeg() }
		const result = await addTripPhotos(
			'pat@x.com',
			1,
			[upload, upload],
			'web',
		)
		expect(result).toMatchObject({ ok: false, status: 'too_many' })
		if (!result.ok) expect(result.message).toContain('1 more')
		expect(mocks.put).not.toHaveBeenCalled()
	})

	it('stores none when one photo is bad', async () => {
		const result = await addTripPhotos(
			'pat@x.com',
			1,
			[{ bytes: await jpeg() }, { bytes: new Uint8Array([1, 2, 3, 4]) }],
			'web',
		)
		expect(result).toMatchObject({ ok: false, status: 'invalid_file' })
		expect(mocks.put).not.toHaveBeenCalled()
	})

	it('deletes the stored image when its row cannot be saved', async () => {
		mocks.insertPhotoDb.mockRejectedValue(new Error('db down'))
		mocks.del.mockRejectedValue(new Error('blob down too'))
		await expect(
			addTripPhotos('pat@x.com', 1, [{ bytes: await jpeg() }], 'web'),
		).rejects.toThrow('db down')
		expect(mocks.del).toHaveBeenCalledWith([
			'defect-photos/1/photo-abc.jpg',
		])
	})

	it('does nothing without photos', async () => {
		expect(await addTripPhotos('pat@x.com', 1, [], 'web')).toEqual({
			ok: true,
			photos: [],
		})
		expect(mocks.getTripDb).not.toHaveBeenCalled()
	})

	it('says when a trip is already full', async () => {
		mocks.countTripPhotosDb.mockResolvedValue(MAX_PHOTOS_PER_TRIP)
		const result = await addTripPhotos(
			'pat@x.com',
			1,
			[{ bytes: await jpeg() }],
			'web',
		)
		expect(result).toMatchObject({ status: 'too_many' })
		if (!result.ok) expect(result.message).toContain('Delete one')
	})

	it('throws errors that are not about the file', async () => {
		mocks.compressPhoto.mockRejectedValueOnce(new Error('sharp missing'))
		await expect(
			addTripPhotos('pat@x.com', 1, [{ bytes: await jpeg() }], 'web'),
		).rejects.toThrow('sharp missing')
	})

	it('deletes the image when the trip went away before its row was saved', async () => {
		mocks.insertPhotoDb.mockResolvedValue(undefined)
		mocks.del.mockRejectedValue(new Error('blob down'))
		expect(
			await addTripPhotos(
				'pat@x.com',
				1,
				[{ bytes: await jpeg() }],
				'web',
			),
		).toMatchObject({ ok: false, status: 'not_found' })
		expect(mocks.del).toHaveBeenCalledWith([
			'defect-photos/1/photo-abc.jpg',
		])
	})

	it('says when Blob is not set up', async () => {
		vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
		expect(
			await addTripPhotos(
				'pat@x.com',
				1,
				[{ bytes: await jpeg() }],
				'web',
			),
		).toMatchObject({ ok: false, status: 'not_configured' })
	})
})

describe('removeTripPhoto', () => {
	it('deletes the row and the image, and records it', async () => {
		mocks.getPhotoDb.mockResolvedValue(row())
		mocks.deletePhotoDb.mockResolvedValue(row())
		const result = await removeTripPhoto('pat@x.com', 3, 'web', 'user_1')
		expect(result.ok).toBe(true)
		expect(mocks.deletePhotoDb).toHaveBeenCalledWith(3, 'pat@x.com')
		expect(mocks.del).toHaveBeenCalledWith([
			'defect-photos/1/photo-abc.jpg',
		])
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			{ email: 'pat@x.com', userId: 'user_1' },
			expect.objectContaining({ action: 'photo.deleted' }),
		)
	})

	it('logs an image Blob could not delete; the row is gone either way', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.getPhotoDb.mockResolvedValue(row())
		mocks.deletePhotoDb.mockResolvedValue(row())
		mocks.del.mockRejectedValue(new Error('blob down'))
		expect((await removeTripPhoto('pat@x.com', 3, 'web')).ok).toBe(true)
		expect(log).toHaveBeenCalledTimes(1)
		log.mockRestore()
	})

	it('says not found when the photo went in the meantime', async () => {
		mocks.getPhotoDb.mockResolvedValue(row())
		mocks.deletePhotoDb.mockResolvedValue(undefined)
		expect(await removeTripPhoto('pat@x.com', 3, 'web')).toMatchObject({
			status: 'not_found',
		})
	})

	it('keeps photos of trips older than a day, and ignores unknown ones', async () => {
		mocks.getPhotoDb.mockResolvedValue(undefined)
		expect(await removeTripPhoto('pat@x.com', 3, 'web')).toMatchObject({
			status: 'not_found',
		})
		expect(await removeTripPhoto('pat@x.com', -1, 'web')).toMatchObject({
			status: 'not_found',
		})
		mocks.getPhotoDb.mockResolvedValue(row())
		mocks.getTripDb.mockResolvedValue(
			fresh({ date: new Date('2020-01-01') }),
		)
		expect(await removeTripPhoto('pat@x.com', 3, 'web')).toMatchObject({
			status: 'locked',
		})
		expect(mocks.deletePhotoDb).not.toHaveBeenCalled()
	})
})

describe('loadTripPhotos', () => {
	it('reads each photo, leaving out those that fail', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.listTripPhotosDb.mockResolvedValue([
			row({ id: 1, pathname: 'a' }),
			row({ id: 2, pathname: 'b' }),
		])
		mocks.get.mockImplementation(async (pathname: string) =>
			pathname === 'a'
				? { statusCode: 200, stream: new Response('jpg').body }
				: Promise.reject(new Error('gone')),
		)
		const photos = await loadTripPhotos(1, 'pat@x.com')
		expect(photos.map((p) => p.id)).toEqual([1])
		expect(photos[0].bytes).toEqual(Buffer.from('jpg'))
		expect(log).toHaveBeenCalledTimes(1)
		log.mockRestore()
	})

	it('leaves out photos Blob no longer has, and has none when the list fails', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.listTripPhotosDb.mockResolvedValue([row()])
		mocks.get.mockResolvedValue(null)
		await expect(loadTripPhotos(1, 'pat@x.com')).resolves.toEqual([])
		mocks.listTripPhotosDb.mockRejectedValue(new Error('no table'))
		await expect(loadTripPhotos(1, 'pat@x.com')).resolves.toEqual([])
		expect(log).toHaveBeenCalledTimes(1)
		log.mockRestore()
	})

	it('has none without Blob', async () => {
		vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
		await expect(loadTripPhotos(1, 'pat@x.com')).resolves.toEqual([])
		expect(mocks.listTripPhotosDb).not.toHaveBeenCalled()
	})
})
