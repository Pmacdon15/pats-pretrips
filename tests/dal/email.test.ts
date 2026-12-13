import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repair, trip } from '../helpers/fixtures'

const mocks = vi.hoisted(() => ({
	getDriver: vi.fn(),
	getSpace: vi.fn(),
	canEmailPretrips: vi.fn(),
	planIncludesEmail: vi.fn(),
	getDriverById: vi.fn(),
	getEmailSettingsDb: vi.fn(),
	saveEmailSettingsDb: vi.fn(),
	getOrgEmailSettingsOrNone: vi.fn(),
	saveOrgEmailSettingsDb: vi.fn(),
	getTripDb: vi.fn(),
	sendTripEmail: vi.fn(),
	listTripRepairsDb: vi.fn(),
	getRepairFileDb: vi.fn(),
	getTripSignatureDb: vi.fn(),
	reserveEmailSend: vi.fn(),
	confirmEmailSend: vi.fn(),
	releaseEmailSend: vi.fn(),
	recordOwner: vi.fn(),
	recordEvents: vi.fn(),
	loadTripPhotos: vi.fn(),
}))
vi.mock('@/lib/photos/photos', () => ({
	loadTripPhotos: mocks.loadTripPhotos,
}))
vi.mock('@/lib/db/owner-stamps', () => ({ recordOwner: mocks.recordOwner }))
vi.mock('@/lib/db/audit-events', () => ({ recordEvents: mocks.recordEvents }))
vi.mock('@/lib/email/send-log', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/email/send-log')>()),
	reserveEmailSend: mocks.reserveEmailSend,
	confirmEmailSend: mocks.confirmEmailSend,
	releaseEmailSend: mocks.releaseEmailSend,
}))
vi.mock('@/lib/db/signatures', () => ({
	getTripSignatureDb: mocks.getTripSignatureDb,
}))
vi.mock('@/lib/db/repairs', () => ({
	listTripRepairsDb: mocks.listTripRepairsDb,
	getRepairFileDb: mocks.getRepairFileDb,
}))
vi.mock('@/lib/auth', () => ({
	getDriver: mocks.getDriver,
	getSpace: async () => ((await mocks.getDriver()) ? mocks.getSpace() : null),
	canEmailPretrips: mocks.canEmailPretrips,
	planIncludesEmail: mocks.planIncludesEmail,
	getDriverById: mocks.getDriverById,
	driverName: (d: { givenName: string | null; email: string }) =>
		d.givenName ?? d.email,
}))
vi.mock('@/lib/db/email-settings', () => ({
	getEmailSettingsDb: mocks.getEmailSettingsDb,
	saveEmailSettingsDb: mocks.saveEmailSettingsDb,
	getOrgEmailSettingsOrNone: mocks.getOrgEmailSettingsOrNone,
	saveOrgEmailSettingsDb: mocks.saveOrgEmailSettingsDb,
}))
vi.mock('@/lib/db/trips', () => ({ getTripDb: mocks.getTripDb }))
vi.mock('@/lib/email/trip-email', () => ({
	sendTripEmail: mocks.sendTripEmail,
}))

import {
	emailTripDAL,
	getEmailAccessDAL,
	prepareAutoEmailDAL,
	prepareCallerAutoEmailDAL,
	saveEmailSettingsDAL,
} from '@/lib/DAL/email'

const settings = {
	recipients: ['a@x.com'],
	autoSend: true,
	timeZone: 'UTC',
	defectPhotos: 'both' as const,
}
const pat = {
	userId: 'user_1',
	email: 'pat@x.com',
	givenName: 'Pat',
	familyName: null,
}

beforeEach(() => {
	mocks.getDriver.mockResolvedValue(pat)
	mocks.getSpace.mockReturnValue({ kind: 'personal', isAdmin: true })
	mocks.canEmailPretrips.mockResolvedValue(true)
	mocks.planIncludesEmail.mockResolvedValue(true)
	mocks.getDriverById.mockImplementation(async (userId, email) => ({
		userId,
		email,
		givenName: 'Pat',
		familyName: null,
	}))
	mocks.getEmailSettingsDb.mockResolvedValue(settings)
	mocks.loadTripPhotos.mockResolvedValue([])
	mocks.saveEmailSettingsDb.mockImplementation(async (_e, s) => s)
	mocks.getTripDb.mockResolvedValue(trip())
	mocks.sendTripEmail.mockResolvedValue('msg-1')
	mocks.listTripRepairsDb.mockResolvedValue([])
	mocks.getRepairFileDb.mockResolvedValue(undefined)
	mocks.getTripSignatureDb.mockResolvedValue(undefined)
	mocks.reserveEmailSend.mockResolvedValue({ ok: true, id: '41' })
	mocks.confirmEmailSend.mockResolvedValue(undefined)
	mocks.releaseEmailSend.mockResolvedValue(undefined)
	vi.stubEnv('SES_FROM_EMAIL', 'trips@x.com')
	vi.spyOn(console, 'error').mockImplementation(() => {})
})

const reason = async (result: Promise<{ isErr(): boolean }>) => {
	const r = (await result) as unknown as {
		isErr(): boolean
		error: { reason: string }
	}
	return r.isErr() ? r.error.reason : null
}

describe('getEmailAccessDAL', () => {
	it("answers whether the plan has email, and the driver's settings", async () => {
		await expect(getEmailAccessDAL()).resolves.toEqual({
			allowed: true,
			space: 'personal',
			canEdit: true,
			settings,
			driverEmail: 'pat@x.com',
		})
		expect(mocks.getEmailSettingsDb).toHaveBeenCalledWith('pat@x.com')
	})

	it('needs a signed-in driver', async () => {
		mocks.getDriver.mockResolvedValue(null)
		await expect(getEmailAccessDAL()).rejects.toThrow('Must be logged in')
	})
})

describe('saveEmailSettingsDAL', () => {
	const data = {
		recipients: 'A@x.com, b@x.com',
		autoSend: true,
		timeZone: 'UTC',
	}

	it('saves the cleaned-up list', async () => {
		const result = await saveEmailSettingsDAL(data)
		expect(result._unsafeUnwrap()).toEqual({
			recipients: ['a@x.com', 'b@x.com'],
			autoSend: true,
			timeZone: 'UTC',
			// Left out: the space keeps what it had.
			defectPhotos: 'both',
		})
	})

	it('allows an empty list with auto-send off, and no time zone', async () => {
		const result = await saveEmailSettingsDAL({
			recipients: ' ',
			autoSend: false,
		})
		expect(result._unsafeUnwrap()).toEqual({
			recipients: [],
			autoSend: false,
			timeZone: null,
			defectPhotos: 'both',
		})
	})

	it('refuses bad input', async () => {
		expect(
			await reason(
				saveEmailSettingsDAL({ ...data, timeZone: 'Mars/Base' }),
			),
		).toBe('Unknown time zone')
		expect(
			await reason(saveEmailSettingsDAL({ ...data, recipients: 'nope' })),
		).toBe('"nope" is not an email address')
		expect(
			await reason(saveEmailSettingsDAL({ ...data, recipients: '' })),
		).toBe('Add an email address to send new pre-trips to')
	})

	it('needs a signed-in driver on a plan with email', async () => {
		mocks.canEmailPretrips.mockResolvedValue(false)
		expect(await reason(saveEmailSettingsDAL(data))).toMatch(/paid plan/)
		mocks.getDriver.mockResolvedValue(null)
		expect(await reason(saveEmailSettingsDAL(data))).toBe(
			'Must be logged in',
		)
		expect(mocks.saveEmailSettingsDb).not.toHaveBeenCalled()
	})

	it('reports a database error', async () => {
		mocks.saveEmailSettingsDb.mockRejectedValue(new Error('db'))
		expect(await reason(saveEmailSettingsDAL(data))).toMatch(
			/Could not save/,
		)
	})
})

describe('emailTripDAL', () => {
	const data = { tripId: 1, recipients: 'a@x.com', timeZone: 'UTC' }

	it('refuses a trip from another space (#137)', async () => {
		mocks.getTripDb.mockResolvedValue(trip({ clerk_org_id: 'org_1' }))
		mocks.getSpace.mockReturnValue({
			kind: 'org',
			orgId: 'org_2',
			isAdmin: true,
		})
		expect((await emailTripDAL(data))._unsafeUnwrapErr()).toEqual({
			reason: 'Trip not found',
		})
		expect(mocks.sendTripEmail).not.toHaveBeenCalled()
	})

	it("emails the driver's trip", async () => {
		const result = await emailTripDAL(data)
		expect(result._unsafeUnwrap()).toEqual({ sentTo: ['a@x.com'] })
		expect(mocks.getTripDb).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.sendTripEmail).toHaveBeenCalledWith(
			trip(),
			{ name: 'Pat', email: 'pat@x.com' },
			['a@x.com'],
			'UTC',
			[],
			null,
			[],
			'both',
		)
		expect(mocks.getTripSignatureDb).not.toHaveBeenCalled()
	})

	it("includes the driver's signature on a signed trip", async () => {
		mocks.getTripDb.mockResolvedValue(trip({ signed_at: new Date() }))
		mocks.getTripSignatureDb.mockResolvedValueOnce({
			bytes: Buffer.from('sig'),
			type: 'image/png',
		})
		await emailTripDAL(data)
		expect(mocks.getTripSignatureDb).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.sendTripEmail.mock.calls[0][5]).toEqual(Buffer.from('sig'))

		// Signed, but the signature can't be found.
		await emailTripDAL(data)
		expect(mocks.sendTripEmail.mock.calls[1][5]).toBeNull()
	})

	it("includes the trip's repairs and their signatures", async () => {
		const signed = repair()
		const unsigned = repair({
			id: 8,
			defect: 'Tires',
			has_signature: false,
		})
		mocks.listTripRepairsDb.mockResolvedValue([signed, unsigned])
		mocks.getRepairFileDb.mockResolvedValue({
			bytes: Buffer.from('png'),
			type: 'image/png',
			name: null,
		})
		await emailTripDAL(data)
		expect(mocks.listTripRepairsDb).toHaveBeenCalledWith(1, 'pat@x.com')
		expect(mocks.getRepairFileDb).toHaveBeenCalledTimes(1)
		expect(mocks.getRepairFileDb).toHaveBeenCalledWith(
			7,
			'pat@x.com',
			'signature',
		)
		expect(mocks.sendTripEmail.mock.calls[0][4]).toEqual([
			{ ...signed, signature: Buffer.from('png') },
			unsigned,
		])

		// The signature was deleted in the meantime.
		mocks.getRepairFileDb.mockResolvedValue(undefined)
		await emailTripDAL(data)
		expect(mocks.sendTripEmail.mock.calls[1][4][0].signature).toBeNull()
	})

	it('needs a signed-in driver on a plan with email', async () => {
		mocks.canEmailPretrips.mockResolvedValue(false)
		expect(await reason(emailTripDAL(data))).toMatch(/paid plan/)
		mocks.getDriver.mockResolvedValue(null)
		expect(await reason(emailTripDAL(data))).toBe('Must be logged in')
	})

	it('refuses bad input and a server without SES', async () => {
		expect(await reason(emailTripDAL({ ...data, recipients: '' }))).toBe(
			'Add an email address, or check “Email me a copy”',
		)
		expect(
			await reason(emailTripDAL({ ...data, timeZone: 'Mars/Base' })),
		).toBe('Unknown time zone')
		vi.stubEnv('SES_FROM_EMAIL', '')
		expect(await reason(emailTripDAL(data))).toMatch(/isn’t set up/)
	})

	it("sends a copy to the driver's own address from their session", async () => {
		const result = await emailTripDAL({ ...data, copyToMe: true })
		expect(result._unsafeUnwrap()).toEqual({
			sentTo: ['a@x.com', 'pat@x.com'],
		})
		expect(mocks.sendTripEmail.mock.calls[0][2]).toEqual([
			'a@x.com',
			'pat@x.com',
		])
		expect(mocks.reserveEmailSend).toHaveBeenCalledWith('pat@x.com', {
			tripId: 1,
			recipients: 2,
			kind: 'manual',
		})

		// Just the copy, with nobody else typed in.
		const mine = await emailTripDAL({
			...data,
			recipients: '',
			copyToMe: true,
		})
		expect(mine._unsafeUnwrap()).toEqual({ sentTo: ['pat@x.com'] })
	})

	it("can't email someone else's trip", async () => {
		mocks.getTripDb.mockResolvedValue(undefined)
		expect(await reason(emailTripDAL(data))).toBe('Trip not found')
	})

	it('reports a failed send, and frees its place in the log', async () => {
		mocks.sendTripEmail.mockRejectedValue(new Error('SES'))
		expect(await reason(emailTripDAL(data))).toMatch(/Could not send/)
		expect(mocks.releaseEmailSend).toHaveBeenCalledWith('pat@x.com', '41')
		expect(mocks.confirmEmailSend).not.toHaveBeenCalled()
	})

	it('logs the send, with its SES message id', async () => {
		await emailTripDAL({ ...data, recipients: 'a@x.com, b@x.com' })
		expect(mocks.reserveEmailSend).toHaveBeenCalledWith('pat@x.com', {
			tripId: 1,
			recipients: 2,
			kind: 'manual',
		})
		expect(mocks.confirmEmailSend).toHaveBeenCalledWith(
			'pat@x.com',
			'41',
			'msg-1',
		)
		expect(mocks.releaseEmailSend).not.toHaveBeenCalled()
	})

	it('sends nothing over the send limit, and says when to try again', async () => {
		mocks.reserveEmailSend.mockResolvedValue({
			ok: false,
			retryInSeconds: 2 * 3600,
		})
		expect(await reason(emailTripDAL(data))).toBe(
			'You’ve reached the limit for emailing pre-trips (60 addresses a day, 25 in 10 minutes; each address counts). You can send this one in about 2 hours.',
		)
		expect(mocks.sendTripEmail).not.toHaveBeenCalled()
		expect(mocks.confirmEmailSend).not.toHaveBeenCalled()
	})

	it("doesn't use up the limit on a trip that isn't found", async () => {
		mocks.getTripDb.mockResolvedValue(undefined)
		await emailTripDAL(data)
		expect(mocks.reserveEmailSend).not.toHaveBeenCalled()
	})
})

describe('prepareAutoEmailDAL', () => {
	it('emails a new trip to the saved recipients', async () => {
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		expect(mocks.sendTripEmail).toHaveBeenCalledWith(
			trip(),
			{ name: 'Pat', email: 'pat@x.com' },
			['a@x.com'],
			'UTC',
			[],
			null,
			[],
			'both',
		)
		expect(mocks.reserveEmailSend).toHaveBeenCalledWith('pat@x.com', {
			tripId: trip().tripid,
			recipients: 1,
			kind: 'auto',
		})
		expect(mocks.confirmEmailSend).toHaveBeenCalledWith(
			'pat@x.com',
			'41',
			'msg-1',
		)
	})

	it('logs a trip with no id without one', async () => {
		const send = await prepareAutoEmailDAL()
		await send?.(trip({ tripid: undefined }))
		expect(mocks.reserveEmailSend.mock.calls[0][1].tripId).toBeNull()
	})

	it('skips the email, quietly, over the send limit', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})
		mocks.reserveEmailSend.mockResolvedValue({
			ok: false,
			retryInSeconds: 60,
		})
		const send = await prepareAutoEmailDAL()
		await expect(send?.(trip())).resolves.toBeUndefined()
		expect(mocks.sendTripEmail).not.toHaveBeenCalled()
		expect(console.warn).toHaveBeenCalledWith(
			expect.stringMatching(/over the email send limit/),
		)
	})

	it('logs a failed send instead of throwing', async () => {
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			timeZone: null,
		})
		mocks.sendTripEmail.mockRejectedValue(new Error('SES'))
		const send = await prepareAutoEmailDAL()
		await expect(send?.(trip())).resolves.toBeUndefined()
		expect(mocks.sendTripEmail.mock.calls[0][3]).toBeUndefined()
		expect(console.error).toHaveBeenCalled()
		expect(mocks.releaseEmailSend).toHaveBeenCalledWith('pat@x.com', '41')
		expect(mocks.confirmEmailSend).not.toHaveBeenCalled()
	})

	it('does nothing when it is off, has no one to send to, or is not allowed', async () => {
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			autoSend: false,
		})
		await expect(prepareAutoEmailDAL()).resolves.toBeNull()
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			recipients: [],
		})
		await expect(prepareAutoEmailDAL()).resolves.toBeNull()
		mocks.canEmailPretrips.mockResolvedValue(false)
		await expect(prepareAutoEmailDAL()).resolves.toBeNull()
		vi.stubEnv('SES_FROM_EMAIL', '')
		await expect(prepareAutoEmailDAL()).resolves.toBeNull()
		vi.stubEnv('SES_FROM_EMAIL', 'trips@x.com')
		mocks.getDriver.mockResolvedValue(null)
		await expect(prepareAutoEmailDAL()).resolves.toBeNull()
	})
})

describe('prepareCallerAutoEmailDAL (trips started by AI apps)', () => {
	const caller = { email: 'pat@x.com', userId: 'user_1' }

	it("emails a new trip to the driver's own recipients, from the AI app", async () => {
		const email = await prepareCallerAutoEmailDAL(
			caller,
			{ kind: 'personal' },
			'Claude',
		)
		expect(email?.recipients).toBe(1)
		expect(mocks.planIncludesEmail).toHaveBeenCalledWith({
			userId: 'user_1',
		})
		expect(mocks.getEmailSettingsDb).toHaveBeenCalledWith('pat@x.com')
		await email?.send(trip())
		expect(mocks.sendTripEmail).toHaveBeenCalledWith(
			trip(),
			{ name: 'Pat', email: 'pat@x.com' },
			['a@x.com'],
			'UTC',
			[],
			null,
			[],
			'both',
		)
		expect(mocks.reserveEmailSend).toHaveBeenCalledWith('pat@x.com', {
			tripId: trip().tripid,
			recipients: 1,
			kind: 'auto',
		})
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			expect.objectContaining({ userId: 'user_1', email: 'pat@x.com' }),
			{
				action: 'email.sent',
				source: 'Claude',
				tripId: 1,
				details: { kind: 'auto', recipient_count: 1, send_id: '41' },
			},
		)
	})

	it("uses an organization's settings and plan in its space", async () => {
		mocks.getOrgEmailSettingsOrNone.mockResolvedValue({
			...settings,
			recipients: ['ops@acme.com', 'fleet@acme.com'],
		})
		const email = await prepareCallerAutoEmailDAL(
			caller,
			{ kind: 'org', orgId: 'org_1' },
			'Claude',
		)
		expect(email?.recipients).toBe(2)
		expect(mocks.getOrgEmailSettingsOrNone).toHaveBeenCalledWith('org_1')
		expect(mocks.planIncludesEmail).toHaveBeenCalledWith({ orgId: 'org_1' })
	})

	it('does nothing when it is off, has no one to send to, is not in the plan, or has no Clerk user', async () => {
		const prepare = (
			c: { email: string; userId?: string | null } = caller,
		) => prepareCallerAutoEmailDAL(c, { kind: 'personal' }, 'Claude')
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			autoSend: false,
		})
		await expect(prepare()).resolves.toBeNull()
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			recipients: [],
		})
		await expect(prepare()).resolves.toBeNull()
		expect(mocks.planIncludesEmail).not.toHaveBeenCalled()
		mocks.getEmailSettingsDb.mockResolvedValue(settings)
		mocks.planIncludesEmail.mockResolvedValue(false)
		await expect(prepare()).resolves.toBeNull()
		mocks.planIncludesEmail.mockResolvedValue(true)
		await expect(prepare({ email: 'pat@x.com' })).resolves.toBeNull()
		await expect(
			prepare({ email: 'pat@x.com', userId: null }),
		).resolves.toBeNull()
		vi.stubEnv('SES_FROM_EMAIL', '')
		await expect(prepare()).resolves.toBeNull()
		expect(mocks.getDriverById).not.toHaveBeenCalled()
	})
})

describe('recording the Clerk user on writes', () => {
	it('stamps saved email settings', async () => {
		await saveEmailSettingsDAL({ recipients: 'a@x.com', autoSend: true })
		expect(mocks.recordOwner).toHaveBeenCalledWith(pat, {
			table: 'email_settings',
		})
	})

	it('stamps nothing when the settings were not saved', async () => {
		mocks.saveEmailSettingsDb.mockRejectedValue(new Error('down'))
		await saveEmailSettingsDAL({ recipients: 'a@x.com', autoSend: true })
		expect(mocks.recordOwner).not.toHaveBeenCalled()
	})

	it('stamps the logged send of an emailed trip', async () => {
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		expect(mocks.recordOwner).toHaveBeenCalledWith(pat, {
			table: 'email_send',
			sendId: '41',
		})
	})

	it('stamps the logged send of an auto-emailed trip', async () => {
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		expect(mocks.recordOwner).toHaveBeenCalledWith(pat, {
			table: 'email_send',
			sendId: '41',
		})
	})

	it('has nothing to stamp when the send log could not be used', async () => {
		mocks.reserveEmailSend.mockResolvedValue({ ok: true, id: null })
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		expect(mocks.sendTripEmail).toHaveBeenCalledTimes(2)
		expect(mocks.recordOwner).not.toHaveBeenCalled()
	})

	it('stamps nothing for a send that failed', async () => {
		mocks.sendTripEmail.mockRejectedValue(new Error('SES down'))
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		expect(mocks.releaseEmailSend).toHaveBeenCalledWith('pat@x.com', '41')
		expect(mocks.recordOwner).not.toHaveBeenCalled()
	})
})

describe('the audit trail', () => {
	it('records saved email settings: how many recipients, not who', async () => {
		await saveEmailSettingsDAL({
			recipients: 'a@x.com, b@x.com',
			autoSend: true,
			timeZone: 'America/Toronto',
		})
		expect(mocks.recordEvents).toHaveBeenCalledWith(pat, {
			action: 'email.settings_saved',
			source: 'web',
			details: {
				recipient_count: 2,
				auto_send: true,
				time_zone: 'America/Toronto',
				defect_photos: 'both',
			},
		})
		expect(JSON.stringify(mocks.recordEvents.mock.calls)).not.toContain(
			'a@x.com',
		)
	})

	it('records nothing when the settings were refused or not saved', async () => {
		await saveEmailSettingsDAL({ recipients: 'nope', autoSend: true })
		mocks.saveEmailSettingsDb.mockRejectedValue(new Error('down'))
		await saveEmailSettingsDAL({ recipients: 'a@x.com', autoSend: true })
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})

	it('records an emailed trip, with the send log row', async () => {
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com, b@x.com' })
		expect(mocks.recordEvents).toHaveBeenCalledWith(pat, {
			action: 'email.sent',
			source: 'web',
			tripId: 1,
			details: { kind: 'manual', recipient_count: 2, send_id: '41' },
		})
		expect(JSON.stringify(mocks.recordEvents.mock.calls)).not.toContain(
			'a@x.com',
		)
	})

	it('records an auto-emailed trip', async () => {
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		expect(mocks.recordEvents).toHaveBeenCalledWith(pat, {
			action: 'email.sent',
			source: 'web',
			tripId: 1,
			details: { kind: 'auto', recipient_count: 1, send_id: '41' },
		})
	})

	it('records a send the send log could not keep', async () => {
		mocks.reserveEmailSend.mockResolvedValue({ ok: true, id: null })
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		expect(mocks.recordEvents).toHaveBeenCalledWith(
			pat,
			expect.objectContaining({
				action: 'email.sent',
				details: { kind: 'manual', recipient_count: 1, send_id: null },
			}),
		)
	})

	it('records nothing for a send that failed or was over the limit', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})
		mocks.sendTripEmail.mockRejectedValue(new Error('SES down'))
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		mocks.reserveEmailSend.mockResolvedValue({
			ok: false,
			retryInSeconds: 60,
		})
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		await send?.(trip())
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})
})

describe("in an organization's space", () => {
	const orgSettings = {
		recipients: ['dispatch@org.com'],
		autoSend: true,
		timeZone: 'America/Edmonton',
		defectPhotos: 'both' as const,
	}
	const member = { kind: 'org', orgId: 'org_1', isAdmin: false }
	const admin = { kind: 'org', orgId: 'org_1', isAdmin: true }
	const data = { recipients: 'dispatch@org.com', autoSend: true }

	beforeEach(() => {
		mocks.getOrgEmailSettingsOrNone.mockResolvedValue(orgSettings)
		mocks.saveOrgEmailSettingsDb.mockImplementation(async (_o, _d, s) => s)
	})

	it("reads the organization's settings; only an admin may edit them", async () => {
		mocks.getSpace.mockReturnValue(member)
		await expect(getEmailAccessDAL()).resolves.toEqual({
			allowed: true,
			space: 'org',
			canEdit: false,
			settings: orgSettings,
			driverEmail: 'pat@x.com',
		})
		expect(mocks.getOrgEmailSettingsOrNone).toHaveBeenCalledWith('org_1')
		expect(mocks.getEmailSettingsDb).not.toHaveBeenCalled()
		mocks.getSpace.mockReturnValue(admin)
		expect((await getEmailAccessDAL()).canEdit).toBe(true)
	})

	it("refuses a member who isn't an admin, saving nothing", async () => {
		mocks.getSpace.mockReturnValue(member)
		expect(await reason(saveEmailSettingsDAL(data))).toBe(
			'Only an admin of your organization can change its email settings.',
		)
		expect(mocks.saveOrgEmailSettingsDb).not.toHaveBeenCalled()
		expect(mocks.saveEmailSettingsDb).not.toHaveBeenCalled()
		expect(mocks.recordEvents).not.toHaveBeenCalled()
	})

	it("an admin saves the organization's settings, recorded with it", async () => {
		mocks.getSpace.mockReturnValue(admin)
		const result = await saveEmailSettingsDAL(data)
		expect(result._unsafeUnwrap()).toEqual({
			recipients: ['dispatch@org.com'],
			autoSend: true,
			timeZone: null,
			defectPhotos: 'both',
		})
		expect(mocks.saveOrgEmailSettingsDb).toHaveBeenCalledWith(
			'org_1',
			pat,
			{
				recipients: ['dispatch@org.com'],
				autoSend: true,
				timeZone: null,
				defectPhotos: 'both',
			},
		)
		expect(mocks.saveEmailSettingsDb).not.toHaveBeenCalled()
		// The driver's own settings row isn't touched, so nothing to stamp.
		expect(mocks.recordOwner).not.toHaveBeenCalled()
		expect(mocks.recordEvents).toHaveBeenCalledWith(pat, {
			action: 'email.settings_saved',
			source: 'web',
			details: {
				recipient_count: 1,
				auto_send: true,
				time_zone: null,
				defect_photos: 'both',
				org_id: 'org_1',
			},
		})
	})

	it("an admin still needs the organization's plan", async () => {
		mocks.getSpace.mockReturnValue(admin)
		mocks.canEmailPretrips.mockResolvedValue(false)
		expect(await reason(saveEmailSettingsDAL(data))).toMatch(/paid plan/)
		expect(mocks.saveOrgEmailSettingsDb).not.toHaveBeenCalled()
	})

	it("auto-emails any member's new trip to the organization's recipients", async () => {
		mocks.getSpace.mockReturnValue(member)
		const send = await prepareAutoEmailDAL()
		await send?.(trip())
		expect(mocks.sendTripEmail).toHaveBeenCalledWith(
			trip(),
			{ name: 'Pat', email: 'pat@x.com' },
			['dispatch@org.com'],
			'America/Edmonton',
			[],
			null,
			[],
			'both',
		)
		// Send limits stay the driver's own.
		expect(mocks.reserveEmailSend.mock.calls[0][0]).toBe('pat@x.com')
	})
})

describe('defect photos', () => {
	const photo = {
		id: 5,
		trip_id: 1,
		defect: 'Tires',
		bytes: Buffer.from('jpg'),
	}

	beforeEach(() => {
		mocks.getTripDb.mockResolvedValue(trip())
		mocks.listTripRepairsDb.mockResolvedValue([])
		mocks.reserveEmailSend.mockResolvedValue({ ok: true, id: 'send_1' })
		mocks.sendTripEmail.mockResolvedValue('msg_1')
		mocks.loadTripPhotos.mockResolvedValue([photo])
	})

	it("go where the space's setting says, when the send doesn't choose", async () => {
		mocks.getEmailSettingsDb.mockResolvedValue({
			...settings,
			defectPhotos: 'pdf',
		})
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		const call = mocks.sendTripEmail.mock.calls[0]
		expect(call[6]).toEqual([photo])
		expect(call[7]).toBe('pdf')
		expect(mocks.loadTripPhotos).toHaveBeenCalledWith(1, 'pat@x.com')
	})

	it('go where the send chooses', async () => {
		await emailTripDAL({
			tripId: 1,
			recipients: 'a@x.com',
			defectPhotos: 'email',
		})
		expect(mocks.sendTripEmail.mock.calls[0][7]).toBe('email')
		expect(mocks.getEmailSettingsDb).not.toHaveBeenCalled()
	})

	it("aren't read at all when left out", async () => {
		await emailTripDAL({
			tripId: 1,
			recipients: 'a@x.com',
			defectPhotos: 'none',
		})
		expect(mocks.loadTripPhotos).not.toHaveBeenCalled()
		expect(mocks.sendTripEmail.mock.calls[0][6]).toEqual([])
	})

	it('go in both without a space to read the setting from', async () => {
		mocks.getSpace.mockReturnValue(null)
		await emailTripDAL({ tripId: 1, recipients: 'a@x.com' })
		expect(mocks.sendTripEmail.mock.calls[0][7]).toBe('both')
		expect(mocks.getEmailSettingsDb).not.toHaveBeenCalled()
	})

	it('refuses an unknown choice', async () => {
		const result = await emailTripDAL({
			tripId: 1,
			recipients: 'a@x.com',
			// biome-ignore lint/suspicious/noExplicitAny: a bad value from a client
			defectPhotos: 'sideways' as any,
		})
		expect(result.isErr()).toBe(true)
		expect(mocks.sendTripEmail).not.toHaveBeenCalled()
	})

	it('are saved as a setting', async () => {
		await saveEmailSettingsDAL({
			recipients: 'a@x.com',
			autoSend: true,
			defectPhotos: 'none',
		})
		expect(mocks.saveEmailSettingsDb).toHaveBeenCalledWith(
			'pat@x.com',
			expect.objectContaining({ defectPhotos: 'none' }),
		)
	})
})
