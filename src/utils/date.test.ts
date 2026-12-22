import {
  formatDate,
  formatGaDays,
  formatGestationalAge,
  formatLogTimestamp,
  formatTrimesterLabel,
  getCurrentWeek,
  getDaysPastDue,
  getDaysRemaining,
  getDueDate,
  getDueDateFromUltrasound,
  getDueDateWeekRange,
  getEffectiveDueDate,
  getEffectiveStartDate,
  getGestationalAge,
  getPregnancyPhase,
  getProgress,
  getStartFromDueDate,
  getTrimester,
  resolvePregnancyTimeline,
  toISODateKey,
  toLocalCalendarDate,
} from './date';

const NOW = new Date(2026, 5, 10, 12, 0, 0);

describe('date utilities', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  describe('local calendar parsing', () => {
    it('parses YYYY-MM-DD as local midnight instead of UTC midnight', () => {
      const parsed = toLocalCalendarDate('2026-06-10');
      expect(parsed).toEqual(new Date(2026, 5, 10, 0, 0, 0));
      expect(toISODateKey(parsed)).toBe('2026-06-10');
    });

    it('returns null for empty or invalid input', () => {
      expect(toLocalCalendarDate('')).toBeNull();
      expect(toLocalCalendarDate(null)).toBeNull();
      expect(toLocalCalendarDate('not-a-date')).toBeNull();
    });
  });

  describe('getCurrentWeek and clinical W+D notation', () => {
    it('counts completed calendar weeks from an ISO start date', () => {
      expect(getCurrentWeek('2026-03-11')).toBe(13);
      expect(getGestationalAge('2026-03-10')).toEqual({
        totalDays: 92,
        week: 13,
        day: 1,
        label: '13+1',
      });
      expect(getCurrentWeek(new Date(2026, 5, 3, 23, 59))).toBe(1);
      expect(getCurrentWeek(new Date(2026, 5, 4, 0, 1))).toBe(0);
    });

    it('does not freeze at week 40 during late-term waiting weeks', () => {
      // 41+2 = 289 days before 2026-06-10
      expect(getGestationalAge('2025-08-25')).toEqual({
        totalDays: 289,
        week: 41,
        day: 2,
        label: '41+2',
      });
      expect(getCurrentWeek('2025-08-25')).toBe(41);
      expect(getCurrentWeek('2025-01-01')).toBe(44);
    });

    it('clamps future pregnancies to 0+0 and returns 0 for malformed input', () => {
      expect(getCurrentWeek('2026-06-11')).toBe(0);
      expect(getGestationalAge('2026-06-11').label).toBe('0+0');
      expect(getCurrentWeek('not-a-date')).toBe(0);
      expect(getCurrentWeek(new Date(Number.NaN))).toBe(0);
    });

    it('formats gestational age helpers consistently', () => {
      expect(formatGestationalAge(39, 4)).toBe('39+4');
      expect(formatGestationalAge(41, 9)).toBe('41+6');
      expect(formatGaDays(86)).toBe('12+2');
    });
  });

  describe('OB-Lock and ultrasound dating resolution', () => {
    it('computes exact due date from ultrasound scan date and gestational age', () => {
      // Scan at 12+2 (86 days) on 2026-03-01 => 194 days remaining => 2026-09-11
      expect(getDueDateFromUltrasound('2026-03-01', 12, 2)).toEqual(new Date(2026, 8, 11, 0, 0, 0));
    });

    it('prefers doctor-locked due date over ultrasound and LMP', () => {
      const input = {
        pregnancy_start_date: '2025-09-01',
        dating_source: 'doctor_edd' as const,
        locked_due_date: '2026-06-05',
        ultrasound_date: '2025-11-20',
        ultrasound_ga_days: 84,
        ob_lock_enabled: true,
      };
      expect(getEffectiveDueDate(input)).toEqual(new Date(2026, 5, 5, 0, 0, 0));
      expect(getEffectiveStartDate(input)).toEqual(new Date(2025, 7, 29, 0, 0, 0));
    });

    it('uses ultrasound scan anchor when dating_source is ultrasound without a separate lock override', () => {
      const input = {
        pregnancy_start_date: '2025-09-01',
        dating_source: 'ultrasound' as const,
        locked_due_date: null,
        ultrasound_date: '2025-11-20',
        ultrasound_ga_days: 86, // 12+2
        ob_lock_enabled: false,
      };
      expect(getEffectiveDueDate(input)).toEqual(new Date(2026, 5, 2, 0, 0, 0));
    });

    it('resolves calm waiting mode (40+1..42+0) and extended (>42+0) phases accurately', () => {
      const waiting = resolvePregnancyTimeline({
        pregnancy_start_date: '2025-08-25', // 41+2 on 2026-06-10
        dating_source: 'doctor_edd',
        locked_due_date: '2026-06-01',
        ob_lock_enabled: true,
        still_waiting_confirmed_at: '2026-06-09T10:00:00.000Z',
      }, NOW);

      expect(waiting).toMatchObject({
        week: 41,
        day: 2,
        label: '41+2',
        progress: 100,
        daysRemaining: 0,
        daysPastDue: 9,
        trimester: 3,
        phase: 'waiting',
        isWaitingMode: true,
        datingSource: 'doctor_edd',
        isObLocked: true,
        stillWaitingConfirmedAt: '2026-06-09T10:00:00.000Z',
      });

      const extended = resolvePregnancyTimeline({
        pregnancy_start_date: '2025-08-15',
        locked_due_date: '2026-05-22', // 42+5 on 2026-06-10
        ob_lock_enabled: true,
      }, NOW);
      expect(extended.phase).toBe('extended');
      expect(extended.isWaitingMode).toBe(true);
      expect(extended.daysPastDue).toBe(19);
    });

    it('resolves twin and triplet delivery windows and paused_loss status without altering GA math', () => {
      const twins = resolvePregnancyTimeline(
        {
          pregnancy_start_date: '2026-01-01',
          baby_count: 2,
          multiples_type: 'mcda',
        },
        new Date('2026-09-12T12:00:00')
      );
      expect(twins.isMultiple).toBe(true);
      expect(twins.babyLabels).toEqual(['Baby A', 'Baby B']);
      expect(twins.expectedDeliveryWindow.label).toBe('36–37 weeks');
      expect(twins.week).toBe(36);
      expect(twins.phase).toBe('due_week');

      const triplets = resolvePregnancyTimeline(
        {
          pregnancy_start_date: '2026-01-01',
          baby_count: 3,
        },
        new Date('2026-08-20T12:00:00')
      );
      expect(triplets.babyLabels).toEqual(['Baby A', 'Baby B', 'Baby C']);
      expect(triplets.expectedDeliveryWindow.label).toBe('32–34 weeks');

      const paused = resolvePregnancyTimeline(
        {
          pregnancy_start_date: '2026-01-01',
          pregnancy_status: 'paused_loss',
        },
        new Date('2026-10-15T12:00:00')
      );
      expect(paused.isPausedLoss).toBe(true);
      expect(paused.isWaitingMode).toBe(false);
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
      expect(getDueDateWeekRange('2026-01-11', { isDueDate: true })).toBe('Week of Jan 11 – Jan 17, 2026');
      expect(getDueDateWeekRange('invalid')).toBe('');
    });

    it('computes calendar-day remaining and past-due counts without wall-clock drift', () => {
      expect(getDaysRemaining('2026-01-01')).toBe(120);
      expect(getDaysRemaining(new Date(2025, 8, 3, 23, 59))).toBe(0); // due today (2026-06-10)
      expect(getDaysRemaining(new Date(2025, 8, 4, 0, 1))).toBe(1);   // due tomorrow (2026-06-11)
      expect(getDaysRemaining('2024-01-01')).toBe(0);
      expect(getDaysPastDue('2026-06-01', NOW, { isDueDate: true })).toBe(9);
      expect(getDaysPastDue('2026-06-10', NOW, { isDueDate: true })).toBe(0);
    });

    it('classifies pregnancy phases across all boundaries', () => {
      expect(getPregnancyPhase(200)).toBe('standard');
      expect(getPregnancyPhase(273)).toBe('due_week');
      expect(getPregnancyPhase(280)).toBe('due_week');
      expect(getPregnancyPhase(281)).toBe('waiting');
      expect(getPregnancyPhase(294)).toBe('waiting');
      expect(getPregnancyPhase(295)).toBe('extended');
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
      [42, 3],
    ])('maps week %i to trimester %i', (week, trimester) => {
      expect(getTrimester(week)).toBe(trimester);
    });

    it('formats ordinal trimester labels cleanly', () => {
      expect(formatTrimesterLabel(1)).toBe('1st Trimester');
      expect(formatTrimesterLabel(2)).toBe('2nd Trimester');
      expect(formatTrimesterLabel(3)).toBe('3rd Trimester');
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
