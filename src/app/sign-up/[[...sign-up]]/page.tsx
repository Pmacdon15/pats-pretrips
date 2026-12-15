import { SignUp } from '@clerk/nextjs'
import AuthShell from '@/components/auth/auth-shell'
import { authPageAppearance } from '@/lib/clerk-appearance'
import { publicPageMetadata } from '@/lib/metadata'

export const metadata = publicPageMetadata({
	path: '/sign-up',
	title: 'Create a Free Pre-Trip Inspection Account',
	description:
		"Create a free Pat's PreTrips account and record pre-trip inspections from your phone: flag defects, sign each DVIR and keep every trip's history in one place.",
})

/** Prerenders /sign-up itself; Clerk's own sub-paths render on demand. */
export function generateStaticParams() {
	return [{ 'sign-up': [] }]
}

export default function SignUpPage() {
	return (
		<AuthShell
			subtitle="Free to start. Your first pre-trip takes a couple of minutes."
			title="Create your account"
		>
			<SignUp
				appearance={authPageAppearance}
				fallbackRedirectUrl="/pretrips"
				path="/sign-up"
				routing="path"
				signInUrl="/sign-in"
			/>
		</AuthShell>
	)
}
