import { type JsonLdNode, serializeJsonLd } from '@/lib/structured-data'

/** A schema.org JSON-LD script, serialised so it can't break out of the tag. */
export function JsonLd({ data }: { data: JsonLdNode }) {
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: serializeJsonLd escapes `<`
			dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
			type="application/ld+json"
		/>
	)
}
