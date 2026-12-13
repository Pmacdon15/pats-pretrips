'use client'
import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
	PHOTO_PLACE_LABELS,
	PHOTO_PLACES,
	type PhotoPlace,
	toPhotoPlace,
} from '@/lib/photos/places'

/** Where defect photos go when a pre-trip is emailed. */
export function PhotoPlaceSelect({
	value,
	onChange,
	label = 'Defect photos',
	hint,
}: {
	value: PhotoPlace
	onChange: (value: PhotoPlace) => void
	label?: string
	hint?: string
}) {
	const id = useId()
	return (
		<div className="grid gap-2">
			<Label htmlFor={id}>{label}</Label>
			<select
				className="h-9 rounded-md border bg-background px-3 text-sm sm:max-w-xs"
				id={id}
				onChange={(e) => onChange(toPhotoPlace(e.target.value))}
				value={value}
			>
				{PHOTO_PLACES.map((place) => (
					<option key={place} value={place}>
						{PHOTO_PLACE_LABELS[place]}
					</option>
				))}
			</select>
			{hint && <p className="text-muted-foreground text-xs">{hint}</p>}
		</div>
	)
}
