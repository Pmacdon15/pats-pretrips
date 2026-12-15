import { CheckSquare, Info } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { CHECKLIST } from '@/components/guides/checklist-data'
import {
	Breadcrumbs,
	breadcrumbJsonLd,
	JsonLd,
	RelatedGuides,
	SignUpCta,
} from '@/components/guides/guide-parts'
import { Badge } from '@/components/ui/badge'
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card'
import { SITE_NAME, SITE_URL } from '@/lib/site'

const PATH = '/pre-trip-inspection-checklist'
const TITLE = 'Pre-Trip Inspection Checklist for Truck Drivers (Canada)'
const DESCRIPTION =
	'A complete walk-around pre-trip inspection checklist for trucks, tractors and trailers: air brakes, lights, tires and wheels, coupling, steering, suspension, cab and emergency equipment.'

export const metadata: Metadata = {
	title: TITLE,
	description: DESCRIPTION,
	alternates: { canonical: PATH },
	openGraph: {
		type: 'article',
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
	'@graph': [
		breadcrumbJsonLd(SITE_URL, 'Pre-trip inspection checklist', PATH),
		{
			'@type': 'Article',
			headline: TITLE,
			description: DESCRIPTION,
			url: `${SITE_URL}${PATH}`,
			mainEntityOfPage: `${SITE_URL}${PATH}`,
			inLanguage: 'en-CA',
			image: `${SITE_URL}/opengraph-image.png`,
			author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
			publisher: {
				'@type': 'Organization',
				name: SITE_NAME,
				url: SITE_URL,
			},
			about: ['Pre-trip inspection', 'Daily vehicle inspection report'],
		},
	],
}

export default function Page() {
	return (
		<article className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:py-14">
			<JsonLd data={jsonLd} />
			<header className="flex flex-col gap-4">
				<Breadcrumbs current="Pre-trip inspection checklist" />
				<h1 className="font-extrabold text-3xl tracking-tight sm:text-4xl">
					Pre-trip inspection checklist for truck drivers
				</h1>
				<p className="text-lg text-muted-foreground">
					A walk-around checklist for your tractor or straight truck
					and every trailer, in the order most drivers work through
					it. Use it to make sure nothing gets missed, then write up
					what you find in your daily inspection report.
				</p>
			</header>

			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<Info className="size-5 text-emerald-600 dark:text-emerald-400" />
						Inspections in Canada: NSC Standard 13
					</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-3 text-muted-foreground leading-relaxed">
					<p>
						In Canada, daily trip inspections of commercial vehicles
						fall under National Safety Code (NSC) Standard 13. Its
						Schedule 1 lists what to inspect on trucks, tractors and
						trailers, and sorts defects into minor defects, which
						you report and have repaired, and major defects, which
						mean the vehicle can’t be driven until they are fixed.
					</p>
					<p>
						Each province and territory puts the standard into its
						own rules, and buses and motor coaches use a different
						schedule. Always follow your jurisdiction’s schedule and
						your carrier’s procedures. This checklist is a practical
						guide, not a substitute for them.
					</p>
				</CardContent>
			</Card>

			<nav aria-labelledby="checklist-contents">
				<h2
					className="font-bold text-2xl tracking-tight"
					id="checklist-contents"
				>
					The checklist
				</h2>
				<ol className="mt-4 grid gap-2 sm:grid-cols-2">
					{CHECKLIST.map((section, i) => (
						<li key={section.id}>
							<a
								className="text-muted-foreground hover:text-foreground hover:underline"
								href={`#${section.id}`}
							>
								{i + 1}. {section.title}
							</a>
						</li>
					))}
				</ol>
			</nav>

			<div className="flex flex-col gap-6">
				{CHECKLIST.map((section) => (
					<Card
						aria-labelledby={`${section.id}-title`}
						className="scroll-mt-20"
						id={section.id}
						key={section.id}
					>
						<CardHeader>
							<h3
								className="flex items-center gap-3 font-semibold text-lg tracking-tight"
								id={`${section.id}-title`}
							>
								<span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
									<section.icon className="size-5" />
								</span>
								{section.title}
							</h3>
							<CardDescription>{section.intro}</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-4">
							<ul className="flex flex-col gap-2.5">
								{section.items.map((item) => (
									<li className="flex gap-2.5" key={item}>
										<CheckSquare className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
										<span>{item}</span>
									</li>
								))}
							</ul>
							{section.categories.length > 0 && (
								<div className="flex flex-wrap items-center gap-1.5">
									<span className="text-muted-foreground text-xs">
										Flag in the app as:
									</span>
									{section.categories.map((category) => (
										<Badge key={category}>{category}</Badge>
									))}
								</div>
							)}
						</CardContent>
					</Card>
				))}
			</div>

			<section className="flex flex-col gap-3">
				<h2 className="font-bold text-2xl tracking-tight">
					When you find a defect
				</h2>
				<p className="text-muted-foreground leading-relaxed">
					Write it up on your inspection report, tell your carrier,
					and decide with them whether the vehicle can go: a major
					defect keeps it parked until it’s repaired. Defects you find
					later in the day get added to the same report.
				</p>
				<h3 className="font-semibold text-lg">
					What a trip inspection report usually records
				</h3>
				<ul className="ml-5 list-disc space-y-1 text-muted-foreground">
					<li>The carrier, and where and when you inspected</li>
					<li>The plates of the truck and every trailer</li>
					<li>The odometer reading</li>
					<li>Any defects found, or that none were found</li>
					<li>Your name and signature</li>
				</ul>
				<p className="text-muted-foreground leading-relaxed">
					Check your jurisdiction’s schedule for exactly what your
					report must include and how long you must keep it.
				</p>
			</section>

			<section className="flex flex-col gap-3">
				<h2 className="font-bold text-2xl tracking-tight">
					Do this checklist on your phone
				</h2>
				<p className="text-muted-foreground leading-relaxed">
					Pat&apos;s PreTrips turns this walk-around into a digital
					daily vehicle inspection report. Tap the same defect
					categories listed above, add photos and remarks, sign, and
					keep every report on your phone.{' '}
					<Link
						className="font-medium text-foreground underline underline-offset-4"
						href="/dvir-app"
					>
						See how the DVIR app works
					</Link>
					.
				</p>
			</section>

			<SignUpCta
				text="Record your next pre-trip in a few minutes. Pre-trips are free."
				title="Ready for your next walk-around?"
			/>

			<RelatedGuides current={PATH} />
		</article>
	)
}
