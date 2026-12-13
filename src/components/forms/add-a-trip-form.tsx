'use client'
import { useForm } from '@tanstack/react-form'
import { CircleCheck, LocateFixed } from 'lucide-react'
import { startTransition, useEffect, useRef, useState } from 'react'
import type { z } from 'zod'
import { DefectPicker } from '@/components/add-defect/defect-picker'
import { CarrierPicker } from '@/components/carriers/carrier-picker'
import {
	appendPhotos,
	type PendingPhoto,
	PhotoPicker,
	releasePhotos,
} from '@/components/photos/photo-picker'
import { DriverSignatureField } from '@/components/signature/driver-signature-field'
import {
	SaveTrailersHint,
	TrailerPicker,
} from '@/components/trailers/trailer-picker'
import { VehiclePicker } from '@/components/vehicles/vehicle-picker'
import { useGetAddress, useGetLocation } from '@/lib/hooks/hooks'
import { useAddTrip } from '@/lib/mutations/mutations'
import { MAX_PHOTOS_PER_TRIP } from '@/lib/photos/places'
import {
	ADDRESS_MAX,
	CARRIER_MAX,
	MAKE_MODEL_MAX,
	PLATE_MAX,
	REMARKS_MAX,
} from '@/lib/trip-limits'
import type { Trip, TripsAction } from '@/lib/types/types'
import { parseDefects } from '@/lib/utils-defects'
import { schemaAddTripForm } from '@/lib/ZOD/schemas'
import { Button } from '../ui/button'
import { ControlledTextArea } from './controlled-text-area'
import { ControlledTextInput } from './controlled-text-input'

type TripForm = z.infer<typeof schemaAddTripForm>

/** The remark filled in when the driver finds nothing wrong. */
export const NOTHING_TO_REPORT =
	'Nothing to report. No defects found during the inspection.'

export default function AddTripForm({
	onDone,
	setOptimisticCurrentTrips,
}: {
	onDone: () => void
	setOptimisticCurrentTrips: (action: TripsAction) => void
}) {
	const { mutateAsync } = useAddTrip()
	const { location, status: locationStatus } = useGetLocation()
	const { data: addressData, isFetching: isFetchingAddress } = useGetAddress(
		location?.latitude ?? 0,
		location?.longitude ?? 0,
	)
	const formattedAddress = addressData?.data?.results?.[0]?.formatted_address
	// Bumped after each save or cancel, so the pickers and the signature box
	// start empty again. The form stays mounted while hidden, so without this
	// a picker would still show the last vehicle over cleared fields.
	const [saves, setSaves] = useState(0)
	const formRef = useRef<HTMLFormElement>(null)
	// Defect photos, uploaded with the pre-trip when it's saved.
	const [photos, setPhotos] = useState<PendingPhoto[]>([])

	const form = useForm({
		defaultValues: {
			carrier: '',
			carrierAddress: '',
			inspectionAddress: '',
			make: '',
			model: '',
			odometer: 0,
			truckPlate: '',
			trailerPlateA: '',
			trailerPlateB: '',
			defects: '',
			remarks: '',
			signature: '',
			saveSignature: true,
		} as TripForm,
		validators: {
			onChange: schemaAddTripForm,
			onSubmit: schemaAddTripForm,
		},
		onSubmit: async ({ value }) => {
			handleAddTrip(value)
		},
		// On a phone the Save button sits far below most fields, so an error
		// shown up the page is out of sight and the tap seems to do nothing.
		// Bring the first field that needs fixing into view instead.
		onSubmitInvalid: () => {
			const root = formRef.current as HTMLFormElement
			// Wait a tick so the fields have rendered their errors. The note by
			// the Save button always shows, so there is always somewhere to go.
			setTimeout(() => {
				const first = root.querySelector(
					'[aria-invalid="true"], [role="alert"], [data-save-hint]',
				) as HTMLElement
				first.scrollIntoView({ behavior: 'smooth', block: 'center' })
				if (first.matches('input, textarea, select')) {
					first.focus({ preventScroll: true })
				}
			}, 0)
		},
	})

	// Fill the inspection address from GPS once it resolves, without
	// overwriting anything the driver already typed.
	useEffect(() => {
		if (formattedAddress && !form.getFieldValue('inspectionAddress')) {
			form.setFieldValue('inspectionAddress', formattedAddress)
		}
	}, [formattedAddress, form])

	const handleAddTrip = (formData: TripForm) => {
		const newTrip: Trip = {
			tripid: -Date.now(),
			driveremail: '',
			carrier: formData.carrier,
			carrieraddress: formData.carrierAddress,
			inspectionaddress: formData.inspectionAddress,
			make: formData.make,
			model: formData.model,
			odometer: formData.odometer,
			truckplate: formData.truckPlate,
			trailerplatea: formData.trailerPlateA,
			trailerplateb: formData.trailerPlateB,
			date: new Date(),
			defects: formData.defects,
			remarks: formData.remarks,
			signed_at: new Date(),
			pending: true,
		}

		// Keep the transition open until the save finishes so the optimistic
		// row stays visible. Errors are already reported by the mutation's toast.
		const photoForm = photos.length
			? appendPhotos(new FormData(), photos)
			: undefined
		startTransition(async () => {
			setOptimisticCurrentTrips({ type: 'ADD', payload: newTrip })
			await mutateAsync({ data: formData, photos: photoForm }).catch(
				() => {},
			)
		})
		releasePhotos(photos)
		setPhotos([])
		form.reset()
		setSaves((n) => n + 1)
		if (formattedAddress) {
			form.setFieldValue('inspectionAddress', formattedAddress)
		}
		onDone()
	}

	const locationHint =
		locationStatus === 'denied'
			? 'Location access is off — enter the address manually.'
			: isFetchingAddress || locationStatus === 'loading'
				? 'Finding your location…'
				: formattedAddress
					? 'Filled in from your current location.'
					: undefined

	return (
		<form
			className="flex flex-col gap-8"
			noValidate
			onSubmit={(e) => {
				e.preventDefault()
				e.stopPropagation()
				form.handleSubmit()
			}}
			ref={formRef}
		>
			<FormSection title="Carrier">
				<CarrierPicker
					key={saves}
					onPick={(c) => {
						form.setFieldValue('carrier', c.name)
						form.setFieldValue('carrierAddress', c.address)
					}}
				/>
				<div className="grid gap-4 sm:grid-cols-2">
					<ControlledTextInput
						form={form}
						label="Carrier"
						maxLength={CARRIER_MAX}
						name="carrier"
						placeholder="Company name"
					/>
					<ControlledTextInput
						form={form}
						label="Carrier address"
						maxLength={ADDRESS_MAX}
						name="carrierAddress"
						placeholder="123 North N St, Calgary AB"
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<ControlledTextInput
						form={form}
						label="Inspection address"
						maxLength={ADDRESS_MAX}
						name="inspectionAddress"
						placeholder="Where are you doing the inspection?"
						showCopyButton
					/>
					{locationHint && (
						<p className="flex items-center gap-1.5 text-muted-foreground text-xs">
							<LocateFixed className="size-3.5" />
							{locationHint}
						</p>
					)}
				</div>
			</FormSection>

			<FormSection title="Vehicle">
				<form.Subscribe
					selector={(state) => ({
						make: state.values.make,
						model: state.values.model,
						truckPlate: state.values.truckPlate,
					})}
				>
					{(current) => (
						<VehiclePicker
							current={current}
							onPick={(v) => {
								form.setFieldValue('make', v.make)
								form.setFieldValue('model', v.model)
								form.setFieldValue(
									'truckPlate',
									v.truck_plate ?? '',
								)
							}}
						/>
					)}
				</form.Subscribe>
				<div className="grid gap-4 sm:grid-cols-3">
					<ControlledTextInput
						form={form}
						label="Make"
						maxLength={MAKE_MODEL_MAX}
						name="make"
						placeholder="e.g. Freightliner"
					/>
					<ControlledTextInput
						form={form}
						label="Model"
						maxLength={MAKE_MODEL_MAX}
						name="model"
						placeholder="e.g. Cascadia"
					/>
					<ControlledTextInput
						form={form}
						label="Odometer"
						name="odometer"
						placeholder="km"
						type="number"
					/>
				</div>
				<div className="grid gap-4 sm:grid-cols-3">
					<ControlledTextInput
						autoCapitalize="characters"
						form={form}
						label="Truck plate"
						maxLength={PLATE_MAX}
						name="truckPlate"
						optional
					/>
				</div>
			</FormSection>

			<FormSection title="Trailers">
				<SaveTrailersHint />
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="flex flex-col gap-4">
						<TrailerPicker
							key={saves}
							label="Saved trailer"
							onPick={(t) =>
								form.setFieldValue('trailerPlateA', t.plate)
							}
						/>
						<ControlledTextInput
							autoCapitalize="characters"
							form={form}
							label="Trailer plate"
							maxLength={PLATE_MAX}
							name="trailerPlateA"
							optional
						/>
					</div>
					<div className="flex flex-col gap-4">
						<TrailerPicker
							key={saves}
							label="Saved trailer B"
							onPick={(t) =>
								form.setFieldValue('trailerPlateB', t.plate)
							}
						/>
						<ControlledTextInput
							autoCapitalize="characters"
							form={form}
							label="Trailer B plate"
							maxLength={PLATE_MAX}
							name="trailerPlateB"
							optional
						/>
					</div>
				</div>
			</FormSection>

			<FormSection title="Inspection">
				<form.Field name="defects">
					{(field) => (
						<DefectPicker
							onChange={(v) => field.handleChange(v)}
							value={field.state.value}
						/>
					)}
				</form.Field>
				<form.Subscribe
					selector={(state) => ({
						defects: state.values.defects,
						remarks: state.values.remarks,
					})}
				>
					{({ defects, remarks }) =>
						!defects.trim() && (
							<Button
								className="h-11 self-start"
								disabled={remarks === NOTHING_TO_REPORT}
								onClick={() =>
									form.setFieldValue(
										'remarks',
										NOTHING_TO_REPORT,
									)
								}
								type="button"
								variant="outline"
							>
								<CircleCheck />
								Nothing to report
							</Button>
						)
					}
				</form.Subscribe>
				<ControlledTextArea
					form={form}
					label="Remarks"
					maxLength={REMARKS_MAX}
					name="remarks"
					placeholder="Anything worth noting about the inspection"
				/>
			</FormSection>

			<FormSection title="Defect photos (optional)">
				<p className="-mt-2 text-muted-foreground text-xs">
					Take a picture of anything you found. Only you can see them;
					they can go in the PDF and the email.
				</p>
				<form.Subscribe selector={(state) => state.values.defects}>
					{(defects) => (
						<PhotoPicker
							defects={parseDefects(defects)}
							max={MAX_PHOTOS_PER_TRIP}
							onChange={setPhotos}
							value={photos}
						/>
					)}
				</form.Subscribe>
			</FormSection>

			<FormSection title="Sign">
				<form.Field name="signature">
					{(field) => (
						<form.Field name="saveSignature">
							{(saveField) => (
								<DriverSignatureField
									error={
										form.state.submissionAttempts > 0
											? field.state.meta.errors[0]
													?.message
											: undefined
									}
									key={saves}
									onChange={field.handleChange}
									onSaveChange={(v) =>
										saveField.handleChange(v)
									}
									save={Boolean(saveField.state.value)}
									value={field.state.value}
								/>
							)}
						</form.Field>
					)}
				</form.Field>
			</FormSection>

			<form.Subscribe
				selector={(state) =>
					state.submissionAttempts > 0 && !state.isValid
				}
			>
				{(showHint) =>
					showHint ? (
						<p
							className="font-medium text-destructive text-sm"
							data-save-hint
							role="status"
						>
							Some details are missing or need fixing. Check the
							fields marked in red above.
						</p>
					) : null
				}
			</form.Subscribe>

			<div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:justify-end">
				<Button
					className="h-11"
					onClick={() => {
						form.reset()
						releasePhotos(photos)
						setPhotos([])
						setSaves((n) => n + 1)
						if (formattedAddress) {
							form.setFieldValue(
								'inspectionAddress',
								formattedAddress,
							)
						}
						onDone()
					}}
					type="button"
					variant="outline"
				>
					Cancel
				</Button>
				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<Button
							className="h-11 px-8"
							disabled={isSubmitting}
							type="submit"
						>
							Save pre-trip
						</Button>
					)}
				</form.Subscribe>
			</div>
		</form>
	)
}

function FormSection({
	title,
	children,
}: {
	title: string
	children: React.ReactNode
}) {
	return (
		<div className="flex flex-col gap-4">
			<h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-wider">
				{title}
			</h3>
			{children}
		</div>
	)
}
