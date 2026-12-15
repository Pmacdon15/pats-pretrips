import { describe, expect, it } from 'vitest'
import { HOME_FAQS } from '@/components/home/faq'
import {
	absoluteUrl,
	breadcrumbListNode,
	breadcrumbs,
	faqPageNode,
	jsonLdGraph,
	ORGANIZATION_ID,
	organizationNode,
	serializeJsonLd,
	WEBSITE_ID,
	webApplicationNode,
	websiteNode,
} from '@/lib/structured-data'

describe('absoluteUrl', () => {
	it('maps paths onto the site URL', () => {
		expect(absoluteUrl('/')).toBe('https://www.patspretrips.ca')
		expect(absoluteUrl('/privacy')).toBe(
			'https://www.patspretrips.ca/privacy',
		)
	})
})

describe('serializeJsonLd', () => {
	it('escapes `<` so a value cannot close the script tag', () => {
		const json = serializeJsonLd({ name: '</script><script>alert(1)' })
		expect(json).not.toContain('<')
		expect(json).toContain('\\u003c/script>')
		expect(JSON.parse(json)).toEqual({
			name: '</script><script>alert(1)',
		})
	})
})

describe('graph nodes', () => {
	it('describes the organization from real contact details', () => {
		expect(organizationNode()).toMatchObject({
			'@type': 'Organization',
			'@id': ORGANIZATION_ID,
			url: 'https://www.patspretrips.ca',
			logo: { url: 'https://www.patspretrips.ca/icons/icon-512.png' },
			email: 'patrick@patmac.ca',
			sameAs: ['https://github.com/pmacdon15'],
		})
	})

	it('has the website published by the organization', () => {
		expect(websiteNode()).toMatchObject({
			'@type': 'WebSite',
			'@id': WEBSITE_ID,
			publisher: { '@id': ORGANIZATION_ID },
		})
	})

	it('offers the app for free and lists its features, with no ratings', () => {
		const app = webApplicationNode(['Fast pre-trip entry'])
		expect(app).toMatchObject({
			'@type': ['SoftwareApplication', 'WebApplication'],
			isPartOf: { '@id': WEBSITE_ID },
			publisher: { '@id': ORGANIZATION_ID },
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'CAD' },
			featureList: ['Fast pre-trip entry'],
		})
		expect(app).not.toHaveProperty('aggregateRating')
		expect(app).not.toHaveProperty('review')
	})

	it('wraps nodes in one @graph', () => {
		expect(jsonLdGraph(websiteNode())).toEqual({
			'@context': 'https://schema.org',
			'@graph': [websiteNode()],
		})
	})
})

describe('faqPageNode', () => {
	it('turns each FAQ into a Question with an accepted Answer', () => {
		const node = faqPageNode(HOME_FAQS)
		expect(node['@type']).toBe('FAQPage')
		expect(node.mainEntity).toEqual(
			HOME_FAQS.map((faq) => ({
				'@type': 'Question',
				name: faq.question,
				acceptedAnswer: { '@type': 'Answer', text: faq.answer },
			})),
		)
	})

	it('has 5 or 6 unique questions on the homepage', () => {
		expect(HOME_FAQS.length).toBeGreaterThanOrEqual(5)
		expect(HOME_FAQS.length).toBeLessThanOrEqual(6)
		expect(new Set(HOME_FAQS.map((faq) => faq.question)).size).toBe(
			HOME_FAQS.length,
		)
	})
})

describe('breadcrumbs', () => {
	it('numbers each crumb with an absolute URL', () => {
		expect(
			breadcrumbListNode([
				{ name: 'Home', path: '/' },
				{ name: 'Privacy policy', path: '/privacy' },
			]),
		).toEqual({
			'@type': 'BreadcrumbList',
			itemListElement: [
				{
					'@type': 'ListItem',
					position: 1,
					name: 'Home',
					item: 'https://www.patspretrips.ca',
				},
				{
					'@type': 'ListItem',
					position: 2,
					name: 'Privacy policy',
					item: 'https://www.patspretrips.ca/privacy',
				},
			],
		})
	})

	it('starts a standalone trail at Home', () => {
		const trail = breadcrumbs({ name: 'Terms', path: '/terms' })
		expect(trail['@context']).toBe('https://schema.org')
		expect(trail.itemListElement).toHaveLength(2)
	})
})
