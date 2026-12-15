import { Disclaimer } from '@/components/disclaimer/disclaimer'
import { JsonLd } from '@/components/seo/json-ld'
import { publicPageMetadata } from '@/lib/metadata'
import { breadcrumbs } from '@/lib/structured-data'

export const metadata = publicPageMetadata({
	path: '/terms',
	title: 'Terms of Service for the Pre-Trip App',
	description:
		"The terms for using Pat's PreTrips, the pre-trip inspection and daily vehicle inspection report (DVIR) app for truck drivers, including data and service risks.",
})

export default function Page() {
	return (
		<>
			<JsonLd
				data={breadcrumbs({
					name: 'Terms of Service',
					path: '/terms',
				})}
			/>
			<Disclaimer
				name="Terms of Service"
				text="Pat&apos;s Pre-Trips is currently in production but please be aware that during this period,
                data security and stability cannot be guaranteed. Any data you enter into the application may be lost,
                modified, or compromised from time to time. By using this application, you
                acknowledge these risks and agree to use the service at your own risk. We recommend not storing any
                sensitive or critical information until the full release version is available. At this time we offer the service free."
			/>
		</>
	)
}
