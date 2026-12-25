/**
 * Parses a typed decimal, accepting both "65.5" and "65,5" (most European keyboards only offer the comma,
 * and parseFloat silently reads "65,5" as 65). Returns null when it isn't a number inside [min, max].
 */
export function parseDecimal(input: string, min = 0, max = Infinity): number | null {
  const text = input.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}
