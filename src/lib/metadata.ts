import type { Metadata } from 'next'
import { SITE_NAME } from './site'

/** Robots directives for pages search engines should neither index nor crawl from. */
export const NOINDEX = { index: false, follow: false } as const

/**
 * Metadata for a signed-in page: its tab title, and kept out of search.
 * These pages only redirect crawlers to /sign-in, but a stray link or a
 * shared URL must never get one indexed.
 */
export function privatePageMetadata(title: string): Metadata {
	return { title, robots: NOINDEX }
}

/**
 * The share image from src/app/opengraph-image.png. A page that sets its own
 * `openGraph` replaces the root layout's, file-based image included, so each
 * public page names it again.
 */
const SHARE_IMAGE = {
	url: '/opengraph-image.png',
	width: 1200,
	height: 630,
	alt: `${SITE_NAME} — pre-trip inspection app for truck drivers`,
}

type PublicPage = {
	/** The page's path, e.g. '/privacy': its canonical URL and og:url. */
	path: string
	/** The page's own title; the root layout's template appends the site name. */
	title: string
	description: string
	robots?: Metadata['robots']
}

/**
 * Metadata for a page anyone can open: a self-referencing canonical, and
 * Open Graph and Twitter cards for this page rather than the homepage ones
 * the root layout would otherwise pass down.
 */
export function publicPageMetadata({
	path,
	title,
	description,
	robots,
}: PublicPage): Metadata {
	const fullTitle = `${title} · ${SITE_NAME}`
	return {
		title,
		description,
		alternates: { canonical: path },
		...(robots ? { robots } : {}),
		openGraph: {
			type: 'website',
			siteName: SITE_NAME,
			locale: 'en_CA',
			url: path,
			title: fullTitle,
			description,
			images: [SHARE_IMAGE],
		},
		twitter: {
			card: 'summary_large_image',
			title: fullTitle,
			description,
			images: [SHARE_IMAGE.url],
		},
	}
}
