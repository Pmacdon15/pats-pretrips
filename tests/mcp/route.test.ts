// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { trip } from '../helpers/fixtures'

/*
 * The MCP endpoint over HTTP, the way an AI app calls it: JSON-RPC posted to
 * /api/mcp with a bearer token, answered as a server-sent event (or as plain
 * JSON for a client that only accepts JSON). The database is mocked; the
 * MCP handler, auth edge and tools are real.
 */

const mocks = vi.hoisted(() => ({
	verify: vi.fn(),
	getUser: vi.fn(),
	createTripDb: vi.fn(),
	getLatestTripDb: vi.fn(),
	getLatestTripForPlateDb: vi.fn(),
	getTripDb: vi.fn(),
	listTripsDb: vi.fn(),
	updateTripDb: vi.fn(),
	revalidateTag: vi.fn(),
	countHitDb: vi.fn(),
	getAiSigningAllowedDb: vi.fn(),
	vehicle: {
		id: 3,
		name: 'Unit 42',
		make: 'Volvo',
		model: 'VNL',
		truck_plate: 'TRK1',
		trailer_plate_a: null,
		trailer_plate_b: null,
		created_at: '2026-11-01T00:00:00.000Z',
		updated_at: '2026-11-01T00:00:00.000Z',
	},
}))
vi.mock('@clerk/nextjs/server', () => ({
	clerkClient: async () => ({
		idPOAuthAccessToken: { verify: mocks.verify },
		users: {
			getUser: mocks.getUser,
			getOrganizationMembershipList: vi.fn(async () => ({ data: [] })),
		},
	}),
}))
vi.mock('@/lib/db/rate-limits', () => ({ countHitDb: mocks.countHitDb }))
vi.mock('@/lib/db/trips', () => ({
	createTripDb: mocks.createTripDb,
	getLatestTripDb: mocks.getLatestTripDb,
	getLatestTripForPlateDb: mocks.getLatestTripForPlateDb,
	getTripDb: mocks.getTripDb,
	listTripsDb: mocks.listTripsDb,
	updateTripDb: mocks.updateTripDb,
}))
vi.mock('@/lib/db/repairs', () => ({
	listTripRepairsDb: vi.fn(async () => []),
	listDriverRepairsDb: vi.fn(async () => []),
	listTripsWithDefectsDb: vi.fn(async () => []),
	createRepairDb: vi.fn(),
	deleteRepairDb: vi.fn(async () => undefined),
}))
vi.mock('@/lib/db/photos', () => ({
	listTripPhotosDb: vi.fn(async () => []),
	getPhotoDb: vi.fn(async () => undefined),
	countTripPhotosDb: vi.fn(async () => 0),
}))
vi.mock('@/lib/db/signatures', () => ({
	getSavedSignatureDb: vi.fn(async () => ({
		bytes: Buffer.from('png'),
		type: 'image/png',
		updatedAt: '2026-11-01T00:00:00.000Z',
	})),
	getAiSigningAllowedDb: mocks.getAiSigningAllowedDb,
	saveSignatureDb: vi.fn(),
	signTripDb: vi.fn(),
}))
vi.mock('@/lib/db/vehicles', async (original) => ({
	...(await original<typeof import('@/lib/db/vehicles')>()),
	listVehiclesOrNone: vi.fn(async () => [mocks.vehicle]),
	getVehicleDb: vi.fn(async () => mocks.vehicle),
	createVehicleDb: vi.fn(async () => mocks.vehicle),
	updateVehicleDb: vi.fn(async () => ({
		vehicle: mocks.vehicle,
		before: mocks.vehicle,
	})),
	deleteVehicleDb: vi.fn(async () => mocks.vehicle),
}))
const TRAILER = {
	id: 3,
	name: null,
	plate: 'TRL 1',
	created_at: '2026-11-01T00:00:00.000Z',
	updated_at: '2026-11-01T00:00:00.000Z',
}
vi.mock('@/lib/db/trailers', async (original) => ({
	...(await original<typeof import('@/lib/db/trailers')>()),
	listTrailersOrNone: vi.fn(async () => [TRAILER]),
	createTrailerDb: vi.fn(async () => TRAILER),
	updateTrailerDb: vi.fn(async () => ({
		trailer: { ...TRAILER, name: 'Van' },
		before: TRAILER,
	})),
	deleteTrailerDb: vi.fn(async () => TRAILER),
}))
vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }))

import { DELETE, GET, OPTIONS, POST } from '@/app/api/mcp/route'
import { resetRateLimiter } from '@/lib/rate-limit'
import { ALLOWED_HEADERS, messagesFromEventStream } from '@/mcp/http'

const URL_ = 'https://patspretrips.ca/api/mcp'
const METADATA_URL =
	'https://patspretrips.ca/.well-known/oauth-protected-resource/api/mcp'
const SCOPES = 'profile email offline_access'
const KEY = 'oat_good'
/** Shaped like the personal API keys the server used to accept. */
const OLD_API_KEY = `ppt_${'a'.repeat(43)}`

beforeEach(() => {
	resetRateLimiter()
	mocks.countHitDb.mockResolvedValue({ hits: 1, retryAfter: 60 })
	mocks.getAiSigningAllowedDb.mockResolvedValue(true)
	mocks.verify.mockResolvedValue({
		clientId: 'claude',
		subject: 'user_1',
		scopes: ['profile', 'email', 'offline_access'],
		revoked: false,
		expired: false,
		expiration: null,
	})
	mocks.getUser.mockResolvedValue({
		primaryEmailAddress: { emailAddress: 'pat@x.com' },
	})
	vi.spyOn(console, 'info').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})

function post(
	headers: Record<string, string>,
	body: unknown,
	accept = 'application/json, text/event-stream',
) {
	return POST(
		new Request(URL_, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept,
				'mcp-protocol-version': '2025-06-18',
				...headers,
			},
			body: JSON.stringify(body),
		}),
	)
}

async function rpc(
	token: string | null,
	method: string,
	params: unknown = {},
	{ scheme = 'Bearer', accept }: { scheme?: string; accept?: string } = {},
) {
	const res = await post(
		token ? { authorization: `${scheme} ${token}` } : {},
		{ jsonrpc: '2.0', id: 1, method, params },
		accept,
	)
	const text = await res.text()
	const isStream = res.headers
		.get('content-type')
		?.startsWith('text/event-stream')
	const body = text
		? isStream
			? (messagesFromEventStream(text)[0] as Record<string, unknown>)
			: JSON.parse(text)
		: null
	return {
		status: res.status,
		headers: res.headers,
		challenge: res.headers.get('www-authenticate'),
		body,
	}
}

const initialize = (token: string | null, scheme?: string) =>
	rpc(
		token,
		'initialize',
		{
			protocolVersion: '2025-06-18',
			capabilities: {},
			clientInfo: { name: 'test-client', version: '1.0.0' },
		},
		{ scheme },
	)

const callTool = (name: string, args: unknown) =>
	rpc(KEY, 'tools/call', { name, arguments: args })

describe('MCP endpoint auth', () => {
	it("answers 401 with a challenge pointing to the endpoint's metadata when there's no token", async () => {
		const res = await initialize(null)
		expect(res.status).toBe(401)
		expect(res.challenge).toBe(
			`Bearer resource_metadata="${METADATA_URL}", scope="${SCOPES}"`,
		)
		expect(res.headers.get('access-control-allow-origin')).toBe('*')
		expect(res.headers.get('access-control-expose-headers')).toContain(
			'WWW-Authenticate',
		)
	})

	it('challenges GET and DELETE the same way', async () => {
		for (const handler of [GET, DELETE]) {
			const res = await handler(new Request(URL_))
			expect(res.status).toBe(401)
			expect(res.headers.get('www-authenticate')).toContain(METADATA_URL)
		}
	})

	it('marks a rejected token invalid_token, so the client signs in again', async () => {
		mocks.verify.mockRejectedValue(new Error('invalid'))
		const res = await initialize(KEY)
		expect(res.status).toBe(401)
		expect(res.challenge).toContain('error="invalid_token"')
		expect(res.challenge).toContain(`resource_metadata="${METADATA_URL}"`)
		expect(res.body).toEqual({
			error: 'invalid_token',
			error_description: 'The access token is invalid or has expired.',
		})
	})

	it('refuses when verifying the token throws', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.getUser.mockRejectedValue(
			new Error('clerk down for driver@example.com'),
		)
		const res = await initialize(KEY)
		expect(res.status).toBe(401)
		expect(res.challenge).toContain('invalid_token')
		// Logged as scrubbed text, never the error object itself.
		const [, detail] = logged.mock.calls.find(
			([message]) => message === "MCP: couldn't verify the access token",
		) as [string, unknown]
		expect(detail).toEqual(expect.stringContaining('clerk down'))
		expect(detail).not.toContain('driver@example.com')
	})

	it('refuses a personal API key like any bad token, without a database or Clerk call', async () => {
		const res = await initialize(OLD_API_KEY)
		expect(res.status).toBe(401)
		expect(res.challenge).toContain('error="invalid_token"')
		expect(res.body).toEqual({
			error: 'invalid_token',
			error_description: 'The access token is invalid or has expired.',
		})
		expect(mocks.verify).not.toHaveBeenCalled()
		expect(mocks.getUser).not.toHaveBeenCalled()
		expect(mocks.createTripDb).not.toHaveBeenCalled()
		expect(mocks.listTripsDb).not.toHaveBeenCalled()
		// The only database call is the failed sign-in it counts toward.
		expect(mocks.countHitDb).toHaveBeenCalledTimes(1)
		expect(mocks.countHitDb.mock.calls[0][0]).toContain(
			'mcp-auth-failures:',
		)
		expect(console.warn).toHaveBeenCalledWith(
			'MCP: refused a personal API key: API keys are no longer accepted, only OAuth sign-in',
		)
		expect(
			vi.mocked(console.warn).mock.calls.flat().join(' '),
		).not.toContain('aaaa')
	})

	it('names the canonical domain in production, even on a deployment host', async () => {
		vi.stubEnv('VERCEL_ENV', 'production')
		vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'https://patspretrips.ca/')
		const res = await POST(
			new Request('https://pretrips-abc.vercel.app/api/mcp', {
				method: 'POST',
				headers: { 'user-agent': 'Google-Gemini/1.0' },
				body: '{}',
			}),
		)
		expect(res.headers.get('www-authenticate')).toContain(METADATA_URL)
	})

	it('answers the CORS preflight with a fixed header list, never echoing requested headers', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const res = await OPTIONS(
			new Request(URL_, {
				method: 'OPTIONS',
				headers: {
					origin: 'https://example.org',
					'access-control-request-method': 'POST',
					'access-control-request-headers':
						'authorization, content-type, mcp-protocol-version, x-route-custom',
				},
			}),
		)
		expect(res.status).toBe(204)
		const allowed = res.headers.get('access-control-allow-headers')
		expect(allowed).toBe(ALLOWED_HEADERS)
		expect(allowed).not.toContain('x-route-custom')
		expect(res.headers.get('access-control-allow-origin')).toBe('*')
		expect(res.headers.get('access-control-allow-credentials')).toBeNull()
		expect(res.headers.get('vary')).toBeNull()
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining('"x-route-custom" header'),
		)
		const plain = await OPTIONS(new Request(URL_, { method: 'OPTIONS' }))
		expect(plain.headers.get('access-control-allow-headers')).toBe(
			ALLOWED_HEADERS,
		)
	})

	it('never allows credentials on the 401 challenge, and exposes WWW-Authenticate', async () => {
		const res = await POST(
			new Request(URL_, {
				method: 'POST',
				headers: { origin: 'https://example.org' },
				body: '{}',
			}),
		)
		expect(res.status).toBe(401)
		expect(res.headers.get('access-control-allow-origin')).toBe('*')
		expect(res.headers.get('access-control-allow-credentials')).toBeNull()
		expect(res.headers.get('access-control-expose-headers')).toContain(
			'WWW-Authenticate',
		)
	})

	it('accepts the bearer scheme in any letter case', async () => {
		const res = await initialize(KEY, 'bearer')
		expect(res.status).toBe(200)
		expect(res.body?.result).toMatchObject({
			serverInfo: { name: 'pats-pretrips' },
			instructions: expect.stringContaining('odometer'),
		})
	})

	it('answers plain JSON to clients that only accept JSON', async () => {
		const res = await rpc(
			KEY,
			'tools/list',
			{},
			{ accept: 'application/json' },
		)
		expect(res.headers.get('content-type')).toBe('application/json')
		expect(
			res.body.result.tools.map((t: { name: string }) => t.name),
		).toEqual([
			'list_defect_categories',
			'get_trip_defaults',
			'start_trip',
			'update_trip',
			'list_trips',
			'get_trip',
			'list_defects',
			'mark_defect_repaired',
			'undo_defect_repair',
			'add_defect_photos',
			'get_defect_photos',
			'delete_defect_photo',
			'list_vehicles',
			'add_vehicle',
			'update_vehicle',
			'delete_vehicle',
			'list_organizations',
			'list_trailers',
			'add_trailer',
			'update_trailer',
			'delete_trailer',
		])
	})

	it('answers 202 with no body for a notification from a JSON-only client', async () => {
		const res = await post(
			{ authorization: `Bearer ${KEY}` },
			{ jsonrpc: '2.0', method: 'notifications/initialized' },
			'application/json',
		)
		expect(res.status).toBe(202)
		expect(await res.text()).toBe('')
	})

	it('refuses an expired token', async () => {
		const { mcpRoute } = await import('@/mcp/http')
		const route = mcpRoute(
			async () => new Response('never'),
			async () => ({
				token: 't',
				clientId: 'c',
				scopes: [],
				expiresAt: 1,
			}),
		)
		const res = await route(
			new Request(URL_, { headers: { authorization: 'Bearer t' } }),
		)
		expect(res.status).toBe(401)
		expect(res.headers.get('www-authenticate')).toContain('has expired')
	})
})

describe('trips card', () => {
	it('links the trip, defect and vehicle tools to the card and serves it', async () => {
		const tools = (await rpc(KEY, 'tools/list')).body.result
			.tools as Array<{
			name: string
			_meta?: { ui?: { resourceUri?: string } }
		}>
		const uri = 'ui://pats-pretrips/trips-card.html'
		for (const name of [
			'list_trips',
			'get_trip',
			'start_trip',
			'update_trip',
			'list_defects',
			'list_vehicles',
			'add_vehicle',
			'update_vehicle',
			'delete_vehicle',
		]) {
			expect(
				tools.find((t) => t.name === name)?._meta?.ui?.resourceUri,
			).toBe(uri)
		}
		const listed = await rpc(KEY, 'resources/list')
		expect(listed.body.result.resources).toEqual([
			expect.objectContaining({
				uri,
				mimeType: 'text/html;profile=mcp-app',
			}),
		])
		const read = await rpc(KEY, 'resources/read', { uri })
		expect(read.body.result.contents[0]).toMatchObject({
			uri,
			mimeType: 'text/html;profile=mcp-app',
			text: expect.stringContaining('ui/initialize'),
		})
	})
})

describe('tool schemas', () => {
	it('advertises only keywords every client accepts', async () => {
		const res = await rpc(KEY, 'tools/list')
		const json = JSON.stringify(res.body.result.tools)
		for (const keyword of [
			'$schema',
			'additionalProperties',
			'exclusiveMinimum',
			'"const"',
		]) {
			expect(json).not.toContain(keyword)
		}
	})
})

describe('tools over HTTP', () => {
	it("starts an unsigned trip when the driver hasn't allowed AI signing", async () => {
		mocks.getAiSigningAllowedDb.mockResolvedValue(false)
		mocks.getLatestTripForPlateDb.mockResolvedValue(undefined)
		mocks.createTripDb.mockResolvedValue(
			trip({ tripid: 9, date: new Date(), defects: '' }),
		)
		const res = await callTool('start_trip', {
			odometer: 482317,
			make: 'Freightliner',
			model: 'Cascadia',
			carrier: 'Acme',
			carrier_address: '1 Main St',
			inspection_address: '455 Yard Ave',
			remarks: 'No defects found',
			sign: true,
		})
		expect(res.body.result.isError).toBeUndefined()
		expect(res.body.result.content[0].text).toContain(
			"the driver hasn't allowed AI apps to sign for them",
		)
		expect(mocks.createTripDb).toHaveBeenCalledWith(
			expect.anything(),
			'pat@x.com',
			null,
			null,
		)
	})

	it('starts a trip for the driver who owns the key', async () => {
		mocks.getLatestTripForPlateDb.mockResolvedValue(undefined)
		mocks.createTripDb.mockResolvedValue(
			trip({ tripid: 9, date: new Date(), defects: '' }),
		)
		const res = await callTool('start_trip', {
			odometer: 482317,
			truck_plate: 'ABC 1234',
			make: 'Freightliner',
			model: 'Cascadia',
			carrier: 'Acme',
			carrier_address: '1 Main St',
			inspection_address: '455 Yard Ave',
			remarks: 'No defects found',
		})
		expect(res.body.result.isError).toBeUndefined()
		expect(res.body.result.content[0].text).toContain('Started trip 9')
		expect(res.body.result.content[0].text).toContain(
			"Signed with the driver's saved signature.",
		)
		expect(mocks.createTripDb).toHaveBeenCalledWith(
			expect.objectContaining({
				odometer: 482317,
				truckPlate: 'ABC 1234',
			}),
			'pat@x.com',
			expect.objectContaining({ type: 'image/png' }),
			null,
		)
		expect(mocks.revalidateTag.mock.calls).toEqual([
			['trips:pat@x.com', { expire: 0 }],
			['vehicles:pat@x.com', { expire: 0 }],
			['trailers:pat@x.com', { expire: 0 }],
		])
	})

	it('reads without clearing caches', async () => {
		mocks.listTripsDb.mockResolvedValue({ trips: [], hasMore: false })
		const res = await callTool('list_trips', {})
		expect(res.body.result.content[0].text).toBe(
			'No trips in the last 24 hours in the personal space.',
		)
		expect(mocks.revalidateTag).not.toHaveBeenCalled()
	})

	it.each([
		['list_defect_categories', {}],
		['get_trip_defaults', {}],
		['get_trip', { trip_id: 1 }],
		['update_trip', { trip_id: 1, odometer: 5 }],
		['list_defects', {}],
		[
			'mark_defect_repaired',
			{ trip_id: 1, defect: 'Cab', mechanic_name: 'Sam' },
		],
		['undo_defect_repair', { repair_id: 1 }],
		[
			'add_defect_photos',
			{ trip_id: 1, photos: [{ image_base64: 'AAAAAAAA' }] },
		],
		['get_defect_photos', { trip_id: 1 }],
		['delete_defect_photo', { photo_id: 1 }],
		['list_vehicles', {}],
		['add_vehicle', { make: 'Volvo', model: 'VNL' }],
		['update_vehicle', { vehicle_id: 3, name: 'Unit 7' }],
		['delete_vehicle', { vehicle_id: 3 }],
		['list_organizations', {}],
		['list_trailers', {}],
		['add_trailer', { plate: 'TRL 1' }],
		['update_trailer', { trailer_id: 3, name: 'Van' }],
		['delete_trailer', { trailer_id: 3 }],
	])('serves %s', async (name, args) => {
		mocks.getLatestTripDb.mockResolvedValue(undefined)
		mocks.getTripDb.mockResolvedValue(undefined)
		const res = await callTool(name, args)
		expect(res.body.result.content[0].type).toBe('text')
	})

	it('turns bad input into a readable tool error', async () => {
		const res = await callTool('get_trip', { trip_id: -1 })
		expect(res.body.result.isError).toBe(true)
		expect(JSON.stringify(res.body.result)).toMatch(/trip_id/)
	})

	it('counts tool calls per driver, and repair uploads on their own', async () => {
		await callTool('list_defects', {})
		expect(mocks.countHitDb.mock.calls).toEqual([
			['mcp-tools:pat@x.com', 300],
		])
		mocks.countHitDb.mockClear()
		await callTool('mark_defect_repaired', {
			trip_id: 1,
			defect: 'Cab',
			mechanic_name: 'Sam',
		})
		expect(mocks.countHitDb.mock.calls).toEqual([
			['mcp-tools:pat@x.com', 300],
			['repair-uploads:pat@x.com', 3600],
		])
	})

	it('answers a tool error once the driver is over the limit', async () => {
		mocks.countHitDb.mockResolvedValue({ hits: 10_000, retryAfter: 90 })
		const res = await callTool('list_trips', {})
		expect(res.status).toBe(200)
		expect(res.body.result.isError).toBe(true)
		expect(res.body.result.content[0].text).toContain('Too many requests')
		expect(mocks.listTripsDb).not.toHaveBeenCalled()
	})

	it('keeps serving tools when the rate limit table is missing', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		mocks.countHitDb.mockRejectedValue(
			Object.assign(new Error('relation does not exist'), {
				code: '42P01',
			}),
		)
		mocks.listTripsDb.mockResolvedValue({ trips: [], hasMore: false })
		const res = await callTool('list_trips', {})
		expect(res.body.result.content[0].text).not.toContain('Too many')
		expect(mocks.listTripsDb).toHaveBeenCalled()
	})
})

describe('failed sign-ins over HTTP', () => {
	it('answers 429 with Retry-After and CORS once an IP is over the limit, and stops checking tokens', async () => {
		mocks.verify.mockRejectedValue(new Error('invalid'))
		mocks.countHitDb.mockResolvedValue({ hits: 31, retryAfter: 120 })
		const first = await initialize(KEY)
		expect(first.status).toBe(429)
		expect(first.headers.get('retry-after')).toBe('120')
		expect(first.headers.get('access-control-allow-origin')).toBe('*')
		expect(first.headers.get('access-control-allow-credentials')).toBeNull()
		expect(first.body.error).toBe('rate_limited')
		mocks.verify.mockClear()
		const second = await initialize(KEY)
		expect(second.status).toBe(429)
		expect(mocks.verify).not.toHaveBeenCalled()
	})

	it('counts personal API keys as failed sign-ins toward the same limit', async () => {
		mocks.countHitDb.mockResolvedValue({ hits: 31, retryAfter: 120 })
		const res = await initialize(OLD_API_KEY)
		expect(res.status).toBe(429)
		expect(res.headers.get('retry-after')).toBe('120')
	})
})
