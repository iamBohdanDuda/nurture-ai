/** Stored chat marker for a transient chat image (the image itself is never persisted). */
export const IMAGE_MARKER = '[Image]';

/** Chat history keeps a text marker instead of the uploaded image blob. */
export function formatUserMessageContent(text: string, hasImage: boolean): string {
  if (!hasImage) return text;
  const clean = text.trim();
  return clean ? `${clean}\n\n${IMAGE_MARKER}` : IMAGE_MARKER;
}

export function stripImageMarker(text: string): string {
  return text.replace(/\s*\[Image\]\s*/g, ' ').trim();
}

export function isImageMessage(text: string): boolean {
  return /\[Image\]/.test(text);
}
