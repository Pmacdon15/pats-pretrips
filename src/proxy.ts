import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

const isPublicRoute = createRouteMatcher([
	'/',
	'/privacy',
	'/terms',
	// Public guides for search (listed in PUBLIC_ROUTES in src/lib/site.ts).
	'/pre-trip-inspection-checklist',
	'/dvir-app',
	'/manifest.webmanifest',
	// Crawlers must read these without signing in (Search Console fetches).
	'/robots.txt',
	'/sitemap(.*).xml',
	'/sign-in(.*)',
	'/sign-up(.*)',
	// The MCP server checks its own Clerk OAuth access token, and answers
	// 401 with a sign-in hint instead of a redirect, which MCP clients need.
	'/api/mcp(.*)',
	// OAuth discovery documents for MCP clients. Public by definition.
	'/.well-known/(.*)',
	// Sentry's browser events (the tunnel in src/lib/sentry.ts): errors
	// from signed-out pages must reach it too.
	'/monitoring(.*)',
])

export default clerkMiddleware(async (auth, req) => {
	if (!isPublicRoute(req)) await auth.protect()
})

export const config = {
	matcher: [
		'/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
		'/(api|trpc)(.*)',
	],
}
