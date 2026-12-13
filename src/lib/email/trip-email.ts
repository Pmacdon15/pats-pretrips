import {
	type PhotoPlace,
	photosInEmail,
	photosInPdf,
} from '@/lib/photos/places'
import { defectStatuses, repairLine } from '@/lib/repairs/status'
import type { Trip } from '@/lib/types/types'
import { formatTripCreated, tripDayAndTime } from '@/lib/utils'
import { fromAddress, tripUrl } from './config'
import { buildMimeMessage } from './mime'
import {
	buildTripPdf,
	type PdfDriver,
	type PdfPhoto,
	type PdfRepair,
	photoCaption,
} from './pdf'
import { sendRawEmail } from './ses'
import { signatureOnWhite } from './signature-image'

const escapeHtml = (value: string) =>
	value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')

/** The Content-ID the HTML uses to show the driver's signature inline. */
export const SIGNATURE_CID = 'driver-signature@pats-pretrips'

/** The Content-ID of a defect photo shown inline. */
export const photoCid = (photo: Pick<PdfPhoto, 'id'>) =>
	`defect-photo-${photo.id}@pats-pretrips`

export type TripEmail = {
	subject: string
	text: string
	html: string
	filename: string
}

/** The words of a pre-trip email; the PDF goes with it. */
export function tripEmailContent(
	trip: Trip,
	driver: PdfDriver,
	timeZone?: string,
	repairs: PdfRepair[] = [],
	/** Show the driver's signature, sent as an inline image with SIGNATURE_CID. */
	withSignature = false,
	/** Defect photos shown in the email, sent as inline images with photoCid. */
	inlinePhotos: PdfPhoto[] = [],
	/** How many defect photos the PDF has. */
	pdfPhotoCount = 0,
): TripEmail {
	const when = formatTripCreated(trip.date, timeZone)
	const { day, time } = tripDayAndTime(trip.date, timeZone)
	const unit = [trip.make, trip.model].filter(Boolean).join(' ')
	const plate = trip.truckplate ? ` (${trip.truckplate})` : ''
	const defects = defectStatuses(trip.defects, repairs)
	const open = defects.filter((d) => !d.repair)
	const status = defects.length
		? `Defects: ${defects.map((d) => d.defect).join(', ')}`
		: 'No defects reported'
	const repairText = defects.flatMap(({ defect, repair }) =>
		repair
			? [
					`- ${defect}: ${repairLine(repair)}`,
					...(repair.notes ? [`  Notes: ${repair.notes}`] : []),
				]
			: [`- ${defect}: not repaired yet`],
	)
	const who = driver.name || driver.email
	const signed = trip.signed_at
		? `Signed by ${who}, ${formatTripCreated(trip.signed_at, timeZone)}`
		: 'Not signed'
	const url = tripUrl(trip.tripid)
	const defectUrl = `${url}#add-defect`
	const photoCount = Math.max(inlinePhotos.length, pdfPhotoCount)
	const photoNote = photoCount
		? `${photoCount} defect photo${photoCount === 1 ? '' : 's'}${
				inlinePhotos.length && pdfPhotoCount
					? ', shown below and in the PDF'
					: pdfPhotoCount
						? ', in the PDF'
						: ', shown below'
			}.`
		: ''

	const text = [
		`Pre-trip inspection by ${who}`,
		`Created: ${when}`,
		`${unit}${plate}, ${trip.odometer.toLocaleString('en-CA')} km`,
		`Carrier: ${trip.carrier}`,
		`Carrier address: ${trip.carrieraddress || '-'}`,
		`Inspected at: ${trip.inspectionaddress}`,
		status,
		...(defects.length ? ['Repairs:', ...repairText] : []),
		`Remarks: ${trip.remarks || '-'}`,
		...(photoNote ? [photoNote] : []),
		signed,
		'',
		'The full report is attached as a PDF.',
		`Open or edit this pre-trip: ${url}`,
		`Add an on-route defect: ${defectUrl}`,
	].join('\n')

	const e = escapeHtml
	const button = (href: string, label: string) =>
		`<a href="${e(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border-radius:6px;background:#059669;color:#ffffff;font-weight:600;text-decoration:none">${e(label)}</a>`
	const repairHtml = defects.length
		? `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 12px">${defects
				.map(
					({ defect, repair }) =>
						`<tr><td style="padding:4px 8px 4px 0;vertical-align:top;font-weight:600">${e(defect)}</td><td style="padding:4px 0;color:${repair ? '#059669' : '#d97706'}">${
							repair
								? `${e(repairLine(repair))}${repair.notes ? `<br><span style="color:#64748b;white-space:pre-line">${e(repair.notes)}</span>` : ''}`
								: 'Not repaired yet'
						}</td></tr>`,
				)
				.join('')}</table>\n`
		: ''
	const photoHtml = inlinePhotos.length
		? `<p style="margin:0 0 8px;font-weight:700">Defect photos</p>\n${inlinePhotos
				.map(
					(photo, i) =>
						`<div style="display:inline-block;vertical-align:top;margin:0 8px 12px 0;max-width:250px"><img src="cid:${photoCid(photo)}" alt="${e(photoCaption(photo, i + 1))}" width="250" style="display:block;max-width:250px;height:auto;border-radius:6px;border:1px solid #e2e8f0"><span style="display:block;margin-top:4px;color:#64748b;font-size:12px">${e(photoCaption(photo, i + 1))}</span></div>`,
				)
				.join('')}\n`
		: photoNote
			? `<p style="margin:0 0 12px;color:#64748b;font-size:13px">${e(photoNote)}</p>\n`
			: ''
	const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
<p style="margin:0;color:#059669;font-size:12px;font-weight:700;letter-spacing:1px">PAT'S PRETRIPS</p>
<h1 style="margin:4px 0 4px;font-size:22px">Pre-trip inspection</h1>
<p style="margin:0 0 16px;color:#64748b">${e(who)}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">
<tr><td style="padding:4px 0;color:#64748b">Created</td><td style="padding:4px 0">${e(when)}</td></tr>
<tr><td style="padding:4px 0;color:#64748b">Unit</td><td style="padding:4px 0">${e(unit + plate)}</td></tr>
<tr><td style="padding:4px 0;color:#64748b">Odometer</td><td style="padding:4px 0">${e(trip.odometer.toLocaleString('en-CA'))} km</td></tr>
<tr><td style="padding:4px 0;color:#64748b">Carrier</td><td style="padding:4px 0">${e(trip.carrier)}</td></tr>
<tr><td style="padding:4px 0;color:#64748b">Carrier address</td><td style="padding:4px 0">${e(trip.carrieraddress || '-')}</td></tr>
<tr><td style="padding:4px 0;color:#64748b">Inspected at</td><td style="padding:4px 0">${e(trip.inspectionaddress)}</td></tr>
</table>
<p style="margin:16px 0 4px;font-weight:700;color:${open.length ? '#d97706' : '#059669'}">${e(status)}</p>
${repairHtml}<p style="margin:0 0 12px;white-space:pre-line">${e(trip.remarks || '-')}</p>
${photoHtml}${
	trip.signed_at && withSignature
		? `<div style="display:inline-block;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;margin:0 0 6px"><img src="cid:${SIGNATURE_CID}" alt="Signature of ${e(who)}" width="220" style="display:block;max-width:220px;height:auto;border-radius:6px"></div>\n`
		: ''
}<p style="margin:0 0 20px;color:#64748b;font-size:13px">${e(signed)}</p>
${button(url, 'Open / edit this pre-trip')}${button(defectUrl, 'Add an on-route defect')}
<p style="margin:12px 0 0;color:#64748b;font-size:12px">The full report is attached as a PDF. On-route defects can be added for 24 hours after the inspection.</p>
</div></body></html>`

	return {
		subject: `Pre-trip ${day} ${time} - ${unit}${plate}${open.length ? ' - defects reported' : defects.length ? ' - defects repaired' : ''}`,
		text,
		html,
		filename: `pretrip-${trip.tripid}-${day}.pdf`,
	}
}

/**
 * Emails the pre-trip, with its PDF, to `to`. Replies go to the driver.
 * Throws when SES isn't set up or refuses the message.
 */
export async function sendTripEmail(
	trip: Trip,
	driver: PdfDriver,
	to: string[],
	timeZone?: string,
	repairs: PdfRepair[] = [],
	driverSignature: Uint8Array | null = null,
	/** The trip's defect photos, and where they go. */
	photos: PdfPhoto[] = [],
	photoPlace: PhotoPlace = 'both',
) {
	const from = fromAddress()
	const inlinePhotos = photosInEmail(photoPlace) ? photos : []
	const pdfPhotos = photosInPdf(photoPlace) ? photos : []
	if (!from) throw new Error('SES_FROM_EMAIL is not set')
	// The signature shows in the email itself as well as in the PDF.
	// It goes on white so it shows in dark mode too (see signature-image.ts).
	const signature =
		trip.signed_at && driverSignature
			? await signatureOnWhite(driverSignature)
			: null
	const content = tripEmailContent(
		trip,
		driver,
		timeZone,
		repairs,
		Boolean(signature),
		inlinePhotos,
		pdfPhotos.length,
	)
	const pdf = await buildTripPdf(
		trip,
		driver,
		timeZone,
		repairs,
		driverSignature,
		pdfPhotos,
	)
	const raw = buildMimeMessage({
		from,
		to,
		replyTo: driver.email,
		subject: content.subject,
		text: content.text,
		html: content.html,
		attachment: {
			filename: content.filename,
			contentType: 'application/pdf',
			content: pdf,
		},
		inline: [
			...(signature
				? [
						{
							cid: SIGNATURE_CID,
							filename: 'signature.png',
							contentType: 'image/png',
							content: signature,
						},
					]
				: []),
			...inlinePhotos.map((photo, i) => ({
				cid: photoCid(photo),
				filename: `defect-photo-${i + 1}.jpg`,
				contentType: 'image/jpeg',
				content: photo.bytes,
			})),
		],
	})
	return sendRawEmail(raw)
}
