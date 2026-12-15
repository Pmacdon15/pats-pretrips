import { ArrowRight, ChevronRight } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** The public guide pages, linked from each other, the footer and home. */
export const GUIDES = [
	{
		href: '/pre-trip-inspection-checklist',
		title: 'Pre-trip inspection checklist',
		desc: 'A walk-around checklist for trucks, tractors and trailers.',
	},
	{
		href: '/dvir-app',
		title: 'Digital DVIR app',
		desc: 'How Pat’s PreTrips records your daily vehicle inspection report.',
	},
] as const

/** Inline JSON-LD; `<` is escaped so the JSON can't close the script tag. */
export function JsonLd({ data }: { data: object }) {
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD built from constants
			dangerouslySetInnerHTML={{
				__html: JSON.stringify(data).replace(/</g, '\\u003c'),
			}}
			type="application/ld+json"
		/>
	)
}

/** Visible breadcrumbs: Home › this page. */
export function Breadcrumbs({ current }: { current: string }) {
	return (
		<nav aria-label="Breadcrumb" className="text-muted-foreground text-sm">
			<ol className="flex flex-wrap items-center gap-1">
				<li>
					<Link className="hover:text-foreground" href="/">
						Home
					</Link>
				</li>
				<li aria-hidden="true">
					<ChevronRight className="size-3.5" />
				</li>
				<li aria-current="page" className="text-foreground">
					{current}
				</li>
			</ol>
		</nav>
	)
}

/** The sign-up call to action at the end of a guide. */
export function SignUpCta({ title, text }: { title: string; text: string }) {
	return (
		<Card className="border-emerald-500/30 bg-emerald-500/5">
			<CardContent className="flex flex-col items-start gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 className="font-bold text-xl tracking-tight">
						{title}
					</h2>
					<p className="mt-1 text-muted-foreground">{text}</p>
				</div>
				<Link
					className={cn(
						buttonVariants({ size: 'lg' }),
						'w-full sm:w-auto',
					)}
					// Typed routes miss the bare path of an optional catch-all.
					href={'/sign-up' as Route}
				>
					Create free account
					<ArrowRight />
				</Link>
			</CardContent>
		</Card>
	)
}

/** Links to the other guides, so each page leads to the rest. */
export function RelatedGuides({ current }: { current: string }) {
	const others = GUIDES.filter((guide) => guide.href !== current)
	return (
		<section aria-labelledby="related-guides">
			<h2
				className="font-bold text-xl tracking-tight"
				id="related-guides"
			>
				Related guides
			</h2>
			<ul className="mt-4 grid gap-3 sm:grid-cols-2">
				{others.map((guide) => (
					<li key={guide.href}>
						<Link
							className="flex h-full flex-col rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent"
							href={guide.href}
						>
							<span className="font-semibold">{guide.title}</span>
							<span className="mt-1 text-muted-foreground text-sm">
								{guide.desc}
							</span>
						</Link>
					</li>
				))}
				<li>
					<Link
						className="flex h-full flex-col rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent"
						href="/"
					>
						<span className="font-semibold">
							Pat&apos;s PreTrips home
						</span>
						<span className="mt-1 text-muted-foreground text-sm">
							Features and plans for drivers and fleets.
						</span>
					</Link>
				</li>
			</ul>
		</section>
	)
}

/** A breadcrumb list for a page one level below the homepage. */
export function breadcrumbJsonLd(siteUrl: string, name: string, path: string) {
	return {
		'@type': 'BreadcrumbList',
		itemListElement: [
			{ '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
			{
				'@type': 'ListItem',
				position: 2,
				name,
				item: `${siteUrl}${path}`,
			},
		],
	}
}
