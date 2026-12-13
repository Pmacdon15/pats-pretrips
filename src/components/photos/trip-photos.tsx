'use client'
import { Trash2, Upload } from 'lucide-react'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { addDefectPhotos, deleteDefectPhoto } from '@/lib/actions/photos'
import type { DefectPhoto } from '@/lib/db/photos'
import { photoPath } from '@/lib/photos/paths'
import { MAX_PHOTOS_PER_TRIP } from '@/lib/photos/places'
import {
	appendPhotos,
	type PendingPhoto,
	PhotoPicker,
	releasePhotos,
} from './photo-picker'

/**
 * A trip's defect photos: the saved ones (served privately through
 * /api/photos/{id}) and, while the trip can still change, a way to add or
 * delete them.
 */
export function TripPhotos({
	tripId,
	photos,
	defects,
	editable,
}: {
	tripId: number
	photos: DefectPhoto[]
	defects: string[]
	editable: boolean
}) {
	const [pending, setPending] = useState<PendingPhoto[]>([])
	const [uploading, startUpload] = useTransition()
	const [deleting, setDeleting] = useState<number | null>(null)

	const upload = () => {
		const form = appendPhotos(new FormData(), pending)
		form.set('tripId', String(tripId))
		startUpload(async () => {
			const res = await addDefectPhotos(form)
			if ('errorMessage' in res) {
				toast.error('Could not add the photos', {
					description: res.errorMessage,
				})
				return
			}
			releasePhotos(pending)
			setPending([])
			toast.success(
				res.value.length === 1 ? 'Photo added' : 'Photos added',
			)
		})
	}

	const remove = async (photo: DefectPhoto) => {
		if (!window.confirm('Delete this photo? It can’t be brought back.')) {
			return
		}
		setDeleting(photo.id)
		try {
			const res = await deleteDefectPhoto(photo.id)
			if ('errorMessage' in res) {
				toast.error('Could not delete the photo', {
					description: res.errorMessage,
				})
				return
			}
			toast.success('Photo deleted')
		} finally {
			setDeleting(null)
		}
	}

	return (
		<div className="flex flex-col gap-4">
			{photos.length > 0 ? (
				<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
					{photos.map((photo, i) => (
						<li className="flex flex-col gap-1.5" key={photo.id}>
							<a
								className="block overflow-hidden rounded-md border"
								href={photoPath(photo.id)}
								rel="noopener"
								target="_blank"
							>
								{/* biome-ignore lint/performance/noImgElement: a private file, not an optimisable asset */}
								<img
									alt={
										photo.defect
											? `Defect ${i + 1}: ${photo.defect}`
											: `Defect ${i + 1}`
									}
									className="aspect-[4/3] w-full object-cover"
									loading="lazy"
									src={photoPath(photo.id)}
								/>
							</a>
							<div className="flex items-center justify-between gap-2">
								<span className="truncate text-muted-foreground text-xs">
									{photo.defect ?? 'General photo'}
								</span>
								{editable && (
									<Button
										aria-label={`Delete photo ${i + 1}`}
										disabled={deleting === photo.id}
										onClick={() => remove(photo)}
										size="icon"
										type="button"
										variant="ghost"
									>
										<Trash2 />
									</Button>
								)}
							</div>
						</li>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					No photos on this pre-trip.
				</p>
			)}
			{editable && photos.length < MAX_PHOTOS_PER_TRIP && (
				<div className="flex flex-col gap-3 border-t pt-4">
					<PhotoPicker
						defects={defects}
						disabled={uploading}
						max={MAX_PHOTOS_PER_TRIP - photos.length}
						onChange={setPending}
						value={pending}
					/>
					{pending.length > 0 && (
						<Button
							className="h-11 self-start"
							disabled={uploading}
							onClick={upload}
							type="button"
						>
							<Upload />
							{uploading
								? 'Uploading…'
								: `Add ${pending.length} photo${pending.length === 1 ? '' : 's'}`}
						</Button>
					)}
				</div>
			)}
		</div>
	)
}
