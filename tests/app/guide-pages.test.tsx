import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DvirPage, { metadata as dvirMeta } from '@/app/dvir-app/page'
import ChecklistPage, {
	metadata as checklistMeta,
} from '@/app/pre-trip-inspection-checklist/page'
import { CHECKLIST } from '@/components/guides/checklist-data'
import { defects } from '@/lib/utils-defects'

/** The page's JSON-LD, parsed. */
const jsonLd = (container: HTMLElement) =>
	JSON.parse(
		container.querySelector('script[type="application/ld+json"]')
			?.textContent ?? 'null',
	)

const types = (data: { '@graph': { '@type': string }[] }) =>
	data['@graph'].map((node) => node['@type'])

describe.each([
	{
		path: '/pre-trip-inspection-checklist',
		Page: ChecklistPage,
		meta: checklistMeta,
		h1: 'Pre-trip inspection checklist for truck drivers',
		other: '/dvir-app',
		schema: ['BreadcrumbList', 'Article'],
	},
	{
		path: '/dvir-app',
		Page: DvirPage,
		meta: dvirMeta,
		h1: 'A DVIR app built for truck drivers',
		other: '/pre-trip-inspection-checklist',
		schema: ['BreadcrumbList'],
	},
])('$path', ({ path, Page, meta, h1, other, schema }) => {
	it('renders one h1, a sign-up link and links to the other pages', () => {
		render(<Page />)
		const h1s = screen.getAllByRole('heading', { level: 1 })
		expect(h1s).toHaveLength(1)
		expect(h1s[0]).toHaveTextContent(h1)
		expect(
			screen.getByRole('link', { name: /Create free account/ }),
		).toHaveAttribute('href', '/sign-up')
		const hrefs = screen
			.getAllByRole('link')
			.map((link) => link.getAttribute('href'))
		expect(hrefs).toContain('/')
		expect(hrefs).toContain(other)
	})

	it('has its own title, description, canonical and Open Graph', () => {
		expect(meta.title).toBeTruthy()
		expect(meta.description).toBeTruthy()
		expect(meta.alternates?.canonical).toBe(path)
		expect(meta.openGraph).toMatchObject({ url: path, locale: 'en_CA' })
	})

	it('has breadcrumb structured data, with `<` escaped', () => {
		const { container } = render(<Page />)
		const data = jsonLd(container)
		expect(types(data)).toEqual(schema)
		expect(data['@graph'][0].itemListElement[1].item).toBe(
			`https://www.patspretrips.ca${path}`,
		)
		const raw =
			container.querySelector('script[type="application/ld+json"]')
				?.innerHTML ?? ''
		expect(raw).not.toContain('<')
	})
})

describe('pre-trip checklist', () => {
	it('covers every defect category the app offers, once each', () => {
		const covered = CHECKLIST.flatMap((section) => section.categories)
		expect([...covered].sort()).toEqual([...defects].sort())
	})

	it('shows a section for each part of the walk-around', () => {
		render(<ChecklistPage />)
		for (const section of CHECKLIST) {
			expect(
				screen.getByRole('heading', { level: 3, name: section.title }),
			).toBeInTheDocument()
		}
		const nsc = screen.getByRole('heading', { name: /NSC Standard 13/ })
		expect(nsc).toBeInTheDocument()
	})
})

describe('DVIR app page', () => {
	it('walks through how it works in steps', () => {
		render(<DvirPage />)
		const how = screen.getByRole('heading', {
			level: 2,
			name: 'How it works',
		})
		const list = how.parentElement?.querySelector('ol') as HTMLElement
		expect(within(list).getAllByRole('listitem')).toHaveLength(4)
	})
})
