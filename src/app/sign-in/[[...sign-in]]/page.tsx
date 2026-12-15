import { SignIn } from '@clerk/nextjs'
import AuthShell from '@/components/auth/auth-shell'
import { authPageAppearance } from '@/lib/clerk-appearance'
import { publicPageMetadata } from '@/lib/metadata'

// A thin auth page: kept out of the index, but its links are still followed.
export const metadata = publicPageMetadata({
	path: '/sign-in',
	title: 'Sign In to Your Pre-Trip Inspection Log',
	description:
		"Sign in to Pat's PreTrips to log today's pre-trip inspection, add on-route defects and pull up your full history of daily vehicle inspection reports.",
	robots: { index: false, follow: true },
})

/** Prerenders /sign-in itself; Clerk's own sub-paths render on demand. */
export function generateStaticParams() {
	return [{ 'sign-in': [] }]
}

export default function SignInPage() {
	return (
		<AuthShell
			subtitle="Sign in to log today's pre-trip and see your history."
			title="Welcome back"
		>
			<SignIn
				appearance={authPageAppearance}
				fallbackRedirectUrl="/pretrips"
				path="/sign-in"
				routing="path"
				signUpUrl="/sign-up"
			/>
		</AuthShell>
	)
}
