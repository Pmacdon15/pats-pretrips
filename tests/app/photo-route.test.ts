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
	getPhotoDb: vi.fn(),
	readPhoto: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ getDriverEmail: mocks.email }))
vi.mock('@/lib/db/photos', () => ({ getPhotoDb: mocks.getPhotoDb }))
vi.mock('@/lib/photos/blob', () => ({ readPhoto: mocks.readPhoto }))

import { GET } from '@/app/api/photos/[photoId]/route'

const get = (photoId: string, query = '') =>
	GET(new Request(`https://app.test/api/photos/${photoId}${query}`), {
		params: Promise.resolve({ photoId }),
	})

const FILE_CSP =
	"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'self'"

beforeEach(() => {
	mocks.email.mockResolvedValue('pat@x.com')
	mocks.getPhotoDb.mockResolvedValue({
		id: 3,
		trip_id: 1,
		pathname: 'defect-photos/1/photo-abc.jpg',
		content_type: 'image/jpeg',
	})
	mocks.readPhoto.mockResolvedValue(Buffer.from('jpeg'))
})

describe('GET /api/photos/[photoId]', () => {
	it('is a 404 for a photo on a trip in another space (#137)', async () => {
		space.getTripInActiveSpace.mockResolvedValue(undefined)
		expect((await get('3')).status).toBe(404)
		expect(space.getTripInActiveSpace).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.readPhoto).not.toHaveBeenCalled()
	})

	it('serves the driver’s photo from the private store, sandboxed', async () => {
		const res = await get('3')
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('image/jpeg')
		expect(res.headers.get('content-disposition')).toBe(
			'inline; filename="defect-photo-3.jpg"',
		)
		expect(res.headers.get('cache-control')).toBe('private, max-age=3600')
		expect(res.headers.get('content-security-policy')).toBe(FILE_CSP)
		expect(await res.text()).toBe('jpeg')
		expect(mocks.getPhotoDb).toHaveBeenCalledWith(3, 'pat@x.com')
		expect(mocks.readPhoto).toHaveBeenCalledWith(
			'defect-photos/1/photo-abc.jpg',
		)
		const download = await get('3', '?download=1')
		expect(download.headers.get('content-disposition')).toBe(
			'attachment; filename="defect-photo-3.jpg"',
		)
	})

	it('needs a signed-in driver and one of their photos', async () => {
		expect((await get('abc')).status).toBe(404)
		expect((await get('0')).status).toBe(404)
		mocks.email.mockResolvedValue(null)
		expect((await get('3')).status).toBe(401)
		mocks.email.mockResolvedValue('pat@x.com')
		mocks.getPhotoDb.mockResolvedValue(undefined)
		expect((await get('3')).status).toBe(404)
		expect(mocks.readPhoto).not.toHaveBeenCalled()
	})

	it('answers 404 when Blob lost it, 502 when Blob fails', async () => {
		mocks.readPhoto.mockResolvedValue(null)
		expect((await get('3')).status).toBe(404)
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.readPhoto.mockRejectedValue(new Error('down'))
		expect((await get('3')).status).toBe(502)
		log.mockRestore()
	})
})
