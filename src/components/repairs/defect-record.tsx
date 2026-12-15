'use client'

import { AlertTriangle, CheckCircle2, ChevronRight, Truck } from 'lucide-react'
import Link from 'next/link'
import { use, useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card'
import {
	type DefectRecord,
	groupOpenDefects,
	type TruckDefects,
} from '@/lib/repairs/status'
import { TripDate } from '../trips/trip-date'
import { RepairSummary } from './repair-summary'
import { useInfiniteList } from './use-infinite-list'

/** Trucks shown at a time; more load as the list scrolls. */
export const TRUCKS_PAGE = 5
/** A truck's trips shown before "Show more". */
export const TRIPS_PAGE = 3
/** Repairs shown at a time; more load as the list scrolls. */
export const REPAIRS_PAGE = 10

const truck = (t: {
	truck_plate: string | null
	make: string
	model: string
}) => [`${t.make} ${t.model}`.trim(), t.truck_plate].filter(Boolean).join(' · ')

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The end of a list: loads the next page when scrolled to, or on a click. */
function LoadMore({
	list,
	label,
}: {
	list: ReturnType<typeof useInfiniteList<unknown>>
	label: string
}) {
	if (!list.hasMore) return null
	return (
		<div className="flex justify-center" ref={list.sentinel}>
			<Button onClick={list.more} size="sm" variant="ghost">
				Show more {label} ({list.remaining})
			</Button>
		</div>
	)
}

/** One truck's open defects, each with the driver's notes, then its trips. */
function TruckCard({ group }: { group: TruckDefects }) {
	const trips = useInfiniteList(group.trips, TRIPS_PAGE)
	const count = group.defects.reduce((n, d) => n + d.trips.length, 0)

	return (
		<li className="flex flex-col gap-3 rounded-lg border p-3">
			<div className="flex min-w-0 items-center gap-2">
				<Truck className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate font-semibold">{truck(group)}</span>
			</div>
			<p className="-mt-2 text-muted-foreground text-xs">
				{count} open on {plural(group.trips.length, 'trip')}
			</p>

			<ul className="flex flex-col gap-2">
				{group.defects.map((d) => (
					<li
						className="flex flex-col gap-1 rounded-md bg-muted/40 p-2"
						key={d.defect}
					>
						<span className="flex flex-wrap items-center gap-2 font-medium">
							{d.defect}
							<Badge variant="warning">Open</Badge>
							{d.trips.length > 1 && (
								<span className="text-muted-foreground text-xs">
									on {plural(d.trips.length, 'trip')}
								</span>
							)}
						</span>
						{d.notes.length > 0 && (
							<ul className="flex flex-col gap-0.5 text-muted-foreground text-sm">
								{d.notes.map((n) => (
									<li className="break-words" key={n.text}>
										“{n.text}”
										{n.count > 1 && (
											<span className="ml-1 text-xs">
												×{n.count}
											</span>
										)}
									</li>
								))}
							</ul>
						)}
					</li>
				))}
			</ul>

			<ul className="flex flex-col divide-y rounded-md border">
				{trips.visible.map((t) => (
					<li key={t.trip_id}>
						<Link
							className="flex items-center justify-between gap-3 p-2 text-sm hover:bg-muted/50"
							href={`/pretrip/${t.trip_id}#repairs`}
						>
							<span className="flex min-w-0 flex-col">
								<TripDate date={t.trip_date} />
								<span className="truncate text-muted-foreground text-xs">
									{t.defects.join(', ')}
								</span>
							</span>
							<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
						</Link>
					</li>
				))}
			</ul>
			{trips.hasMore && (
				<Button onClick={trips.more} size="sm" variant="ghost">
					Show more trips ({trips.remaining})
				</Button>
			)}
		</li>
	)
}

/** Every defect the driver reported: the open ones, then the repaired ones. */
export function DefectRecordView({
	recordPromise,
}: {
	recordPromise: Promise<DefectRecord>
}) {
	const { open, repaired } = use(recordPromise)
	const trucks = useMemo(() => groupOpenDefects(open), [open])
	const truckList = useInfiniteList(trucks, TRUCKS_PAGE)
	const repairList = useInfiniteList(repaired, REPAIRS_PAGE)

	return (
		<div className="flex flex-col gap-6">
			<p className="-mt-4 text-muted-foreground text-sm">
				{open.length} open
				{trucks.length > 0 && ` on ${plural(trucks.length, 'truck')}`} ·{' '}
				{repaired.length} repaired
			</p>

			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<AlertTriangle className="size-5 text-warning-foreground" />
						Open defects
					</CardTitle>
					<CardDescription>
						Reported on a pre-trip and not marked repaired yet,
						grouped by truck. Open a trip to mark one repaired.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{open.length === 0 ? (
						<Badge className="text-sm" variant="success">
							<CheckCircle2 />
							No open defects
						</Badge>
					) : (
						<div className="flex flex-col gap-3">
							<ul className="flex flex-col gap-3">
								{truckList.visible.map((g) => (
									<TruckCard group={g} key={g.key} />
								))}
							</ul>
							<LoadMore label="trucks" list={truckList} />
						</div>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<CheckCircle2 className="size-5 text-accent-foreground" />
						Repaired defects
					</CardTitle>
					<CardDescription>
						Who fixed each one, when, the invoice and their
						signature.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{repaired.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No repairs recorded yet.
						</p>
					) : (
						<div className="flex flex-col gap-3">
							<ul className="flex flex-col divide-y rounded-lg border">
								{repairList.visible.map((r) => (
									<li
										className="flex flex-col gap-3 p-3"
										key={r.id}
									>
										<div className="flex flex-wrap items-center justify-between gap-2">
											<span className="flex items-center gap-2 font-medium">
												{r.defect}
												<Badge variant="success">
													<CheckCircle2 />
													Repaired
												</Badge>
											</span>
											<Link
												className="text-muted-foreground text-xs underline-offset-4 hover:underline"
												href={`/pretrip/${r.trip_id}#repairs`}
											>
												Found on{' '}
												<TripDate date={r.trip_date} />{' '}
												· {truck(r)}
											</Link>
										</div>
										<RepairSummary repair={r} />
									</li>
								))}
							</ul>
							<LoadMore label="repairs" list={repairList} />
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
