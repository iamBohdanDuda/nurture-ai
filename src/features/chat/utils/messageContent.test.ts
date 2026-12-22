import { IMAGE_MARKER, formatUserMessageContent, isImageMessage, stripImageMarker } from './messageContent';

describe('messageContent', () => {
  it('formats image and text messages around the stored marker', () => {
    expect(formatUserMessageContent('hello', false)).toBe('hello');
    expect(formatUserMessageContent('  ', true)).toBe(IMAGE_MARKER);
    expect(formatUserMessageContent('  check this  ', true)).toBe(`check this\n\n${IMAGE_MARKER}`);
  });

  it('strips the marker when editing or regenerating', () => {
    expect(stripImageMarker(`check this\n\n${IMAGE_MARKER}`)).toBe('check this');
    expect(stripImageMarker(IMAGE_MARKER)).toBe('');
    expect(stripImageMarker('plain text')).toBe('plain text');
  });

  it('detects stored image messages', () => {
    expect(isImageMessage(`hello\n\n${IMAGE_MARKER}`)).toBe(true);
    expect(isImageMessage(IMAGE_MARKER)).toBe(true);
    expect(isImageMessage('hello')).toBe(false);
  });
});
