import {
	Building2,
	Camera,
	ClipboardCheck,
	Gauge,
	History,
	Mail,
	MapPin,
	MessageSquareText,
	PenLine,
	Truck,
	UserRound,
	Users,
	Wrench,
} from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import {
	Breadcrumbs,
	breadcrumbJsonLd,
	JsonLd,
	RelatedGuides,
	SignUpCta,
} from '@/components/guides/guide-parts'
import { Card, CardContent } from '@/components/ui/card'
import { MAX_PHOTOS_PER_TRIP } from '@/lib/photos/places'
import { SITE_NAME, SITE_URL } from '@/lib/site'
import { defects } from '@/lib/utils-defects'

const PATH = '/dvir-app'
const TITLE = 'DVIR App for Truck Drivers: Digital Pre-Trip Inspection Reports'
const DESCRIPTION =
	'Use Pat’s PreTrips as your digital daily vehicle inspection report (DVIR): record carrier, vehicle, plates, odometer, defects, photos and remarks, sign on your phone and email the PDF to dispatch.'

export const metadata: Metadata = {
	title: TITLE,
	description: DESCRIPTION,
	alternates: { canonical: PATH },
	openGraph: {
		type: 'website',
		siteName: SITE_NAME,
		locale: 'en_CA',
		title: TITLE,
		description: DESCRIPTION,
		url: PATH,
	},
	twitter: {
		card: 'summary_large_image',
		title: TITLE,
		description: DESCRIPTION,
	},
}

const jsonLd = {
	'@context': 'https://schema.org',
	'@graph': [breadcrumbJsonLd(SITE_URL, 'DVIR app', PATH)],
}

/** Each one checked against the pre-trip form and its features. */
const records = [
	{
		icon: Building2,
		title: 'Carrier',
		desc: 'The carrier’s name and address. Save the carriers you drive for and pick one instead of typing it.',
	},
	{
		icon: MapPin,
		title: 'Inspection location',
		desc: 'Where you did the inspection, filled in from your phone’s location. You can always type it yourself.',
	},
	{
		icon: Truck,
		title: 'Truck and trailers',
		desc: 'Make, model and plate of the truck, and the plates of up to two trailers. Save your units to fill them in with one tap.',
	},
	{
		icon: Gauge,
		title: 'Odometer',
		desc: 'The odometer reading in kilometres at the time of the inspection.',
	},
	{
		icon: ClipboardCheck,
		title: 'Defects',
		desc: `Tap from ${defects.length} defect categories, from air brakes and lights to tires and coupling devices, or record that none were found.`,
	},
	{
		icon: Camera,
		title: 'Defect photos',
		desc: `Take up to ${MAX_PHOTOS_PER_TRIP} photos of defects with each pre-trip. They’re stored privately, and can go in the emailed PDF.`,
	},
	{
		icon: MessageSquareText,
		title: 'Remarks',
		desc: 'Notes in your own words, with a one-tap “nothing to report” when the unit is clean.',
	},
	{
		icon: PenLine,
		title: 'Signature',
		desc: 'Sign on the screen with your finger, and save your signature to reuse on the next pre-trip.',
	},
	{
		icon: Mail,
		title: 'Email to dispatch',
		desc: 'On a paid plan, each pre-trip can be emailed as a PDF to dispatch, your safety manager or yourself.',
	},
]

const steps = [
	{
		title: 'Create a free account',
		desc: 'Sign up with Google or your email. It works in any phone’s browser, and you can add it to your home screen like an app.',
	},
	{
		title: 'Fill in the trip details',
		desc: 'Pick your carrier and your truck, or type them in. The inspection address fills itself in; add the odometer and trailer plates.',
	},
	{
		title: 'Do your walk-around and flag defects',
		desc: 'Tap any defects you find, take photos of them and add your remarks. Nothing wrong? Mark the unit clean in one tap.',
	},
	{
		title: 'Sign and save',
		desc: 'Sign on the screen and save. The pre-trip goes into your history, and on a paid plan it can be emailed as a PDF straight away.',
	},
]

const audiences = [
	{
		icon: UserRound,
		title: 'Owner-operators',
		desc: 'Keep your own inspection records on your phone instead of a paper book, with every past pre-trip easy to pull up.',
	},
	{
		icon: Users,
		title: 'Small fleets',
		desc: 'Set up an organization so your drivers share the fleet’s vehicles, carriers and email settings, and dispatch gets each pre-trip by email.',
	},
	{
		icon: Truck,
		title: 'Company drivers',
		desc: 'Do your daily inspection in a few minutes, then send it to whoever your carrier needs it to go to.',
	},
]

export default function Page() {
	return (
		<article className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-4 py-10 sm:py-14">
			<JsonLd data={jsonLd} />
			<header className="flex flex-col gap-4">
				<Breadcrumbs current="DVIR app" />
				<h1 className="font-extrabold text-3xl tracking-tight sm:text-4xl">
					A DVIR app built for truck drivers
				</h1>
				<p className="text-lg text-muted-foreground">
					Pat&apos;s PreTrips is a digital daily vehicle inspection
					report (DVIR) and pre-trip app. Record your inspection on
					your phone, flag defects, sign it, and keep a clean history
					of every trip, without the paper logbook.
				</p>
			</header>

			<section className="flex flex-col gap-5">
				<h2 className="font-bold text-2xl tracking-tight">
					What each inspection report records
				</h2>
				<ul className="grid gap-4 sm:grid-cols-2">
					{records.map((record) => (
						<li
							className="rounded-xl border bg-card p-5 shadow-sm"
							key={record.title}
						>
							<div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
								<record.icon className="size-5" />
							</div>
							<h3 className="font-semibold">{record.title}</h3>
							<p className="mt-1 text-muted-foreground text-sm">
								{record.desc}
							</p>
						</li>
					))}
				</ul>
			</section>

			<section className="flex flex-col gap-5">
				<h2 className="font-bold text-2xl tracking-tight">
					How it works
				</h2>
				<ol className="flex flex-col gap-4">
					{steps.map((step, i) => (
						<li key={step.title}>
							<Card>
								<CardContent className="flex gap-4">
									<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 font-bold text-white dark:bg-emerald-500">
										{i + 1}
									</span>
									<div>
										<h3 className="font-semibold">
											{step.title}
										</h3>
										<p className="mt-1 text-muted-foreground text-sm">
											{step.desc}
										</p>
									</div>
								</CardContent>
							</Card>
						</li>
					))}
				</ol>
				<p className="text-muted-foreground leading-relaxed">
					Not sure what to check on the walk-around? Use our{' '}
					<Link
						className="font-medium text-foreground underline underline-offset-4"
						href="/pre-trip-inspection-checklist"
					>
						pre-trip inspection checklist
					</Link>
					. It uses the same defect categories as the app.
				</p>
			</section>

			<section className="flex flex-col gap-5">
				<h2 className="font-bold text-2xl tracking-tight">
					After the inspection
				</h2>
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="rounded-xl border bg-card p-5 shadow-sm">
						<h3 className="flex items-center gap-2 font-semibold">
							<Wrench className="size-4 text-emerald-600 dark:text-emerald-400" />
							On-route defects and repairs
						</h3>
						<p className="mt-1 text-muted-foreground text-sm">
							Found something after you rolled out? Add defects
							and remarks to the trip for 24 hours. When a defect
							is fixed, mark it repaired with who fixed it, the
							invoice and a signature.
						</p>
					</div>
					<div className="rounded-xl border bg-card p-5 shadow-sm">
						<h3 className="flex items-center gap-2 font-semibold">
							<History className="size-4 text-emerald-600 dark:text-emerald-400" />
							Your full history
						</h3>
						<p className="mt-1 text-muted-foreground text-sm">
							Every pre-trip is saved, with a record of open and
							repaired defects, ready when someone asks to see it.
						</p>
					</div>
				</div>
			</section>

			<section className="flex flex-col gap-5">
				<h2 className="font-bold text-2xl tracking-tight">
					Who it’s for
				</h2>
				<ul className="grid gap-4 sm:grid-cols-3">
					{audiences.map((audience) => (
						<li
							className="rounded-xl border bg-card p-5 shadow-sm"
							key={audience.title}
						>
							<audience.icon className="mb-3 size-5 text-emerald-600 dark:text-emerald-400" />
							<h3 className="font-semibold">{audience.title}</h3>
							<p className="mt-1 text-muted-foreground text-sm">
								{audience.desc}
							</p>
						</li>
					))}
				</ul>
				<p className="text-muted-foreground leading-relaxed">
					Pre-trips are free. Emailing them as PDFs is on a paid plan,
					for a driver or a whole organization:{' '}
					<Link
						className="font-medium text-foreground underline underline-offset-4"
						href="/#pricing"
					>
						see the plans
					</Link>
					.
				</p>
			</section>

			<SignUpCta
				text="Start your first digital pre-trip in a few minutes."
				title="Try Pat’s PreTrips free"
			/>

			<RelatedGuides current={PATH} />
		</article>
	)
}
