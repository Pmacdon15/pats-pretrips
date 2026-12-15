import type { Faq } from '@/lib/structured-data'
import { defects } from '@/lib/utils-defects'

/**
 * The homepage FAQ. The visible section and the FAQPage JSON-LD are both
 * built from this one array, so they can never say different things.
 */
export const HOME_FAQS: readonly Faq[] = [
	{
		question: "Is Pat's PreTrips free?",
		answer: 'Yes. Recording pre-trip inspections is free. Optional paid plans let you email each inspection as a PDF to yourself, dispatch or your safety manager.',
	},
	{
		question: 'Does it work on any phone? Can I use it offline?',
		answer: 'It runs in the browser on any modern phone, tablet or computer, and you can install it to your home screen like an app. It needs a signal to save and load your trips; if you lose connection it tells you so you can try again.',
	},
	{
		question: 'What defects can I log?',
		answer: `Tap to flag any of ${defects.length} defect categories, including air brake system, tires, lights, coupling devices, steering and cargo securement, then add your remarks.`,
	},
	{
		question: 'Can I change a pre-trip after I submit it?',
		answer: 'Yes, for 24 hours. If you find something after you roll out, add on-route defects and remarks to that day’s trip. After that the inspection stays in your history as it was recorded.',
	},
	{
		question: 'Is my data private?',
		answer: 'Yes. We only store your email to tie your trips to you, and nothing is shared or sold. Your trips are never cached on the device, so another driver on a shared phone can’t see them.',
	},
	{
		question: 'Can an AI assistant start my pre-trip?',
		answer: 'Yes. Add PreTrips as a connector in Claude, Gemini or any app that supports MCP connectors, then send it a photo of the odometer and licence plate. It shows you the trip and only saves it once you say OK.',
	},
]

export function HomeFaq() {
	return (
		<section
			aria-labelledby="faq-heading"
			className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 pt-20"
			id="faq"
		>
			<div className="mb-10 max-w-2xl">
				<h2
					className="font-bold text-3xl tracking-tight"
					id="faq-heading"
				>
					Frequently asked questions
				</h2>
			</div>
			<dl className="grid gap-4 sm:grid-cols-2">
				{HOME_FAQS.map((faq) => (
					<div
						className="rounded-xl border bg-card p-6 shadow-sm"
						key={faq.question}
					>
						<dt className="font-semibold">{faq.question}</dt>
						<dd className="mt-2 text-muted-foreground text-sm">
							{faq.answer}
						</dd>
					</div>
				))}
			</dl>
		</section>
	)
}
