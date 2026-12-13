import type { AuthInfo, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import {
	expireDriverTrailers,
	expireDriverTrips,
	expireDriverVehicles,
	expireOrgTrailers,
	expireOrgVehicles,
} from '@/lib/cache/revalidate'
import { errorForLog } from '@/lib/log'
import { MAX_PHOTOS_PER_TRIP } from '@/lib/photos/places'
import { rateLimitAll, rateLimitMessage } from '@/lib/rate-limit'
import {
	type Limit,
	MCP_TOOL_CALLS,
	PHOTO_WRITES,
	REPAIR_UPLOADS,
	TRAILER_WRITES,
	VEHICLE_WRITES,
} from '@/lib/rate-limit/limits'
import { MCP_INSTRUCTIONS } from '@/mcp/instructions'
import {
	addDefectPhotos,
	addDefectPhotosInputSchema,
	deleteDefectPhoto,
	deleteDefectPhotoInputSchema,
	getDefectPhotos,
	getDefectPhotosInputSchema,
} from '@/mcp/photo-tools'
import { portable } from '@/mcp/portable-schema'
import {
	listDefects,
	listDefectsInputSchema,
	markDefectRepaired,
	markDefectRepairedInputSchema,
	undoDefectRepair,
	undoDefectRepairInputSchema,
} from '@/mcp/repair-tools'
import { listOrganizations, listOrganizationsInputSchema } from '@/mcp/spaces'
import {
	getTrip,
	getTripDefaults,
	getTripDefaultsInputSchema,
	getTripInputSchema,
	listDefectCategories,
	listDefectCategoriesInputSchema,
	listTrips,
	listTripsInputSchema,
	type McpCaller,
	startTrip,
	startTripInputSchema,
	type ToolResult,
	updateTrip,
	updateTripInputSchema,
} from '@/mcp/tools'
import {
	addTrailer,
	addTrailerInputSchema,
	deleteTrailer,
	deleteTrailerInputSchema,
	listTrailers,
	listTrailersInputSchema,
	updateTrailer,
	updateTrailerInputSchema,
} from '@/mcp/trailer-tools'
import {
	MCP_APP_MIME_TYPE,
	TRIPS_CARD_HTML,
	TRIPS_CARD_TOOL_META,
	TRIPS_CARD_URI,
} from '@/mcp/trips-card'
import {
	addVehicle,
	addVehicleInputSchema,
	deleteVehicle,
	deleteVehicleInputSchema,
	listVehicles,
	listVehiclesInputSchema,
	updateVehicle,
	updateVehicleInputSchema,
} from '@/mcp/vehicle-tools'

/*
 * The PreTrips MCP server: its name, instructions and tools. Standard MCP
 * only, with nothing specific to one AI app, so Claude, Muse, Gemini or any
 * other MCP client can use it. Same layout as Budget's and Clock Out's.
 */

export const SERVER_INFO = { name: 'pats-pretrips', version: '1.0.0' }

export const SERVER_OPTIONS = {
	serverInfo: SERVER_INFO,
	instructions: MCP_INSTRUCTIONS,
	// The tool list never changes while a client is connected. Saying so keeps
	// clients from holding a `subscriptions/listen` stream open on a
	// serverless function until it times out.
	capabilities: {
		tools: { listChanged: false },
		resources: { listChanged: false },
	},
}

/** The verified caller from the request's auth, or null when there isn't one. */
export function callerFrom(
	authInfo: AuthInfo | undefined,
	clientName?: string | null,
): McpCaller | null {
	const email = authInfo?.extra?.email
	if (typeof email !== 'string' || !email) return null
	const userId = authInfo?.extra?.userId
	return {
		email,
		client: clientName || null,
		userId: typeof userId === 'string' && userId ? userId : null,
	}
}

const text = (value: string) => ({ type: 'text' as const, text: value })

/** A tool's result as MCP content: the sentence first, then the data as JSON. */
function respond({ orgId: _orgId, images = [], ...result }: ToolResult) {
	return {
		content: [
			text(result.summary),
			text(JSON.stringify(result.data, null, 2)),
			...images.map((image) => ({ type: 'image' as const, ...image })),
		],
		structuredContent: result.data,
		...(result.isError ? { isError: true } : {}),
	}
}

/**
 * Runs a tool for the verified caller; bad input becomes a readable tool
 * error. A tool that writes also clears the cached trip and vehicle lists, so
 * a trip an assistant started shows up in the web app straight away. Every call counts
 * against the driver's tool-call limit, plus any `limits` the tool adds.
 */
export async function run(
	server: McpServer,
	authInfo: AuthInfo | undefined,
	tool: (caller: McpCaller) => ToolResult | Promise<ToolResult>,
	{
		readOnly = false,
		limits = [],
	}: { readOnly?: boolean; limits?: Limit[] } = {},
) {
	const caller = callerFrom(
		authInfo,
		server.server.getClientVersion()?.name ?? null,
	)
	if (!caller) {
		return respond({
			summary:
				"Not signed in to Pat's PreTrips. Reconnect the connector and sign in.",
			data: {},
			isError: true,
		})
	}
	const limited = await rateLimitAll(caller.email, [
		MCP_TOOL_CALLS,
		...limits,
	])
	if (!limited.ok) {
		return respond({
			summary: rateLimitMessage(limited.retryAfter),
			data: { retry_after_seconds: limited.retryAfter },
			isError: true,
		})
	}
	try {
		const result = await tool(caller)
		if (!readOnly && !result.isError) {
			expireDriverTrips(caller.email)
			expireDriverVehicles(caller.email)
			expireDriverTrailers(caller.email)
			if (result.orgId) {
				expireOrgVehicles(result.orgId)
				expireOrgTrailers(result.orgId)
			}
		}
		return respond(result)
	} catch (error) {
		if (error instanceof z.ZodError) {
			return respond({
				summary: `Invalid input: ${error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')}`,
				data: {},
				isError: true,
			})
		}
		console.error('MCP: a tool failed:', errorForLog(error))
		return respond({
			summary:
				"Something went wrong in Pat's PreTrips. Try again shortly.",
			data: {},
			isError: true,
		})
	}
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false }

export function registerPreTripTools(server: McpServer) {
	// The card AI apps with MCP Apps show for the trip, defect and vehicle
	// tools: list_trips, get_trip, start_trip, update_trip, list_defects and
	// the vehicle tools.
	server.registerResource(
		'trips_card',
		TRIPS_CARD_URI,
		{
			title: 'Trips card',
			description:
				"Shows the driver's trips, defects, repairs and vehicles as cards in the chat.",
			mimeType: MCP_APP_MIME_TYPE,
			_meta: { ui: { prefersBorder: true } },
		},
		(uri) => ({
			contents: [
				{
					uri: uri.href,
					mimeType: MCP_APP_MIME_TYPE,
					text: TRIPS_CARD_HTML,
					_meta: { ui: { prefersBorder: true } },
				},
			],
		}),
	)

	server.registerTool(
		'list_defect_categories',
		{
			title: 'List defect categories',
			description:
				'The defect categories PreTrips uses (Tires, Lights, Air Brake System, ...). Use these names in start_trip and update_trip.',
			inputSchema: portable(listDefectCategoriesInputSchema),
			annotations: READ_ONLY,
		},
		(_args, ctx) =>
			run(server, ctx.http?.authInfo, () => listDefectCategories(), {
				readOnly: true,
			}),
	)

	server.registerTool(
		'get_trip_defaults',
		{
			title: 'Get suggestions for a new trip',
			description:
				"What to suggest for a new pre-trip: the saved vehicles and trailers (the driver's own, or with organization_id that organization's fleet), the carrier, carrier address and inspection address from the driver's last trip and, given the truck plate read from a photo, that truck's make, model, trailer plates and last odometer, whether the driver has a saved signature (saved_signature) and whether they allow AI apps to sign with it (ai_signing_allowed). Call it before start_trip, then confirm everything with the driver.",
			inputSchema: portable(getTripDefaultsInputSchema),
			annotations: READ_ONLY,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => getTripDefaults(caller, args),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'start_trip',
		{
			title: 'Start a pre-trip',
			description:
				"Starts (saves) a pre-trip inspection report. Read the odometer and plates from the driver's photos, fill the rest from get_trip_defaults (or pass a saved vehicle's vehicle_id for its make, model and plates), and show the driver the whole trip first: only call this once they confirm it, including where they're inspecting and whether they found defects. The trip is signed with the driver's saved signature only if they turned on \"Allow AI apps to sign for me\" in the app; otherwise it is saved unsigned, and the answer (signing) says why and how the driver can sign it. The answer warns when the odometer is lower than the truck's last reading.",
			inputSchema: portable(startTripInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(server, ctx.http?.authInfo, (caller) =>
				startTrip(caller, args),
			),
	)

	server.registerTool(
		'update_trip',
		{
			title: 'Update a trip',
			description:
				'Changes one of the driver\'s trips from the last 24 hours: pass trip_id and only the fields that change (e.g. odometer or truck_plate from a new photo). add_defects and add_remarks add on-route defects; nothing is ever removed. Once a trip is signed its details (carrier, addresses, make, model, odometer, plates) are locked and only add_defects and add_remarks still work: a change to a locked field answers status "signed_locked" and changes nothing (the driver starts a new trip if the signed details are wrong). Each trip shows can_edit_details and locked_fields. sign: true signs an unsigned trip with the driver\'s saved signature, only if they turned on "Allow AI apps to sign for me" in the app (otherwise it is refused with status "ai_signing_off" and nothing changes). Only use it when the driver asks or agrees. Trips older than 24 hours answer status "too_old".',
			inputSchema: portable(updateTripInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: false,
				openWorldHint: false,
			},
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(server, ctx.http?.authInfo, (caller) =>
				updateTrip(caller, args),
			),
	)

	server.registerTool(
		'list_trips',
		{
			title: 'List trips',
			description:
				'The driver\'s trips in one space, newest first, 10 per page: "current" (the last 24 hours, which can still be updated) or "past". Without organization_id it lists the trips started in their personal space; with one, the trips they started in that organization. An empty list names the driver\'s other spaces that have trips (elsewhere). Use it to find a trip_id.',
			inputSchema: portable(listTripsInputSchema),
			annotations: READ_ONLY,
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => listTrips(caller, args),
				{
					readOnly: true,
				},
			),
	)

	server.registerTool(
		'get_trip',
		{
			title: 'Get a trip',
			description:
				"One of the driver's trips by trip_id, with its defects (each open or repaired), remarks and whether it can still be updated.",
			inputSchema: portable(getTripInputSchema),
			annotations: READ_ONLY,
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(server, ctx.http?.authInfo, (caller) => getTrip(caller, args), {
				readOnly: true,
			}),
	)

	server.registerTool(
		'list_defects',
		{
			title: 'List defects and repairs',
			description:
				"The driver's defect record: every defect reported on a pre-trip that is still open, and every repaired one with who fixed it, when, the invoice number and links to the invoice and signature. Filter by status or truck_plate. Pass organization_id for the trips started in that organization; without it, the personal space's.",
			inputSchema: portable(listDefectsInputSchema),
			annotations: READ_ONLY,
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => listDefects(caller, args),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'mark_defect_repaired',
		{
			title: 'Mark a defect repaired',
			description:
				"Records that a defect on one of the driver's trips was fixed, e.g. by a mechanic: who repaired it (the mechanic, the shop, or both: at least one), the invoice number, the repair date and notes, plus the invoice (PDF or photo, base64, compressed before saving, up to about 3 MB) and an image of the mechanic's signature. Works on trips of any age. The trip keeps its defects; this adds the repair beside them. Confirm the details with the driver first.",
			inputSchema: portable(markDefectRepairedInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => markDefectRepaired(caller, args),
				{ limits: [REPAIR_UPLOADS] },
			),
	)

	server.registerTool(
		'undo_defect_repair',
		{
			title: 'Undo a defect repair',
			description:
				'Removes a repair recorded by mistake, with its invoice and signature, so the defect shows as open again. Only when the driver asks.',
			inputSchema: portable(undoDefectRepairInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		(args, ctx) =>
			run(server, ctx.http?.authInfo, (caller) =>
				undoDefectRepair(caller, args),
			),
	)

	server.registerTool(
		'add_defect_photos',
		{
			title: 'Add defect photos to a trip',
			description: `Adds photos of defects the driver sends (base64, resized and compressed before saving) to one of their trips from the last 24 hours, each optionally tagged with one of the trip's defects. A trip keeps up to ${MAX_PHOTOS_PER_TRIP} photos. They show on the trip page and, per the driver's email settings, in the PDF and email. Ask the driver first.`,
			inputSchema: portable(addDefectPhotosInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => addDefectPhotos(caller, args),
				{ limits: [PHOTO_WRITES] },
			),
	)

	server.registerTool(
		'get_defect_photos',
		{
			title: 'View defect photos',
			description:
				"Returns the defect photos on one of the driver's trips as images you can look at (all of them, or one with photo_id), with each photo's defect and link. get_trip lists them without the images.",
			inputSchema: portable(getDefectPhotosInputSchema),
			annotations: READ_ONLY,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => getDefectPhotos(caller, args),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'delete_defect_photo',
		{
			title: 'Delete a defect photo',
			description:
				'Deletes one photo from a trip from the last 24 hours (older trips keep their photos). Only when the driver asks.',
			inputSchema: portable(deleteDefectPhotoInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => deleteDefectPhoto(caller, args),
				{ limits: [PHOTO_WRITES] },
			),
	)

	server.registerTool(
		'list_vehicles',
		{
			title: 'List saved vehicles',
			description:
				"Saved vehicles (name, make, model, truck and trailer plates), each with a vehicle_id: the driver's own, or with organization_id an organization's shared fleet (any member can list it). Pass one as start_trip's vehicle_id to fill in its details.",
			inputSchema: portable(listVehiclesInputSchema),
			annotations: READ_ONLY,
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => listVehicles(caller, args),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'add_vehicle',
		{
			title: 'Save a vehicle',
			description:
				'Saves a vehicle (make, model, optional name like "Unit 42" and plates), so later pre-trips can use it (start_trip with vehicle_id): in the driver\'s own vehicles, or with organization_id in that organization\'s fleet (only its admins can). Confirm the details with the driver first.',
			inputSchema: portable(addVehicleInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => addVehicle(caller, args),
				{ limits: [VEHICLE_WRITES] },
			),
	)

	server.registerTool(
		'update_vehicle',
		{
			title: 'Edit a saved vehicle',
			description:
				'Changes a saved vehicle: pass vehicle_id and only the fields that change ("" removes a name or plate). With organization_id it changes that organization\'s fleet (only its admins can). Trips already saved keep the details they were started with.',
			inputSchema: portable(updateVehicleInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => updateVehicle(caller, args),
				{ limits: [VEHICLE_WRITES] },
			),
	)

	server.registerTool(
		'delete_vehicle',
		{
			title: 'Delete a saved vehicle',
			description:
				"Deletes a saved vehicle: the driver's own, or with organization_id one of that organization's fleet (only its admins can). Trips already saved in it are unchanged. Only when the driver asks.",
			inputSchema: portable(deleteVehicleInputSchema),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
			_meta: TRIPS_CARD_TOOL_META,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => deleteVehicle(caller, args),
				{ limits: [VEHICLE_WRITES] },
			),
	)
	const WRITE = (destructive: boolean, idempotent: boolean) => ({
		readOnlyHint: false,
		destructiveHint: destructive,
		idempotentHint: idempotent,
		openWorldHint: false,
	})

	server.registerTool(
		'list_organizations',
		{
			title: 'List organizations',
			description:
				"The organizations (companies) the driver belongs to, each with its organization_id, their role and whether they are an admin (is_admin). Pass an organization_id to the vehicle and trailer tools to use that organization's shared fleet; only admins can change it.",
			inputSchema: portable(listOrganizationsInputSchema),
			annotations: READ_ONLY,
		},
		(_args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => listOrganizations(caller),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'list_trailers',
		{
			title: 'List saved trailers',
			description:
				"Saved trailers (name and plate), each with a trailer_id: the driver's own, or with organization_id an organization's (any member can list them). Offer their plates for start_trip's trailer_plate_a and trailer_plate_b.",
			inputSchema: portable(listTrailersInputSchema),
			annotations: READ_ONLY,
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => listTrailers(caller, args),
				{ readOnly: true },
			),
	)

	server.registerTool(
		'add_trailer',
		{
			title: 'Save a trailer',
			description:
				"Saves a trailer (its plate and an optional name like \"53' dry van\"): in the driver's own trailers, or with organization_id in that organization's (only its admins can). Confirm the details with the driver first.",
			inputSchema: portable(addTrailerInputSchema),
			annotations: WRITE(false, false),
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => addTrailer(caller, args),
				{ limits: [TRAILER_WRITES] },
			),
	)

	server.registerTool(
		'update_trailer',
		{
			title: 'Edit a saved trailer',
			description:
				'Changes a saved trailer: pass trailer_id and the name or plate that changes ("" removes the name). With organization_id it changes that organization\'s trailers (only its admins can). Trips already saved keep their plates.',
			inputSchema: portable(updateTrailerInputSchema),
			annotations: WRITE(true, true),
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => updateTrailer(caller, args),
				{ limits: [TRAILER_WRITES] },
			),
	)

	server.registerTool(
		'delete_trailer',
		{
			title: 'Delete a saved trailer',
			description:
				"Deletes a saved trailer: the driver's own, or with organization_id one of that organization's (only its admins can). Trips already saved with it are unchanged. Only when the driver asks.",
			inputSchema: portable(deleteTrailerInputSchema),
			annotations: WRITE(true, true),
		},
		(args, ctx) =>
			run(
				server,
				ctx.http?.authInfo,
				(caller) => deleteTrailer(caller, args),
				{ limits: [TRAILER_WRITES] },
			),
	)
}
