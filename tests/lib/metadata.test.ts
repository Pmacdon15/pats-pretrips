import { describe, expect, it } from 'vitest'
import {
	NOINDEX,
	privatePageMetadata,
	publicPageMetadata,
} from '@/lib/metadata'

describe('privatePageMetadata', () => {
	it('sets the tab title and keeps the page out of search', () => {
		expect(privatePageMetadata('My trips')).toEqual({
			title: 'My trips',
			robots: { index: false, follow: false },
		})
		expect(NOINDEX).toEqual({ index: false, follow: false })
	})
})

describe('publicPageMetadata', () => {
	const page = publicPageMetadata({
		path: '/privacy',
		title: 'Privacy',
		description: 'How we handle data.',
	})

	it('points the canonical and og:url at the page itself', () => {
		expect(page.alternates).toEqual({ canonical: '/privacy' })
		expect(page.openGraph).toMatchObject({ url: '/privacy' })
	})

	it('gives the page its own share cards, image included', () => {
		expect(page.title).toBe('Privacy')
		expect(page.description).toBe('How we handle data.')
		expect(page.openGraph).toMatchObject({
			type: 'website',
			siteName: "Pat's PreTrips",
			locale: 'en_CA',
			title: "Privacy · Pat's PreTrips",
			description: 'How we handle data.',
			images: [
				expect.objectContaining({
					url: '/opengraph-image.png',
					width: 1200,
					height: 630,
				}),
			],
		})
		expect(page.twitter).toEqual({
			card: 'summary_large_image',
			title: "Privacy · Pat's PreTrips",
			description: 'How we handle data.',
			images: ['/opengraph-image.png'],
		})
	})

	it('inherits the site robots unless the page sets its own', () => {
		expect(page).not.toHaveProperty('robots')
		expect(
			publicPageMetadata({
				path: '/sign-in',
				title: 'Sign in',
				description: 'd',
				robots: { index: false, follow: true },
			}).robots,
		).toEqual({ index: false, follow: true })
	})
})
