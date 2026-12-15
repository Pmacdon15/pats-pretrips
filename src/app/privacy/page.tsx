import { Disclaimer } from '@/components/disclaimer/disclaimer'
import { JsonLd } from '@/components/seo/json-ld'
import { publicPageMetadata } from '@/lib/metadata'
import { breadcrumbs } from '@/lib/structured-data'

export const metadata = publicPageMetadata({
	path: '/privacy',
	title: 'Privacy Policy: How We Handle Your Data',
	description:
		"How Pat's PreTrips handles your data: we only store your email to tie your pre-trip inspections to you, and we never share it, sell it or use it for marketing.",
})

export default function Page() {
	return (
		<>
			<JsonLd
				data={breadcrumbs({ name: 'Privacy policy', path: '/privacy' })}
			/>
			<Disclaimer
				name=" Privacy policy"
				text="At Pat&apos;s Pre-Trips, we take your privacy seriously. We only collect and store your email address, which is used solely to associate you with the
                    trips you save on our platform. Your email is securely stored in our database and is not shared with any third parties or used for marketing purposes.
                    We do not collect, track, or store any additional personal information. If you have any questions about our privacy practices, please contact us."
			/>
		</>
	)
}
