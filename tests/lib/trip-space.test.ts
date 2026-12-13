import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getSpace: vi.fn(), getTripDb: vi.fn() }))
vi.mock('@/lib/auth', () => ({ getSpace: mocks.getSpace }))
vi.mock('@/lib/db/trips', () => ({ getTripDb: mocks.getTripDb }))

import {
	activeOrgId,
	getTripInActiveSpace,
	isTripInSpace,
} from '@/lib/trip-space'

const personal = { kind: 'personal', isAdmin: true }
const org = (orgId: string) => ({ kind: 'org', orgId, isAdmin: false })

beforeEach(() => {
	mocks.getSpace.mockResolvedValue(personal)
})

describe('activeOrgId', () => {
	it("is the active organization's id, or null in the personal space", async () => {
		await expect(activeOrgId()).resolves.toBeNull()
		mocks.getSpace.mockResolvedValue(org('org_1'))
		await expect(activeOrgId()).resolves.toBe('org_1')
		mocks.getSpace.mockResolvedValue(null)
		await expect(activeOrgId()).resolves.toBeNull()
	})
})

describe('isTripInSpace', () => {
	it('matches a trip to the space it was started in', () => {
		expect(isTripInSpace({ clerk_org_id: null }, null)).toBe(true)
		expect(isTripInSpace({}, null)).toBe(true)
		expect(isTripInSpace({ clerk_org_id: 'org_1' }, 'org_1')).toBe(true)
		expect(isTripInSpace({ clerk_org_id: 'org_1' }, 'org_2')).toBe(false)
		expect(isTripInSpace({ clerk_org_id: 'org_1' }, null)).toBe(false)
		expect(isTripInSpace({ clerk_org_id: null }, 'org_1')).toBe(false)
	})
})

describe('getTripInActiveSpace (#137)', () => {
	it('answers the trip in the space it was started in', async () => {
		const trip = { tripid: 4, clerk_org_id: 'org_1' }
		mocks.getTripDb.mockResolvedValue(trip)
		mocks.getSpace.mockResolvedValue(org('org_1'))
		await expect(getTripInActiveSpace(4, 'pat@x.com')).resolves.toBe(trip)
		expect(mocks.getTripDb).toHaveBeenCalledWith(4, 'pat@x.com')
	})

	it("hides another organization's trip after switching", async () => {
		mocks.getTripDb.mockResolvedValue({ tripid: 4, clerk_org_id: 'org_1' })
		mocks.getSpace.mockResolvedValue(org('org_2'))
		await expect(
			getTripInActiveSpace(4, 'pat@x.com'),
		).resolves.toBeUndefined()
		mocks.getSpace.mockResolvedValue(personal)
		await expect(
			getTripInActiveSpace(4, 'pat@x.com'),
		).resolves.toBeUndefined()
	})

	it('hides a personal trip in an organization', async () => {
		mocks.getTripDb.mockResolvedValue({ tripid: 4, clerk_org_id: null })
		mocks.getSpace.mockResolvedValue(org('org_1'))
		await expect(
			getTripInActiveSpace(4, 'pat@x.com'),
		).resolves.toBeUndefined()
	})

	it('answers undefined for a missing trip or a bad id', async () => {
		mocks.getTripDb.mockResolvedValue(undefined)
		await expect(
			getTripInActiveSpace(4, 'pat@x.com'),
		).resolves.toBeUndefined()
		for (const id of [0, -1, 1.5, Number.NaN]) {
			await expect(
				getTripInActiveSpace(id, 'pat@x.com'),
			).resolves.toBeUndefined()
		}
		expect(mocks.getTripDb).toHaveBeenCalledTimes(1)
	})
})
