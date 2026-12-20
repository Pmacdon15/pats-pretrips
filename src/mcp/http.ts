import type { AuthInfo } from '@modelcontextprotocol/server'
import { getPublicOrigin } from 'mcp-handler'
import { errorForLog } from '@/lib/log'
import { peekRateLimit, rateLimit } from '@/lib/rate-limit'
import { MCP_AUTH_FAILURES } from '@/lib/rate-limit/limits'
import { MCP_SCOPES } from '@/mcp/oauth-config'

/*
 * The HTTP edge of the MCP server, written to the MCP and OAuth specs rather
 * than to one AI app's habits, so Claude, ChatGPT, Gemini, Muse and any other
 * client connect the same way:
 *
 * - Bearer auth (RFC 6750): the scheme is case-insensitive, a missing token
 *   gets a plain challenge, a rejected one `error="invalid_token"`, and both
 *   point at the protected resource metadata (RFC 9728) for this endpoint.
 * - CORS on every response, including the 401 and the OPTIONS preflight, with
 *   `WWW-Authenticate` and `Mcp-Session-Id` exposed, for browser-based clients
 *   (any origin, a fixed list of request headers, never credentials).
 * - Streamable HTTP for clients that only accept `application/json`: the
 *   server is stateless, so every exchange ends with its response and can be
 *   answered as a plain JSON body instead of a one-shot event stream.
 */

export const MCP_PATH = '/api/mcp'
export const PROTECTED_RESOURCE_METADATA_PATH =
	'/.well-known/oauth-protected-resource'

/**
 * The origin MCP clients connect to. In production that's always the
 * project's production domain (patspretrips.ca), even when the request came
 * in on a per-deployment *.vercel.app host, so the `resource` an
 * authorization server binds tokens to never changes between deployments.
 * Previews and local runs answer with the host that was used, so a client
 * pointed at a preview sees metadata that matches the URL it was given.
 */
export function publicOrigin(req: Request) {
	const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
	if (process.env.VERCEL_ENV === 'production' && productionHost) {
		return `https://${productionHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
	}
	return getPublicOrigin(req)
}

/** The canonical URL of the MCP server, as clients connect to it. */
export function mcpResourceUrl(req: Request) {
	return `${publicOrigin(req)}${MCP_PATH}`
}

/** Where this endpoint's protected resource metadata lives (RFC 9728 §3.1). */
export function resourceMetadataUrl(req: Request) {
	return `${publicOrigin(req)}${PROTECTED_RESOURCE_METADATA_PATH}${MCP_PATH}`
}

/*
 * CORS for /api/mcp and the /.well-known discovery documents.
 *
 * `Access-Control-Allow-Origin: *` is deliberate. Browser-based MCP clients
 * run on origins we can't list in advance, and the MCP authorization spec
 * has them read the 401 challenge, the discovery documents and the endpoint
 * cross-origin. It's safe because auth is a bearer token in the
 * Authorization header, never a cookie, and no response here ever sends
 * `Access-Control-Allow-Credentials` (browsers refuse credentials with a
 * wildcard origin anyway): a page can only call the endpoint with a token it
 * already holds, which it could use from anywhere.
 *
 * The request headers allowed cross-origin are a fixed list, the same answer
 * for every preflight, rather than an echo of whatever the browser asks for.
 */

/**
 * The request headers a browser-based client may send. To allow another one,
 * add its name here (any letter case) with a note on who sends it. A
 * preflight asking for a header that isn't listed is logged once per header
 * name ("CORS: ... isn't allowed"), which is the hint to add it.
 */
export const ALLOWED_REQUEST_HEADERS = [
	// MCP Streamable HTTP, protocol 2025-03-26 to 2025-11-25.
	'Authorization',
	'Content-Type',
	'Accept',
	'Mcp-Session-Id',
	'Mcp-Protocol-Version',
	'Last-Event-ID',
	// Standard request headers of newer MCP revisions (SEP-2243). A tool
	// whose input schema declares `x-mcp-header` also makes clients send
	// `Mcp-Param-{Name}`; none of ours does, so add those here if one ever does.
	'Mcp-Method',
	'Mcp-Name',
	// Added by browsers, fetch options (`cache: 'no-store'`) or common HTTP
	// and tracing libraries. None of them carries any authority here.
	'Accept-Language',
	'Content-Language',
	'Cache-Control',
	'Pragma',
	'User-Agent',
	'X-Requested-With',
	'X-Request-Id',
	'traceparent',
	'tracestate',
	'baggage',
	'sentry-trace',
] as const

/** `ALLOWED_REQUEST_HEADERS` as an `Access-Control-Allow-Headers` value. */
export const ALLOWED_HEADERS = ALLOWED_REQUEST_HEADERS.join(', ')

export const MCP_CORS_HEADERS: Record<string, string> = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
	'Access-Control-Allow-Headers': ALLOWED_HEADERS,
	'Access-Control-Expose-Headers':
		'WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version, Retry-After',
	'Access-Control-Max-Age': '86400',
}

/**
 * The response with CORS headers added. Auth is a bearer token, never a
 * cookie, so any origin may call, and credentials are never allowed.
 */
export function withCors(response: Response) {
	const headers = new Headers(response.headers)
	for (const [name, value] of Object.entries(MCP_CORS_HEADERS)) {
		headers.set(name, value)
	}
	headers.delete('Access-Control-Allow-Credentials')
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	})
}

const ALLOWED_LOWERCASE = new Set<string>(
	ALLOWED_REQUEST_HEADERS.map((name) => name.toLowerCase()),
)
/** An RFC 9110 token, kept short, so nothing odd reaches the logs. */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9a-z-]{1,64}$/
/** Caps how many distinct names are logged, so random names can't fill memory or the logs. */
const MAX_REPORTED_HEADERS = 50
const reportedHeaders = new Set<string>()

/**
 * Logs a header a preflight asked for that isn't allowed, once per header
 * name per server instance. The browser then refuses that client's request,
 * so this line is how the owner finds out a real client needs it.
 */
export function reportUnlistedHeaders(req: Request) {
	const requested = req.headers.get('access-control-request-headers')
	if (!requested) return
	for (const part of requested.split(',')) {
		const name = part.trim().toLowerCase()
		if (!HEADER_NAME.test(name) || ALLOWED_LOWERCASE.has(name)) continue
		if (reportedHeaders.has(name)) continue
		if (reportedHeaders.size >= MAX_REPORTED_HEADERS) return
		reportedHeaders.add(name)
		console.warn(
			`CORS: a preflight to ${new URL(req.url).pathname} asked for the "${name}" header, which isn't allowed; add it to ALLOWED_REQUEST_HEADERS in src/mcp/http.ts if a real client needs it (${callerLabel(req)})`,
		)
	}
}

/**
 * The CORS preflight answer: the same fixed header list whatever was asked,
 * so it needs no `Vary`. A preflight asking for an unlisted header still
 * gets this normal answer (the browser then refuses that request), and the
 * header is logged.
 */
export function preflight(req: Request) {
	reportUnlistedHeaders(req)
	return withCors(new Response(null, { status: 204 }))
}

/** The bearer token from the Authorization header. The scheme name is case-insensitive (RFC 7235 §2.1). */
export function bearerToken(req: Request) {
	const header = req.headers.get('authorization')
	const match = header?.trim().match(/^bearer\s+(\S+)$/i)
	return match?.[1]
}

/**
 * A 401 telling the client to sign in. Without a token it's a bare challenge
 * (RFC 6750 §3.1); a rejected token adds `invalid_token`, which tells the
 * client to refresh or sign in again. Both name the resource metadata
 * (RFC 9728 §5.1) and the scopes to ask for (RFC 6750 §3, which the MCP
 * authorization spec has clients prefer over guessing).
 */
export function unauthorized(req: Request, invalidTokenReason?: string) {
	const params = [
		...(invalidTokenReason
			? [
					'error="invalid_token"',
					`error_description="${invalidTokenReason.replace(/["\\]/g, '')}"`,
				]
			: []),
		`resource_metadata="${resourceMetadataUrl(req)}"`,
		`scope="${MCP_SCOPES.join(' ')}"`,
	]
	return Response.json(
		invalidTokenReason
			? { error: 'invalid_token', error_description: invalidTokenReason }
			: {
					error: 'unauthorized',
					error_description:
						"Sign in to Pat's PreTrips to use this connector.",
				},
		{
			status: 401,
			headers: { 'WWW-Authenticate': `Bearer ${params.join(', ')}` },
		},
	)
}

/**
 * The caller's IP, for limiting failed sign-ins. Vercel sets both headers
 * itself (overwriting what the client sent), so the first hop of
 * x-forwarded-for is the client. Without either header (a local run), every
 * caller shares one bucket.
 */
export function clientIp(req: Request) {
	const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
	const ip = forwarded || req.headers.get('x-real-ip')?.trim()
	return ip ? ip.slice(0, 64) : 'unknown'
}

/** A 429 for a client that failed to sign in too often. */
export function tooManyFailedSignIns(retryAfter: number) {
	return Response.json(
		{
			error: 'rate_limited',
			error_description: `Too many failed sign-in attempts. Try again in ${retryAfter} seconds.`,
		},
		{ status: 429, headers: { 'Retry-After': String(retryAfter) } },
	)
}

const STREAMABLE_ACCEPT = 'application/json, text/event-stream'

/**
 * Streamable HTTP requires a POST to accept both JSON and event streams. A
 * client that sends only `application/json` (or `*\/*`, or nothing) is still
 * served: the request goes in with the full Accept header, and the answer
 * comes back as plain JSON.
 */
async function negotiate(req: Request) {
	if (req.method !== 'POST') return { request: req, jsonOnly: false }
	const accept = (req.headers.get('accept') ?? '').toLowerCase()
	const takesStream = accept.includes('text/event-stream')
	if (takesStream && accept.includes('application/json')) {
		return { request: req, jsonOnly: false }
	}
	const headers = new Headers(req.headers)
	headers.set('accept', STREAMABLE_ACCEPT)
	const request = new Request(req.url, {
		method: req.method,
		headers,
		body: await req.arrayBuffer(),
		signal: req.signal,
	})
	return { request, jsonOnly: !takesStream }
}

/** The JSON-RPC messages in a finished event stream. */
export function messagesFromEventStream(stream: string): unknown[] {
	return stream
		.split(/\r?\n\r?\n/)
		.map((event) =>
			event
				.split(/\r?\n/)
				.filter((line) => line.startsWith('data:'))
				.map((line) => line.slice('data:'.length).replace(/^ /, ''))
				.join('\n'),
		)
		.filter((data) => data.length > 0)
		.map((data) => JSON.parse(data))
}

/** An event-stream answer as a plain JSON one: the message, or an array of them for a batch. */
async function asJson(response: Response) {
	const type = response.headers.get('content-type') ?? ''
	if (!type.startsWith('text/event-stream')) return response
	const messages = messagesFromEventStream(await response.text())
	const headers = new Headers(response.headers)
	for (const name of ['content-type', 'cache-control', 'connection']) {
		headers.delete(name)
	}
	if (messages.length === 0) {
		return new Response(null, { status: 202, headers })
	}
	headers.set('content-type', 'application/json')
	return new Response(
		JSON.stringify(messages.length === 1 ? messages[0] : messages),
		{ status: response.status, headers },
	)
}

export type McpHandler = (req: Request) => Promise<Response>
export type VerifyToken = (
	req: Request,
	token: string,
) => Promise<AuthInfo | undefined>

/**
 * Which app is calling, for the logs: its User-Agent, trimmed. Enough to tell
 * Gemini's linking attempts from Claude's or ChatGPT's when one of them can't
 * connect. Never the token.
 */
export function callerLabel(req: Request) {
	const agent = req.headers.get('user-agent')?.replace(/\s+/g, ' ').trim()
	return agent ? agent.slice(0, 120) : 'no user agent'
}

/**
 * The MCP route: CORS, bearer auth (failed sign-ins limited per client IP,
 * see src/lib/rate-limit/limits.ts), then the MCP handler with the verified
 * auth on `req.auth`, where mcp-handler reads it.
 */
export function mcpRoute(handler: McpHandler, verifyToken: VerifyToken) {
	return async function route(req: Request): Promise<Response> {
		if (req.method === 'OPTIONS') return preflight(req)

		const token = bearerToken(req)
		if (!token) {
			console.info(
				`MCP: ${req.method} without a bearer token, asked to sign in (${callerLabel(req)})`,
			)
			return withCors(unauthorized(req))
		}

		// An IP that has failed to sign in too often is refused before its
		// token reaches the database or Clerk.
		const ip = clientIp(req)
		const early = peekRateLimit(MCP_AUTH_FAILURES, ip)
		if (!early.ok) {
			return withCors(tooManyFailedSignIns(early.retryAfter))
		}

		let authInfo: AuthInfo | undefined
		try {
			authInfo = await verifyToken(req, token)
		} catch (error) {
			// Scrubbed like every other logged error (src/lib/log.ts), never
			// the error object, whose fields can repeat what was sent.
			console.error(
				"MCP: couldn't verify the access token",
				errorForLog(error),
			)
		}
		if (!authInfo) {
			console.warn(`MCP: access token refused (${callerLabel(req)})`)
			const failures = await rateLimit(MCP_AUTH_FAILURES, ip)
			if (!failures.ok) {
				console.warn(`MCP: too many failed sign-ins from ${ip}`)
				return withCors(tooManyFailedSignIns(failures.retryAfter))
			}
			return withCors(
				unauthorized(
					req,
					'The access token is invalid or has expired.',
				),
			)
		}
		if (authInfo.expiresAt && authInfo.expiresAt < Date.now() / 1000) {
			return withCors(unauthorized(req, 'The access token has expired.'))
		}

		const { request, jsonOnly } = await negotiate(req)
		Object.assign(request, { auth: authInfo })
		const response = await handler(request)
		return withCors(jsonOnly ? await asJson(response) : response)
	}
}
