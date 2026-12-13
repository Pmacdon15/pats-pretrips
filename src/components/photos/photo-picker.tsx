'use client'
import { Camera, ImagePlus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
	formatBytes,
	MAX_UPLOAD_BYTES,
	shrinkPhoto,
} from '@/components/repairs/compress-image'
import { Button } from '@/components/ui/button'

/** A photo picked on this device, not uploaded yet. */
export type PendingPhoto = {
	key: string
	file: File
	/** An object URL for the thumbnail. */
	preview: string
	/** One of the trip's defects, or '' for a general photo. */
	defect: string
}

/** The pending photos as the FormData entries the server reads (see photoUploadsFromForm). */
export function appendPhotos(form: FormData, photos: PendingPhoto[]) {
	for (const photo of photos) {
		form.append('photo', photo.file)
		form.append('defect', photo.defect)
	}
	return form
}

/** Frees the thumbnails' object URLs. */
export function releasePhotos(photos: PendingPhoto[]) {
	for (const photo of photos) URL.revokeObjectURL(photo.preview)
}

/**
 * Take or choose defect photos, each optionally tagged with a defect. Photos
 * are shrunk here before they're uploaded; the server compresses them again.
 */
export function PhotoPicker({
	value,
	onChange,
	defects,
	max,
	disabled = false,
}: {
	value: PendingPhoto[]
	onChange: (photos: PendingPhoto[]) => void
	/** The defects a photo can be tagged with. */
	defects: string[]
	/** Most photos that can still be added. */
	max: number
	disabled?: boolean
}) {
	const cameraRef = useRef<HTMLInputElement>(null)
	const libraryRef = useRef<HTMLInputElement>(null)
	const [busy, setBusy] = useState(false)
	const id = useId()

	// Free the thumbnails when the picker goes away.
	const latest = useRef(value)
	latest.current = value
	useEffect(() => () => releasePhotos(latest.current), [])

	const add = async (list: FileList) => {
		const files = Array.from(list).filter((f) =>
			f.type.startsWith('image/'),
		)
		if (files.length === 0) return
		const room = max - value.length
		if (files.length > room) {
			toast.warning(
				`Added ${room} of ${files.length} photos: a pre-trip keeps ${max} at most.`,
			)
		}
		setBusy(true)
		try {
			const added: PendingPhoto[] = []
			for (const file of files.slice(0, Math.max(0, room))) {
				const small = await shrinkPhoto(file)
				added.push({
					key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
					file: small,
					preview: URL.createObjectURL(small),
					defect: defects.length === 1 ? defects[0] : '',
				})
			}
			const next = [...value, ...added]
			const total = next.reduce((sum, p) => sum + p.file.size, 0)
			if (total > MAX_UPLOAD_BYTES) {
				releasePhotos(added)
				toast.error('These photos are too large to upload together', {
					description: `${formatBytes(total)} of at most ${formatBytes(MAX_UPLOAD_BYTES)}. Upload fewer at a time.`,
				})
				return
			}
			onChange(next)
		} finally {
			setBusy(false)
		}
	}

	const remove = (key: string) => {
		releasePhotos(value.filter((p) => p.key === key))
		onChange(value.filter((p) => p.key !== key))
	}

	const full = value.length >= max

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap gap-2">
				<Button
					className="h-11"
					disabled={disabled || busy || full}
					onClick={() => cameraRef.current?.click()}
					type="button"
					variant="outline"
				>
					<Camera /> Take photo
				</Button>
				<Button
					className="h-11"
					disabled={disabled || busy || full}
					onClick={() => libraryRef.current?.click()}
					type="button"
					variant="outline"
				>
					<ImagePlus /> Choose photos
				</Button>
				<input
					accept="image/*"
					aria-label="Take a defect photo"
					capture="environment"
					className="hidden"
					onChange={(e) => {
						// A file input always has a list, empty when nothing was picked.
						add(e.target.files as FileList)
						e.target.value = ''
					}}
					ref={cameraRef}
					type="file"
				/>
				<input
					accept="image/*"
					aria-label="Choose defect photos"
					className="hidden"
					multiple
					onChange={(e) => {
						// A file input always has a list, empty when nothing was picked.
						add(e.target.files as FileList)
						e.target.value = ''
					}}
					ref={libraryRef}
					type="file"
				/>
			</div>
			{busy && (
				<p className="text-muted-foreground text-xs">
					Preparing photos…
				</p>
			)}
			{value.length > 0 && (
				<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
					{value.map((photo, i) => (
						<li
							className="flex flex-col gap-1.5 rounded-md border p-2"
							key={photo.key}
						>
							<div className="relative">
								{/* biome-ignore lint/performance/noImgElement: a local object URL */}
								<img
									alt={`Defect ${i + 1}`}
									className="aspect-[4/3] w-full rounded object-cover"
									src={photo.preview}
								/>
								<button
									aria-label={`Remove photo ${i + 1}`}
									className="absolute top-1 right-1 rounded-full bg-background/90 p-1 shadow"
									disabled={disabled}
									onClick={() => remove(photo.key)}
									type="button"
								>
									<X className="size-4" />
								</button>
							</div>
							{defects.length > 0 && (
								<select
									aria-label={`Defect in photo ${i + 1}`}
									className="h-9 rounded-md border bg-background px-2 text-sm"
									disabled={disabled}
									id={`${id}-${photo.key}`}
									onChange={(e) =>
										onChange(
											value.map((p) =>
												p.key === photo.key
													? {
															...p,
															defect: e.target
																.value,
														}
													: p,
											),
										)
									}
									value={photo.defect}
								>
									<option value="">General photo</option>
									{defects.map((d) => (
										<option key={d} value={d}>
											{d}
										</option>
									))}
								</select>
							)}
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
