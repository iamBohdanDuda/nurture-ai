const FENCE_TAGS = /<\s*\/?\s*(user_notes|health_context)\s*>/gi;

/** Wraps untrusted text in a tag the prompt calls data; strips our tags so the text can't close it early. */
export function fenceData(tag: 'user_notes' | 'health_context', text: string): string {
  return `<${tag}>\n${text.replace(FENCE_TAGS, '')}\n</${tag}>`;
}
