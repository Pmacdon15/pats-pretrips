import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
	appendPhotos,
	type PendingPhoto,
	PhotoPicker,
} from '@/components/photos/photo-picker'
import { TripPhotos } from '@/components/photos/trip-photos'
import type { DefectPhoto } from '@/lib/db/photos'

const mocks = vi.hoisted(() => ({
	addDefectPhotos: vi.fn(),
	deleteDefectPhoto: vi.fn(),
	toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))
vi.mock('@/lib/actions/photos', () => ({
	addDefectPhotos: mocks.addDefectPhotos,
	deleteDefectPhoto: mocks.deleteDefectPhoto,
}))
vi.mock('sonner', () => ({ toast: mocks.toast }))
// The browser can't decode images in jsdom: photos go up as they are.
vi.mock('@/components/repairs/compress-image', async (original) => ({
	...(await original<typeof import('@/components/repairs/compress-image')>()),
	shrinkPhoto: async (file: File) => file,
}))

beforeEach(() => {
	URL.createObjectURL = vi.fn(() => 'blob:preview')
	URL.revokeObjectURL = vi.fn()
	mocks.addDefectPhotos.mockResolvedValue({ value: [{ id: 9 }] })
	mocks.deleteDefectPhoto.mockResolvedValue({ value: { id: 3 } })
})

const file = (name = 'a.jpg') => new File(['jpg'], name, { type: 'image/jpeg' })

const saved = (over: Partial<DefectPhoto> = {}): DefectPhoto => ({
	id: 3,
	trip_id: 1,
	defect: 'Tires',
	pathname: 'defect-photos/1/photo.jpg',
	content_type: 'image/jpeg',
	size: 100,
	width: 4,
	height: 3,
	source: 'web',
	created_at: '2026-01-01T00:00:00.000Z',
	...over,
})

function Picker({ max = 8 }: { max?: number }) {
	const [photos, setPhotos] = useState<PendingPhoto[]>([])
	return (
		<>
			<PhotoPicker
				defects={['Tires', 'Lights']}
				max={max}
				onChange={setPhotos}
				value={photos}
			/>
			<output data-testid="form">
				{JSON.stringify(
					[...appendPhotos(new FormData(), photos).entries()].map(
						([k, v]) => [k, typeof v === 'string' ? v : v.name],
					),
				)}
			</output>
		</>
	)
}

describe('PhotoPicker', () => {
	it('takes photos, tags them with a defect and removes them', async () => {
		render(<Picker />)
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: { files: [file('a.jpg'), file('b.jpg')] },
			})
		})
		expect(screen.getAllByRole('img')).toHaveLength(2)
		fireEvent.change(screen.getByLabelText('Defect in photo 1'), {
			target: { value: 'Tires' },
		})
		expect(screen.getByTestId('form')).toHaveTextContent(
			'[["photo","a.jpg"],["defect","Tires"],["photo","b.jpg"],["defect",""]]',
		)
		fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }))
		expect(screen.getAllByRole('img')).toHaveLength(1)
		expect(URL.revokeObjectURL).toHaveBeenCalled()
		expect(screen.getByLabelText('Take a defect photo')).toHaveAttribute(
			'capture',
			'environment',
		)
	})

	it('stops at the most photos allowed', async () => {
		render(<Picker max={1} />)
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: { files: [file('a.jpg'), file('b.jpg')] },
			})
		})
		expect(screen.getAllByRole('img')).toHaveLength(1)
		expect(mocks.toast.warning).toHaveBeenCalledWith(
			'Added 1 of 2 photos: a pre-trip keeps 1 at most.',
		)
		expect(
			screen.getByRole('button', { name: /Take photo/ }),
		).toBeDisabled()
	})
})

describe('PhotoPicker limits', () => {
	it('opens the camera or the photo library', () => {
		render(<Picker />)
		const camera = vi.spyOn(
			screen.getByLabelText('Take a defect photo') as HTMLInputElement,
			'click',
		)
		const library = vi.spyOn(
			screen.getByLabelText('Choose defect photos') as HTMLInputElement,
			'click',
		)
		fireEvent.click(screen.getByRole('button', { name: /Take photo/ }))
		fireEvent.click(screen.getByRole('button', { name: /Choose photos/ }))
		expect(camera).toHaveBeenCalled()
		expect(library).toHaveBeenCalled()
	})

	it('ignores files that are not images', async () => {
		render(<Picker />)
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: {
					files: [
						new File(['x'], 'a.pdf', { type: 'application/pdf' }),
					],
				},
			})
		})
		expect(screen.queryByRole('img')).not.toBeInTheDocument()
	})

	it('refuses photos too large to upload together', async () => {
		render(<Picker />)
		const big = new File([new Uint8Array(5 * 1024 * 1024)], 'big.jpg', {
			type: 'image/jpeg',
		})
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: { files: [big] },
			})
		})
		expect(screen.queryByRole('img')).not.toBeInTheDocument()
		expect(mocks.toast.error).toHaveBeenCalledWith(
			'These photos are too large to upload together',
			expect.anything(),
		)
		expect(URL.revokeObjectURL).toHaveBeenCalled()
	})
})

describe('TripPhotos', () => {
	it('shows saved photos through the private route', () => {
		render(
			<TripPhotos
				defects={['Tires']}
				editable={false}
				photos={[saved(), saved({ id: 4, defect: null })]}
				tripId={1}
			/>,
		)
		const [first, second] = screen.getAllByRole('img')
		expect(first).toHaveAttribute('src', '/api/photos/3')
		expect(first).toHaveAttribute('alt', 'Defect 1: Tires')
		expect(second).toHaveAttribute('src', '/api/photos/4')
		expect(screen.getByText('General photo')).toBeInTheDocument()
		// Older than a day: nothing to add or delete.
		expect(screen.queryByRole('button')).not.toBeInTheDocument()
	})

	it('uploads new photos and deletes saved ones while the trip can change', async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(true)
		render(
			<TripPhotos
				defects={['Tires']}
				editable
				photos={[saved()]}
				tripId={1}
			/>,
		)
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: { files: [file()] },
			})
		})
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: /Add 1 photo/ }))
		})
		const form = mocks.addDefectPhotos.mock.calls[0][0] as FormData
		expect(form.get('tripId')).toBe('1')
		// The only defect is picked for a new photo.
		expect(form.getAll('defect')).toEqual(['Tires'])
		expect(mocks.toast.success).toHaveBeenCalledWith('Photo added')

		await act(async () => {
			fireEvent.click(
				screen.getByRole('button', { name: 'Delete photo 1' }),
			)
		})
		expect(mocks.deleteDefectPhoto).toHaveBeenCalledWith(3)
		expect(mocks.toast.success).toHaveBeenCalledWith('Photo deleted')
	})

	it('adds several photos, and keeps a photo the driver didn’t confirm deleting', async () => {
		mocks.addDefectPhotos.mockResolvedValue({
			value: [{ id: 9 }, { id: 10 }],
		})
		vi.spyOn(window, 'confirm').mockReturnValue(false)
		render(
			<TripPhotos
				defects={['Tires', 'Lights']}
				editable
				photos={[saved()]}
				tripId={1}
			/>,
		)
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Choose defect photos'), {
				target: { files: [file('a.jpg'), file('b.jpg')] },
			})
		})
		await act(async () => {
			fireEvent.click(
				screen.getByRole('button', { name: /Add 2 photos/ }),
			)
		})
		expect(mocks.toast.success).toHaveBeenCalledWith('Photos added')
		await act(async () => {
			fireEvent.click(
				screen.getByRole('button', { name: 'Delete photo 1' }),
			)
		})
		expect(mocks.deleteDefectPhoto).not.toHaveBeenCalled()
	})

	it('says why a photo could not be deleted', async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(true)
		mocks.deleteDefectPhoto.mockResolvedValue({ errorMessage: 'Too late' })
		render(
			<TripPhotos defects={[]} editable photos={[saved()]} tripId={1} />,
		)
		await act(async () => {
			fireEvent.click(
				screen.getByRole('button', { name: 'Delete photo 1' }),
			)
		})
		expect(mocks.toast.error).toHaveBeenCalledWith(
			'Could not delete the photo',
			{ description: 'Too late' },
		)
	})

	it('says why photos could not be added', async () => {
		mocks.addDefectPhotos.mockResolvedValue({ errorMessage: 'Too late' })
		render(<TripPhotos defects={[]} editable photos={[]} tripId={1} />)
		expect(
			screen.getByText('No photos on this pre-trip.'),
		).toBeInTheDocument()
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Take a defect photo'), {
				target: { files: [file()] },
			})
		})
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: /Add 1 photo/ }))
		})
		expect(mocks.toast.error).toHaveBeenCalledWith(
			'Could not add the photos',
			{ description: 'Too late' },
		)
	})
})
