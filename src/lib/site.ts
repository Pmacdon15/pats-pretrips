/** Site-wide facts used by metadata, JSON-LD and the sitemap config. */
export const SITE_URL = 'https://www.patspretrips.ca'
export const SITE_NAME = "Pat's PreTrips"
export const SITE_TAGLINE = 'Pre-trips done in minutes'
export const SITE_DESCRIPTION =
	'Record pre-trip inspections, flag defects and keep a clean history of every trip — right from your phone.'
export const SITE_KEYWORDS = [
	'pre-trip inspection',
	'pretrip inspection app',
	'daily vehicle inspection report',
	'DVIR',
	'truck inspection checklist',
	'commercial vehicle inspection',
	'truck driver app',
	'trucking defect log',
	'fleet inspection records',
]

/** A page anyone can open without signing in, listed in the sitemap. */
export type PublicRoute = {
	path: string
	priority: number
	changeFrequency: 'weekly' | 'monthly' | 'yearly'
}

/**
 * Pages anyone can open without signing in: the single list behind
 * src/app/sitemap.ts. Everything else is behind Clerk (see src/proxy.ts) and
 * only redirects crawlers to /sign-in. /sign-in is public too, but it is
 * noindex (a thin auth page), so it stays out of the sitemap.
 */
export const PUBLIC_ROUTES: readonly PublicRoute[] = [
	{ path: '/', priority: 1.0, changeFrequency: 'weekly' },
	{ path: '/sign-up', priority: 0.6, changeFrequency: 'monthly' },
	{ path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
	{ path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
	{
		path: '/pre-trip-inspection-checklist',
		priority: 0.8,
		changeFrequency: 'monthly',
	},
	{ path: '/dvir-app', priority: 0.8, changeFrequency: 'monthly' },
]

/**
 * Signed-in app pages and APIs crawlers shouldn't spend time on: the
 * disallow list in src/app/robots.ts. Prefixes, so '/pretrip' also covers
 * /pretrips and /pretrip/[tripId].
 */
export const PRIVATE_PATHS = [
	'/api/',
	'/pretrip',
	'/defects',
	'/vehicles',
	'/carriers',
	'/email',
	'/signature',
	'/connect',
	'/shell-check',
	'/pipeline-test',
] as const
