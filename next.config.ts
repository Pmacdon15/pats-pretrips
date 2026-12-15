import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'
import { fileRouteHeaders, securityHeaders } from './src/lib/security-headers'

const nextConfig: NextConfig = {
	typedRoutes: true,
	cacheComponents: true,
	partialPrefetching: true,
	reactCompiler: true,
	images: {
		// AVIF is about 20% smaller than WebP for the hero photo, the page's
		// LCP element; browsers without AVIF still get WebP.
		formats: ['image/avif', 'image/webp'],
	},
	experimental: {
		// Repair invoices are uploaded through a server action. Photos are
		// shrunk in the browser first; this leaves room for a PDF.
		serverActions: { bodySizeLimit: '5mb' },
		// Vercel restores Turbopack's disk cache between builds, and a reused
		// cache has made the build run src/instrumentation.ts through PostCSS
		// ("CssSyntaxError: Unknown word SENTRY_TUNNEL"). Production builds start
		// clean instead; `next dev` keeps its cache.
		turbopackFileSystemCacheForBuild: false,
	},
	async redirects() {
		return [
			// The terms page moved to a standard lowercase URL.
			{
				source: '/termsOfService',
				destination: '/terms',
				permanent: true,
			},
			// An older build published /sitemap-0.xml, and Search Console still
			// reads it; send it to the sitemap Next serves now.
			{
				source: '/sitemap-0.xml',
				destination: '/sitemap.xml',
				permanent: true,
			},
		]
	},
	async headers() {
		return [
			// Every route. Listed first: when two entries set the same header,
			// the later one wins, so /sw.js and the stored-file routes keep their
			// own stricter CSP below. A route handler can't override these: on
			// Next 16.4 a header set here replaces the handler's own.
			{ source: '/:path*', headers: securityHeaders() },
			...fileRouteHeaders(),
			{
				source: '/sw.js',
				headers: [
					{
						key: 'Content-Type',
						value: 'application/javascript; charset=utf-8',
					},
					{
						key: 'Cache-Control',
						value: 'no-cache, no-store, must-revalidate',
					},
					{
						key: 'Content-Security-Policy',
						value: "default-src 'self'; script-src 'self'",
					},
				],
			},
		]
	},
}

export default withSentryConfig(nextConfig, {
	org: 'pat-mac',
	project: 'pats-pretrips',
	// Source maps upload only when SENTRY_AUTH_TOKEN is set (on Vercel), so
	// stack traces in Sentry, and the issues Claude fixes, show real code.
	authToken: process.env.SENTRY_AUTH_TOKEN,
	sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
	silent: !process.env.CI,
	telemetry: false,
})
