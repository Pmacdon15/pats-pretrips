import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSqlMock } from './sql-mock'

const mocks = vi.hoisted(() => ({
	neon: vi.fn(),
	cacheTag: vi.fn(),
	cacheLife: vi.fn(),
}))
vi.mock('@neondatabase/serverless', () => ({ neon: mocks.neon }))
vi.mock('next/cache', () => ({
	cacheTag: mocks.cacheTag,
	cacheLife: mocks.cacheLife,
}))

import {
	countTripPhotosDb,
	deletePhotoDb,
	getPhotoDb,
	insertPhotoDb,
	listTripPhotosDb,
} from '@/lib/db/photos'

const sql = createSqlMock()

beforeEach(() => {
	sql.reset()
	mocks.neon.mockReturnValue(sql.sql)
	vi.stubEnv('DATABASE_URL', 'postgres://test')
})

const row = (over: Record<string, unknown> = {}) => ({
	id: 3,
	trip_id: 1,
	defect: 'Tires',
	pathname: 'defect-photos/1/photo-abc.jpg',
	content_type: 'image/jpeg',
	size: '1200',
	width: 400,
	height: null,
	source: 'web',
	created_at: '2026-01-01T00:00:00Z',
	...over,
})

describe('defect photo queries', () => {
	it('inserts a photo only on one of the driver’s trips', async () => {
		sql.respond(() => [row()])
		const photo = await insertPhotoDb('pat@x.com', {
			tripId: 1,
			defect: 'Tires',
			pathname: 'defect-photos/1/photo-abc.jpg',
			contentType: 'image/jpeg',
			size: 1200,
			originalSize: 9000,
			width: 400,
			height: 300,
			source: 'web',
			userId: 'user_1',
		})
		expect(photo).toEqual({
			id: 3,
			trip_id: 1,
			defect: 'Tires',
			pathname: 'defect-photos/1/photo-abc.jpg',
			content_type: 'image/jpeg',
			size: 1200,
			width: 400,
			height: null,
			source: 'web',
			created_at: '2026-01-01T00:00:00.000Z',
		})
		const [call] = sql.calls
		expect(call.text).toContain('INSERT INTO pt_defect_photos')
		expect(call.text).toContain('t.driverEmail = ?')
		expect(call.values).toContain('pat@x.com')
		expect(call.values).toContain('user_1')

		sql.respond(() => [])
		await expect(
			insertPhotoDb('pat@x.com', {
				tripId: 2,
				defect: null,
				pathname: 'p',
				contentType: 'image/jpeg',
				size: 1,
				originalSize: 1,
				width: 1,
				height: 1,
				source: 'web',
			}),
		).resolves.toBeUndefined()
	})

	it('lists a trip’s photos, cached with the driver’s trips', async () => {
		sql.respond(() => [row(), row({ id: 4, defect: null })])
		const photos = await listTripPhotosDb(1, 'pat@x.com')
		expect(photos.map((p) => [p.id, p.defect])).toEqual([
			[3, 'Tires'],
			[4, null],
		])
		expect(sql.calls[0].values).toEqual([1, 'pat@x.com'])
		expect(mocks.cacheTag).toHaveBeenCalled()
	})

	it('counts, reads and deletes the driver’s photos', async () => {
		sql.respond(() => [{ count: 2 }])
		await expect(countTripPhotosDb(1, 'pat@x.com')).resolves.toBe(2)
		sql.respond(() => [row()])
		await expect(getPhotoDb(3, 'pat@x.com')).resolves.toMatchObject({
			id: 3,
		})
		await expect(deletePhotoDb(3, 'pat@x.com')).resolves.toMatchObject({
			pathname: 'defect-photos/1/photo-abc.jpg',
		})
		expect(sql.calls.at(-1)?.text).toContain('DELETE FROM pt_defect_photos')
		expect(sql.calls.at(-1)?.values).toEqual([3, 'pat@x.com'])
		sql.respond(() => [])
		await expect(getPhotoDb(9, 'pat@x.com')).resolves.toBeUndefined()
		await expect(deletePhotoDb(9, 'pat@x.com')).resolves.toBeUndefined()
	})
})
