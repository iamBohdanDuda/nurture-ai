/**
 * Minimal stand-in for expo-linking: the real module needs native constants to build host URIs.
 * `parse` mirrors the parts the app relies on (hostname, path, query parameters).
 * A repeated query key becomes an array, like expo-linking does.
 */
export const expoLinkingMock = {
  parse: jest.fn((url: string) => {
    const [withoutFragment] = url.split('#');
    const parsed = new URL(withoutFragment);
    const queryParams: Record<string, string | string[]> = {};
    parsed.searchParams.forEach((value, key) => {
      const existing = queryParams[key];
      if (existing === undefined) queryParams[key] = value;
      else if (Array.isArray(existing)) existing.push(value);
      else queryParams[key] = [existing, value];
    });
    return {
      hostname: parsed.hostname || null,
      path: parsed.pathname || null,
      queryParams,
      scheme: parsed.protocol.replace(':', ''),
    };
  }),
  getInitialURL: jest.fn(),
  getLinkingURL: jest.fn(),
  addEventListener: jest.fn(),
  createURL: jest.fn((path: string) => `nurtureai://${path}`),
};
