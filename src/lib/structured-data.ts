/**
 * schema.org JSON-LD builders. Every node is built from facts the app
 * really has (src/lib/site.ts, the footer's contact details, the homepage
 * features and FAQ), so search engines never see claims the page doesn't
 * make. Never add ratings or reviews here unless they are real.
 */
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site'

export type JsonLdNode = Record<string, unknown>

export const CONTACT_EMAIL = 'patrick@patmac.ca'
export const GITHUB_URL = 'https://github.com/pmacdon15'

export const ORGANIZATION_ID = `${SITE_URL}/#organization`
export const WEBSITE_ID = `${SITE_URL}/#website`
export const APP_ID = `${SITE_URL}/#app`

/** An absolute URL on the site for a path like `/privacy`. */
export function absoluteUrl(path: string): string {
	return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}

/** Wraps nodes in one `@graph` so they can reference each other by `@id`. */
export function jsonLdGraph(...nodes: JsonLdNode[]): JsonLdNode {
	return { '@context': 'https://schema.org', '@graph': nodes }
}

/**
 * JSON for a `<script type="application/ld+json">`. `<` is escaped so a
 * value holding `</script>` can't close the tag and inject markup.
 */
export function serializeJsonLd(data: JsonLdNode): string {
	return JSON.stringify(data).replace(/</g, '\\u003c')
}

export function organizationNode(): JsonLdNode {
	return {
		'@type': 'Organization',
		'@id': ORGANIZATION_ID,
		name: SITE_NAME,
		url: SITE_URL,
		logo: {
			'@type': 'ImageObject',
			url: absoluteUrl('/icons/icon-512.png'),
			width: 512,
			height: 512,
		},
		email: CONTACT_EMAIL,
		contactPoint: {
			'@type': 'ContactPoint',
			contactType: 'customer support',
			email: CONTACT_EMAIL,
		},
		sameAs: [GITHUB_URL],
	}
}

export function websiteNode(): JsonLdNode {
	return {
		'@type': 'WebSite',
		'@id': WEBSITE_ID,
		url: SITE_URL,
		name: SITE_NAME,
		description: SITE_DESCRIPTION,
		inLanguage: 'en-CA',
		publisher: { '@id': ORGANIZATION_ID },
	}
}

/**
 * The app itself. Only the free tier has a price in the code: paid plans
 * come from Clerk's pricing table at runtime, so they aren't listed here.
 */
export function webApplicationNode(featureList: string[]): JsonLdNode {
	return {
		'@type': ['SoftwareApplication', 'WebApplication'],
		'@id': APP_ID,
		name: SITE_NAME,
		url: SITE_URL,
		description: SITE_DESCRIPTION,
		applicationCategory: 'BusinessApplication',
		operatingSystem: 'Any (web browser, installable PWA)',
		browserRequirements: 'Requires a modern web browser',
		image: absoluteUrl('/icons/icon-512.png'),
		inLanguage: 'en-CA',
		isPartOf: { '@id': WEBSITE_ID },
		publisher: { '@id': ORGANIZATION_ID },
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'CAD',
			description: 'Pre-trip inspections are free.',
			url: absoluteUrl('/#pricing'),
		},
		featureList,
	}
}

export type Faq = { question: string; answer: string }

export function faqPageNode(faqs: readonly Faq[]): JsonLdNode {
	return {
		'@type': 'FAQPage',
		'@id': `${SITE_URL}/#faq`,
		isPartOf: { '@id': WEBSITE_ID },
		mainEntity: faqs.map(({ question, answer }) => ({
			'@type': 'Question',
			name: question,
			acceptedAnswer: { '@type': 'Answer', text: answer },
		})),
	}
}

export type Crumb = { name: string; path: string }

export function breadcrumbListNode(crumbs: readonly Crumb[]): JsonLdNode {
	return {
		'@type': 'BreadcrumbList',
		itemListElement: crumbs.map((crumb, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: crumb.name,
			item: absoluteUrl(crumb.path),
		})),
	}
}

/** A standalone breadcrumb trail starting at Home, for a page's JSON-LD. */
export function breadcrumbs(...crumbs: Crumb[]): JsonLdNode {
	return {
		'@context': 'https://schema.org',
		...breadcrumbListNode([{ name: 'Home', path: '/' }, ...crumbs]),
	}
}
