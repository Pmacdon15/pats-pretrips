import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * Checks the output of `next build` (run `bun run test:build`). Every page the
 * build produced is read from its manifests, so new pages are covered without
 * touching this file.
 *
 * With Cache Components, `next build` sorts pages into:
 *   ○ Static   the whole page is prerendered
 *   ◐ Partial  a static HTML shell is prerendered; small holes stream in
 *   ƒ Dynamic  the prerender came out empty, so the server renders it all
 *
 * No page may be ƒ, and every ◐ page must put its heading in the static
 * HTML rather than an empty loading state. Pages that don't need the request
 * must be fully ○: the shared layout (header, footer) reads nothing on the
 * server, so a static page never has to stream. /shell-check is the canary:
 * it reads nothing, so if it turns ◐ a layout started reading the request.
 */

/** Pages that must build as ○ Static, not ◐. */
const STATIC_PAGES = [
	'/',
	'/connect',
	'/privacy',
	'/terms',
	'/pre-trip-inspection-checklist',
	'/dvir-app',
	'/shell-check',
	'/sign-in',
	'/sign-up',
]

const ROOT = path.resolve(__dirname, '../..')
const NEXT = path.join(ROOT, '.next')
const MANIFEST = path.join(NEXT, 'prerender-manifest.json')

type Prerender = {
	routeType?: 'page' | 'route' | 'shell'
	response?: 'empty' | 'initial' | 'complete'
	compute?: 'static' | 'resuming' | 'blocking'
}

const built = existsSync(MANIFEST)
const read = <T>(file: string): T =>
	JSON.parse(readFileSync(path.join(NEXT, file), 'utf8'))

/** The page's prerendered `.meta` file, if it has one (routes without dynamic segments). */
function metaFor(route: string): { postponed?: string } | null {
	const file = path.join(
		NEXT,
		'server/app',
		`${route === '/' ? 'index' : route.slice(1)}.meta`,
	)
	return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
}

/**
 * The page's ○/◐/ƒ symbol, the way `next build` prints it. Newer manifests
 * say so with `compute`/`response`; older ones only mark a prerender that
 * still has dynamic holes with a `postponed` state in its `.meta` file.
 */
function symbolFor(route: string, entry: Prerender | undefined) {
	if (!entry) return 'ƒ'
	if (entry.response === 'empty' || entry.compute === 'blocking') return 'ƒ'
	if (entry.compute) return entry.compute === 'static' ? '○' : '◐'
	const meta = metaFor(route)
	return meta && !meta.postponed ? '○' : '◐'
}

/** Whether the page still streams dynamic holes after its shell. */
function isPartial(route: string, entry: Prerender | undefined) {
	return symbolFor(route, entry) === '◐'
}

describe.skipIf(!built && !process.env.REQUIRE_BUILD)(
	'next build output',
	() => {
		it('has a build to check', () => {
			expect(built, 'run `next build` before `bun run test:build`').toBe(
				true,
			)
		})

		if (!built) return

		const manifest = read<{
			routes: Record<string, Prerender>
			dynamicRoutes: Record<string, Prerender>
		}>('prerender-manifest.json')
		const appPaths = read<Record<string, string>>(
			'app-path-routes-manifest.json',
		)

		// Every App Router page the build knows about, e.g. "/plans/page" → "/plans".
		const pages = Object.entries(appPaths)
			.filter(([entry]) => entry.endsWith('/page'))
			.map(([, route]) => route)
			.filter((route) => route !== '/_global-error')

		const entryFor = (route: string) =>
			manifest.routes[route] ?? manifest.dynamicRoutes[route]

		it("built the app's pages", () => {
			for (const route of [
				'/',
				'/pretrips',
				'/pretrip/[tripId]',
				'/privacy',
				'/terms',
			]) {
				expect(pages).toContain(route)
			}
		})

		it.each(STATIC_PAGES)('%s is fully static (○, not ◐)', (route) => {
			const entry = manifest.routes[route]
			expect(entry, `${route} wasn't prerendered at all`).toBeDefined()
			expect(
				symbolFor(route, entry),
				`${route} streams dynamic content. Move whatever reads the request (session, cookies, data) into a client component, or out of the shared layout`,
			).toBe('○')
		})

		it.each(pages)('%s has a static shell (not ƒ)', (route) => {
			const entry = entryFor(route)
			expect(entry, `${route} wasn't prerendered at all`).toBeDefined()
			expect(
				symbolFor(route, entry),
				`${route} came out fully dynamic`,
			).not.toBe('ƒ')
		})

		// The prerendered HTML for a route with no dynamic segments.
		const htmlFor = (route: string) => {
			const file = path.join(
				NEXT,
				'server/app',
				`${route === '/' ? 'index' : route.slice(1)}.html`,
			)
			return existsSync(file) ? readFileSync(file, 'utf8') : null
		}

		const partialPages = pages.filter(
			(route) =>
				!route.includes('[') &&
				!route.startsWith('/_') &&
				isPartial(route, entryFor(route)),
		)

		it.each(
			partialPages,
		)('%s puts its heading in the static shell, not just a loading state', (route) => {
			const html = htmlFor(route)
			expect(html, `${route} has no prerendered HTML`).not.toBeNull()
			expect(html).toMatch(/<h[12][\s>]/)
		})
	},
)
