import { act, render, screen } from '@testing-library/react'
import { Suspense, use } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	fetchCurrentTrips: vi.fn(),
	fetchPastTrips: vi.fn(),
	fetchTrip: vi.fn(),
	fetchTripRepairs: vi.fn(),
	fetchTripPhotos: vi.fn(),
	fetchDefectRecord: vi.fn(),
	getEmailAccessDAL: vi.fn(),
	getUser: vi.fn(),
}))

vi.mock('@/lib/DAL/trips', () => ({
	fetchCurrentTrips: mocks.fetchCurrentTrips,
	fetchPastTrips: mocks.fetchPastTrips,
	fetchTrip: mocks.fetchTrip,
}))
vi.mock('@/lib/DAL/repairs', () => ({
	fetchTripRepairs: mocks.fetchTripRepairs,
	fetchDefectRecord: mocks.fetchDefectRecord,
}))
vi.mock('@/lib/DAL/photos', () => ({
	fetchTripPhotos: mocks.fetchTripPhotos,
}))
vi.mock('@/lib/DAL/email', () => ({
	getEmailAccessDAL: mocks.getEmailAccessDAL,
}))
vi.mock('@/components/email/email-settings', () => ({
	EmailSettingsForm: (p: {
		accessPromise: Promise<unknown>
		pricing: React.ReactNode
	}) => (
		<>
			<Show label="access" value={p.accessPromise} />
			{p.pricing}
		</>
	),
}))
vi.mock('@/components/signature/signature-settings', () => ({
	SignatureSettings: () => <p data-testid="signature-settings" />,
}))
vi.mock('@/components/carriers/carrier-list', () => ({
	CarrierList: () => <p data-testid="carrier-list" />,
}))
vi.mock('@/components/trailers/trailer-list', () => ({
	TrailerList: () => <p data-testid="trailer-list" />,
}))
vi.mock('@/components/vehicles/vehicle-list', () => ({
	VehicleList: () => <p data-testid="vehicle-list" />,
}))
vi.mock('@/lib/auth', () => ({
	getDriver: mocks.getUser,
}))
vi.mock('next/image', () => ({
	default: ({
		alt,
		src,
		fetchPriority,
		loading,
		sizes,
	}: {
		alt: string
		src: string
		fetchPriority?: 'high' | 'low' | 'auto'
		loading?: 'eager' | 'lazy'
		sizes?: string
	}) => (
		// biome-ignore lint/performance/noImgElement: test stand-in for next/image
		<img
			alt={alt}
			fetchPriority={fetchPriority}
			loading={loading}
			sizes={sizes}
			src={src}
		/>
	),
}))
vi.mock('next/font/google', () => ({
	Geist: () => ({ variable: 'geist' }),
}))
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }))
// The header reads the session itself; it has its own tests.
vi.mock('@clerk/nextjs', () => ({
	ClerkProvider: ({ children }: { children: React.ReactNode }) => (
		<div data-testid="clerk">{children}</div>
	),
	PricingTable: (p: { newSubscriptionRedirectUrl: string; for?: string }) => (
		<p data-for={p.for} data-testid="pricing">
			{p.newSubscriptionRedirectUrl}
		</p>
	),
	// The personal space (no active organization).
	useAuth: () => ({ orgId: null, has: () => false }),
	useOrganization: () => ({ organization: null }),
}))
vi.mock('@/components/header/header', () => ({
	default: () => <header>header</header>,
}))

// Children that consume a promise: render what it resolved to.
const Show = ({ label, value }: { label: string; value: Promise<unknown> }) => (
	<pre data-testid={label}>{JSON.stringify(use(value))}</pre>
)
vi.mock('@/components/trips/display-trips/DisplayTrips', () => ({
	PageTitle: () => <h1>Your pre-trips</h1>,
	default: (p: Record<string, Promise<unknown>>) => (
		<>
			<Show label="current" value={p.currentTripsPromise} />
			<Show label="past" value={p.pastTripsPromise} />
		</>
	),
}))
vi.mock('@/components/trips/display-trip/DisplayTrip', () => ({
	default: (p: Record<string, Promise<unknown>>) => (
		<>
			<Show label="trip" value={p.tripPromise} />
			<Show label="user" value={p.userPromise} />
			<Show label="email" value={p.emailAccessPromise} />
			<Show label="repairs" value={p.repairsPromise} />
			<Show label="photos" value={p.photosPromise} />
		</>
	),
}))
vi.mock('@/components/repairs/defect-record', () => ({
	DefectRecordView: (p: Record<string, Promise<unknown>>) => (
		<Show label="record" value={p.recordPromise} />
	),
}))
vi.mock('@/lib/pipeline-test', () => ({
	canDriverSendPipelineTest: () => Promise.resolve(true),
}))
vi.mock('@/components/pipeline-test/send-test-error', () => ({
	default: () => <div data-testid="send-test-error" />,
}))
vi.mock('@/components/home/home-page-buttons', () => ({
	default: () => <div data-testid="home-buttons" />,
}))

import CarriersPage, { metadata as carriersMeta } from '@/app/carriers/page'
import ConnectPage from '@/app/connect/page'
import DefectsPage, { metadata as defectsMeta } from '@/app/defects/page'
import EmailPage from '@/app/email/page'
import RootLayout, { metadata, viewport } from '@/app/layout'
import Home from '@/app/page'
import PipelineTestPage, {
	metadata as pipelineMeta,
} from '@/app/pipeline-test/page'
import TripPage from '@/app/pretrip/[tripId]/page'
import TripsPage from '@/app/pretrips/page'
import Privacy from '@/app/privacy/page'
import ShellCheck, { metadata as shellMeta } from '@/app/shell-check/page'
import SignaturePage, { metadata as signatureMeta } from '@/app/signature/page'
import Terms from '@/app/terms/page'
import VehiclesPage, { metadata as vehiclesMeta } from '@/app/vehicles/page'

beforeEach(() => {
	mocks.fetchCurrentTrips.mockResolvedValue({
		trips: ['now'],
		hasMore: false,
	})
	mocks.fetchPastTrips.mockResolvedValue({ trips: ['old'], hasMore: true })
	mocks.fetchTrip.mockResolvedValue({ tripid: 4 })
	mocks.fetchTripRepairs.mockResolvedValue([{ id: 9 }])
	mocks.fetchTripPhotos.mockResolvedValue([{ id: 12 }])
	mocks.fetchDefectRecord.mockResolvedValue({ open: ['Horn'], repaired: [] })
	mocks.getUser.mockResolvedValue({ email: 'pat@x.com' })
	mocks.getEmailAccessDAL.mockResolvedValue({ allowed: true })
})

const renderAsync = async (ui: React.ReactNode) => {
	await act(async () => {
		render(<Suspense>{ui}</Suspense>)
	})
}

describe('/pretrips', () => {
	it('loads the requested page of current and past trips', async () => {
		await renderAsync(
			<TripsPage
				params={Promise.resolve({})}
				searchParams={Promise.resolve({ page: '3' })}
			/>,
		)
		expect(screen.getByTestId('current')).toHaveTextContent('now')
		expect(screen.getByTestId('past')).toHaveTextContent('old')
		expect(mocks.fetchCurrentTrips).toHaveBeenCalledWith(3)
		expect(mocks.fetchPastTrips).toHaveBeenCalledWith(1)
	})

	it('pages past trips separately, defaulting bad pages to 1', async () => {
		await renderAsync(
			<TripsPage
				params={Promise.resolve({})}
				searchParams={Promise.resolve({ page: 'x', pastPage: '-2' })}
			/>,
		)
		expect(mocks.fetchCurrentTrips).toHaveBeenCalledWith(1)
		expect(mocks.fetchPastTrips).toHaveBeenCalledWith(1)
	})
})

describe('/pretrip/[tripId]', () => {
	it('loads the trip and the driver', async () => {
		await renderAsync(
			<TripPage
				params={Promise.resolve({ tripId: '4' })}
				searchParams={Promise.resolve({})}
			/>,
		)
		expect(mocks.fetchTrip).toHaveBeenCalledWith(4)
		expect(screen.getByTestId('trip')).toHaveTextContent('"tripid":4')
		expect(screen.getByTestId('user')).toHaveTextContent('pat@x.com')
		expect(screen.getByTestId('email')).toHaveTextContent('"allowed":true')
		expect(mocks.fetchTripRepairs).toHaveBeenCalledWith(4)
		expect(screen.getByTestId('repairs')).toHaveTextContent('"id":9')
		expect(mocks.fetchTripPhotos).toHaveBeenCalledWith(4)
		expect(screen.getByTestId('photos')).toHaveTextContent('"id":12')
	})
})

describe('/defects', () => {
	it('loads the driver’s defect record', async () => {
		await renderAsync(<DefectsPage />)
		expect(screen.getByTestId('record')).toHaveTextContent('Horn')
		expect(defectsMeta.title).toMatch('Defects')
	})
})

describe('/email', () => {
	it('loads the email settings, with the plans for drivers without them', async () => {
		await renderAsync(<EmailPage />)
		expect(screen.getByTestId('access')).toHaveTextContent('"allowed":true')
		expect(screen.getByTestId('pricing')).toHaveTextContent('/email')
	})
})

describe('/signature', () => {
	it("is a static page around the driver's signature settings", async () => {
		await renderAsync(<SignaturePage />)
		expect(screen.getByText('Your signature')).toBeInTheDocument()
		expect(screen.getByTestId('signature-settings')).toBeInTheDocument()
		expect(signatureMeta.title).toMatch('Signature')
	})
})

describe('/vehicles', () => {
	it("is a static page around the driver's saved vehicles", async () => {
		await renderAsync(<VehiclesPage />)
		expect(screen.getByText('Your vehicles')).toBeInTheDocument()
		expect(screen.getByTestId('vehicle-list')).toBeInTheDocument()
		expect(screen.getByText('Your trailers')).toBeInTheDocument()
		expect(screen.getByTestId('trailer-list')).toBeInTheDocument()
		expect(vehiclesMeta.title).toMatch('Vehicles')
	})
})

describe('/carriers', () => {
	it("is a static page around the driver's saved carriers", async () => {
		await renderAsync(<CarriersPage />)
		expect(screen.getByText('Your carriers')).toBeInTheDocument()
		expect(screen.getByTestId('carrier-list')).toBeInTheDocument()
		expect(carriersMeta.title).toMatch('Carriers')
	})
})

describe('/connect', () => {
	it('is a static page of how to connect', async () => {
		await renderAsync(<ConnectPage />)
		expect(
			screen.getByText('https://patspretrips.ca/api/mcp'),
		).toBeInTheDocument()
	})
})

describe('/', () => {
	it('fetches only the hero photo first, and sizes every image', async () => {
		await renderAsync(<Home />)
		const images = [...document.querySelectorAll('img')]
		expect(images.length).toBeGreaterThan(1)
		for (const img of images) {
			expect(img).toHaveAttribute('alt')
			expect(img).toHaveAttribute('sizes')
		}
		const eager = images.filter(
			(img) => img.getAttribute('fetchpriority') === 'high',
		)
		expect(eager).toHaveLength(1)
		expect(eager[0]).toHaveAttribute(
			'src',
			'/images/modern_truck_fleet.png',
		)
		expect(eager[0]).toHaveAttribute('loading', 'eager')
		expect(eager[0]).toHaveAttribute('sizes', '100vw')
		// The rest load lazily, with a description.
		const dashboard = screen.getByRole('img', { name: /truck cab/ })
		expect(dashboard).not.toHaveAttribute('fetchpriority')
	})

	it('shows the sign-in buttons and links the legal pages', async () => {
		await renderAsync(<Home />)
		expect(screen.getByTestId('home-buttons')).toBeInTheDocument()
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
			'Pre-trips done in minutes, not paperwork.',
		)
		expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
		expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6)
		expect(
			screen.getByRole('heading', { level: 2, name: 'Pricing' }),
		).toBeInTheDocument()
		expect(screen.getByTestId('pricing')).toHaveTextContent('/email')
		// The active space's plans: the driver's own here (no organization).
		expect(screen.getByTestId('pricing')).toHaveAttribute(
			'data-for',
			'user',
		)
		expect(
			screen.getByRole('link', { name: 'Terms of Service' }),
		).toHaveAttribute('href', '/terms')
		expect(
			screen.getByRole('link', { name: 'Privacy Policy' }),
		).toHaveAttribute('href', '/privacy')
	})

	it('describes the app and its FAQ in JSON-LD that matches the page', async () => {
		await renderAsync(<Home />)
		const script = document.querySelector(
			'script[type="application/ld+json"]',
		)
		const graph = JSON.parse(script?.textContent ?? '')['@graph']
		expect(
			graph.map((node: { '@type': unknown }) => node['@type']),
		).toEqual([
			'Organization',
			'WebSite',
			['SoftwareApplication', 'WebApplication'],
			'FAQPage',
		])
		expect(graph[2].featureList).toEqual(
			screen
				.getAllByRole('heading', { level: 3 })
				.map((heading) => heading.textContent),
		)
		const faq = graph[3].mainEntity as {
			name: string
			acceptedAnswer: { text: string }
		}[]
		expect(faq.length).toBeGreaterThanOrEqual(5)
		for (const { name, acceptedAnswer } of faq) {
			expect(screen.getByText(name).tagName).toBe('DT')
			expect(screen.getByText(acceptedAnswer.text).tagName).toBe('DD')
		}
		expect(
			screen.getByRole('heading', {
				level: 2,
				name: 'Frequently asked questions',
			}),
		).toBeInTheDocument()
	})
})

describe('legal pages', () => {
	it.each([
		[
			'privacy',
			Privacy,
			'Privacy policy',
			/only collect and store your email/,
		],
		['terms', Terms, 'Terms of Service', /at your own risk/],
	])('%s', (_name, Page, title, text) => {
		const { container } = render(<Page />)
		expect(screen.getByRole('heading')).toHaveTextContent(title)
		expect(screen.getByText(text)).toBeInTheDocument()
		const script = container.querySelector(
			'script[type="application/ld+json"]',
		)
		const trail = JSON.parse(script?.textContent ?? '')
		expect(trail['@type']).toBe('BreadcrumbList')
		expect(
			trail.itemListElement.map((item: { name: string }) => item.name),
		).toEqual(['Home', title])
	})
})

describe('/shell-check', () => {
	it('is a plain page kept out of search', () => {
		render(<ShellCheck />)
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
			'Static shell check',
		)
		expect(shellMeta.robots).toEqual({ index: false, follow: false })
	})
})

describe('/pipeline-test', () => {
	it('shows the send button and is kept out of search', () => {
		render(<PipelineTestPage />)
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
			'Pipeline test',
		)
		expect(screen.getByTestId('send-test-error')).toBeInTheDocument()
		expect(pipelineMeta.robots).toEqual({ index: false, follow: false })
	})
})

describe('RootLayout', () => {
	it('wraps the page in the header, footer and providers', () => {
		const html = renderToStaticMarkup(
			<RootLayout>
				<p>page body</p>
			</RootLayout>,
		)
		expect(html).toContain('<html lang="en-CA">')
		// Only the sans font: nothing uses font-mono.
		expect(html).toContain('class="geist flex')
		expect(html).not.toContain('geist-mono')
		expect(html).toContain(
			'<main class="flex-grow"><p>page body</p></main>',
		)
		expect(html).toContain('patrick@patmac.ca')
		expect(metadata.title).toEqual({
			default:
				"Pat's PreTrips — Pre-Trip Inspection App for Truck Drivers",
			template: "%s · Pat's PreTrips",
		})
		expect(viewport.themeColor).toHaveLength(2)
	})
})
