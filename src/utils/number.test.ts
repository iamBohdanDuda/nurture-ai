import { parseDecimal } from './number';

describe('parseDecimal', () => {
  it('reads a decimal comma and a decimal point the same way', () => {
    expect(parseDecimal('65,5')).toBe(65.5);
    expect(parseDecimal(' 65.5 ')).toBe(65.5);
    expect(parseDecimal('65')).toBe(65);
    expect(parseDecimal('65,')).toBe(65);
  });

  it('rejects text that is not one number', () => {
    for (const text of ['', ' ', 'abc', '1,234.5', '-5', '6 5', '65kg']) {
      expect(parseDecimal(text)).toBeNull();
    }
  });

  it('rejects values outside the range', () => {
    expect(parseDecimal('24,9', 25, 350)).toBeNull();
    expect(parseDecimal('25', 25, 350)).toBe(25);
    expect(parseDecimal('351', 25, 350)).toBeNull();
  });
});
