import {
  formatDate,
  formatLogTimestamp,
  getCurrentWeek,
  getDaysRemaining,
  getDueDate,
  getDueDateWeekRange,
  getProgress,
  getStartFromDueDate,
  getTrimester,
} from './date';

const NOW = new Date(2026, 5, 10, 12, 0, 0);

describe('date utilities', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  describe('getCurrentWeek', () => {
    it('counts only complete weeks from an ISO start date', () => {
      expect(getCurrentWeek('2026-03-11')).toBe(13);
      expect(getCurrentWeek(new Date(2026, 5, 3, 23, 59))).toBe(0);
      expect(getCurrentWeek(new Date(2026, 5, 3, 12, 0))).toBe(1);
    });

    it('clamps future pregnancies and post-term dates to the supported range', () => {
      expect(getCurrentWeek('2026-06-11')).toBe(0);
      expect(getCurrentWeek('2025-01-01')).toBe(40);
    });

    it('returns zero for malformed input instead of producing NaN', () => {
      expect(getCurrentWeek('not-a-date')).toBe(0);
      expect(getCurrentWeek(new Date(Number.NaN))).toBe(0);
    });
  });

  describe('due date calculations', () => {
    it('adds exactly 40 weeks and accepts Date input', () => {
      expect(getDueDate(new Date(2024, 0, 31))).toEqual(new Date(2024, 10, 6));
      expect(getDueDate('2025-04-06')).toEqual(new Date(2026, 0, 11));
    });

    it('derives the inverse start date without mutating the due date', () => {
      const dueDate = new Date(2026, 0, 11);
      const originalTime = dueDate.getTime();

      expect(getStartFromDueDate(dueDate)).toEqual(new Date(2025, 3, 6));
      expect(dueDate.getTime()).toBe(originalTime);
    });

    it('describes the Sunday-to-Saturday week containing the due date', () => {
      expect(getDueDateWeekRange('2025-04-06')).toBe('Week of Jan 11 – Jan 17, 2026');
      expect(getDueDateWeekRange('invalid')).toBe('');
    });

    it('rounds partial remaining days up and never returns a negative value', () => {
      expect(getDaysRemaining('2026-01-01')).toBe(120);
      expect(getDaysRemaining(new Date(2025, 8, 3, 13))).toBe(1);
      expect(getDaysRemaining('2024-01-01')).toBe(0);
    });
  });

  describe('trimester and progress boundaries', () => {
    it.each([
      [0, 1],
      [12, 1],
      [13, 2],
      [27, 2],
      [28, 3],
      [40, 3],
    ])('maps week %i to trimester %i', (week, trimester) => {
      expect(getTrimester(week)).toBe(trimester);
    });

    it.each([
      [0, 0],
      [10, 25],
      [20, 50],
      [40, 100],
      [44, 100],
    ])('calculates progress for week %i', (week, progress) => {
      expect(getProgress(week)).toBe(progress);
    });
  });

  describe('display formatting', () => {
    it('formats ISO and Date values with default and custom patterns', () => {
      expect(formatDate('2026-06-10')).toBe('Jun 10, 2026');
      expect(formatDate(new Date(2026, 5, 10), 'yyyy-MM-dd')).toBe('2026-06-10');
    });

    it('returns an empty string for invalid display dates', () => {
      expect(formatDate('2026-99-99')).toBe('');
      expect(formatDate(new Date(Number.NaN))).toBe('');
    });
  });

  describe('formatLogTimestamp', () => {
    beforeEach(() => {
      jest.spyOn(Date.prototype, 'toLocaleTimeString').mockReturnValue('09:05');
      jest.spyOn(Date.prototype, 'toLocaleDateString').mockReturnValue('Jun 8');
    });

    it('uses time only for a log from today', () => {
      expect(formatLogTimestamp(new Date(2026, 5, 10, 9, 5))).toBe('09:05');
    });

    it('labels the preceding local calendar day as yesterday', () => {
      expect(formatLogTimestamp(new Date(2026, 5, 9, 9, 5))).toBe('Yesterday, 09:05');
    });

    it('includes a date for older logs and a year outside the current year', () => {
      expect(formatLogTimestamp(new Date(2026, 5, 8, 9, 5))).toBe('Jun 8, 09:05');

      jest.spyOn(Date.prototype, 'toLocaleDateString').mockReturnValue('Jun 8, 2025');
      expect(formatLogTimestamp(new Date(2025, 5, 8, 9, 5))).toBe('Jun 8, 2025, 09:05');
    });

    it('asks for the year only when the log is from another year', () => {
      const dateSpy = jest.spyOn(Date.prototype, 'toLocaleDateString').mockReturnValue('Jun 8');

      formatLogTimestamp(new Date(2026, 5, 8, 9, 5));
      expect(dateSpy).toHaveBeenLastCalledWith([], expect.not.objectContaining({ year: 'numeric' }));

      jest.setSystemTime(new Date(2027, 0, 1, 0, 0));
      formatLogTimestamp(new Date(2025, 5, 8, 9, 5));
      expect(dateSpy).toHaveBeenLastCalledWith([], expect.objectContaining({ year: 'numeric' }));
    });

    it.each([undefined, null, '', 'invalid', new Date(Number.NaN)])(
      'returns empty output for missing or invalid input %p',
      (value) => {
        expect(formatLogTimestamp(value)).toBe('');
      }
    );
  });
});
