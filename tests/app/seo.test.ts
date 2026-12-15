import { describe, expect, it, vi } from 'vitest'
import {
	APP_DIR,
	displayPath,
	findPageFiles,
	readSource,
	stripComments,
} from '../helpers/route-files'

vi.mock('next/font/google', () => ({
	Geist: () => ({ variable: 'geist' }),
	Geist_Mono: () => ({ variable: 'geist-mono' }),
}))
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }))
vi.mock('@clerk/nextjs', () => ({
	ClerkProvider: () => null,
	SignIn: () => null,
	SignUp: () => null,
}))
vi.mock('@/components/header/header', () => ({ default: () => null }))

import { metadata as rootMeta } from '@/app/layout'
import { metadata as privacyMeta } from '@/app/privacy/page'
import robots from '@/app/robots'
import { metadata as signInMeta } from '@/app/sign-in/[[...sign-in]]/page'
import { metadata as signUpMeta } from '@/app/sign-up/[[...sign-up]]/page'
import sitemap from '@/app/sitemap'
import { metadata as termsMeta } from '@/app/terms/page'
import { PRIVATE_PATHS, PUBLIC_ROUTES } from '@/lib/site'
import nextConfig from '../../next.config'

const SITE = 'https://www.patspretrips.ca'

describe('/sitemap.xml', () => {
	it('lists exactly the public pages, as absolute URLs', () => {
		expect(sitemap()).toEqual([
			{ url: SITE, changeFrequency: 'weekly', priority: 1 },
			{
				url: `${SITE}/sign-up`,
				changeFrequency: 'monthly',
				priority: 0.6,
			},
			{
				url: `${SITE}/privacy`,
				changeFrequency: 'yearly',
				priority: 0.3,
			},
			{ url: `${SITE}/terms`, changeFrequency: 'yearly', priority: 0.3 },
			{
				url: `${SITE}/pre-trip-inspection-checklist`,
				changeFrequency: 'monthly',
				priority: 0.8,
			},
			{
				url: `${SITE}/dvir-app`,
				changeFrequency: 'monthly',
				priority: 0.8,
			},
		])
	})

	it('leaves out noindex and signed-in pages', () => {
		const urls = sitemap().map((entry) => entry.url)
		expect(urls).not.toContain(`${SITE}/sign-in`)
		for (const path of PRIVATE_PATHS) {
			expect(urls.some((url) => url.startsWith(`${SITE}${path}`))).toBe(
				false,
			)
		}
	})
})

describe('/robots.txt', () => {
	it('allows the site, disallows the signed-in app and APIs, and names the sitemap', () => {
		expect(robots()).toEqual({
			rules: [
				{
					userAgent: '*',
					allow: '/',
					disallow: [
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
					],
				},
			],
			sitemap: `${SITE}/sitemap.xml`,
		})
		expect(robots()).not.toHaveProperty('host')
	})
})

describe('/termsOfService', () => {
	it('redirects permanently to /terms', async () => {
		const redirects = await nextConfig.redirects?.()
		expect(redirects).toContainEqual({
			source: '/termsOfService',
			destination: '/terms',
			permanent: true,
		})
	})
})

describe('root layout metadata', () => {
	it('sets no canonical, so pages never inherit the homepage one', () => {
		expect(rootMeta.alternates).toBeUndefined()
	})

	it('keeps the title template for child pages', () => {
		expect(rootMeta.title).toMatchObject({
			template: "%s · Pat's PreTrips",
		})
	})

	it('has a home title and description of search-snippet length', () => {
		const { default: title } = rootMeta.title as { default: string }
		expect(title.length).toBeGreaterThanOrEqual(50)
		expect(title.length).toBeLessThanOrEqual(60)
		expect(rootMeta.description?.length).toBeGreaterThanOrEqual(140)
		expect(rootMeta.description?.length).toBeLessThanOrEqual(160)
	})
})

describe('public page metadata', () => {
	const pages = [
		['/privacy', privacyMeta],
		['/terms', termsMeta],
		['/sign-up', signUpMeta],
		['/sign-in', signInMeta],
	] as const

	it.each(pages)('%s has its own canonical and og:url', (path, meta) => {
		expect(meta.alternates?.canonical).toBe(path)
		expect(meta.openGraph?.url).toBe(path)
	})

	it.each(
		pages,
	)('%s has a snippet-length title and description', (_p, meta) => {
		const title = `${meta.title} · Pat's PreTrips`
		expect(title.length).toBeGreaterThanOrEqual(50)
		expect(title.length).toBeLessThanOrEqual(60)
		expect(meta.description?.length).toBeGreaterThanOrEqual(140)
		expect(meta.description?.length).toBeLessThanOrEqual(160)
	})

	it('gives every public page a unique title and description', () => {
		const all = [rootMeta, ...pages.map(([, meta]) => meta)]
		const titles = all.map((m) =>
			typeof m.title === 'string' ? m.title : JSON.stringify(m.title),
		)
		expect(new Set(titles).size).toBe(all.length)
		expect(new Set(all.map((m) => m.description)).size).toBe(all.length)
	})

	it('keeps /sign-up indexable and /sign-in noindex,follow', () => {
		expect(signUpMeta).not.toHaveProperty('robots')
		expect(signInMeta.robots).toEqual({ index: false, follow: true })
	})

	it('lists every indexable public page in PUBLIC_ROUTES', () => {
		expect(PUBLIC_ROUTES.map((r) => r.path)).toEqual([
			'/',
			'/sign-up',
			'/privacy',
			'/terms',
			'/pre-trip-inspection-checklist',
			'/dvir-app',
		])
	})
})

describe('signed-in pages are noindex', () => {
	// Every page outside the public list must use privatePageMetadata, so a
	// new signed-in page can't ship indexable by accident.
	const PUBLIC_PAGE_FILES = [
		'src/app/page.tsx',
		'src/app/privacy/page.tsx',
		'src/app/terms/page.tsx',
		'src/app/sign-in/[[...sign-in]]/page.tsx',
		'src/app/sign-up/[[...sign-up]]/page.tsx',
		'src/app/pre-trip-inspection-checklist/page.tsx',
		'src/app/dvir-app/page.tsx',
	]
	const privatePages = findPageFiles(APP_DIR).filter(
		(file) => !PUBLIC_PAGE_FILES.includes(displayPath(file)),
	)

	it('finds the signed-in pages', () => {
		expect(privatePages.map((f) => displayPath(f))).toEqual(
			expect.arrayContaining([
				'src/app/pretrips/page.tsx',
				'src/app/pretrip/[tripId]/page.tsx',
				'src/app/defects/page.tsx',
				'src/app/vehicles/page.tsx',
				'src/app/carriers/page.tsx',
				'src/app/email/page.tsx',
				'src/app/signature/page.tsx',
				'src/app/connect/page.tsx',
				'src/app/shell-check/page.tsx',
				'src/app/pipeline-test/page.tsx',
			]),
		)
	})

	it.each(
		privatePages.map((file) => [displayPath(file), file]),
	)('%s exports privatePageMetadata', (_label, file) => {
		expect(stripComments(readSource(file))).toMatch(
			/export const metadata = privatePageMetadata\(/,
		)
	})

	it('disallows every signed-in page in robots.txt', () => {
		for (const file of privatePages) {
			const route = displayPath(file)
				.replace(/^src\/app/, '')
				.replace(/\/page\.tsx$/, '')
			expect(
				PRIVATE_PATHS.some((path) => route.startsWith(path)),
				`${route} is missing from PRIVATE_PATHS`,
			).toBe(true)
		}
	})
})
