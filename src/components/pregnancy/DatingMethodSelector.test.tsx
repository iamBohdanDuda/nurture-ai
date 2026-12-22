import React from 'react';
import { DatingMethodSelector, buildDatingPayload, type DatingMethodValue } from './DatingMethodSelector';
import { fireEvent, renderWithProviders } from '../../../test/testUtils';

describe('DatingMethodSelector', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 5, 10, 12, 0, 0));
  });

  it('builds OB-Lock doctor EDD payload with derived start date', () => {
    const payload = buildDatingPayload({
      datingSource: 'doctor_edd',
      obLockEnabled: true,
      pregnancyStartDate: null,
      dueDate: new Date(2026, 8, 11, 12, 0, 0),
      ultrasoundDate: null,
      ultrasoundGaWeeks: 8,
      ultrasoundGaDays: 0,
    });

    expect(payload).toEqual({
      pregnancy_start_date: '2025-12-05',
      dating_source: 'doctor_edd',
      locked_due_date: '2026-09-11',
      ultrasound_date: null,
      ultrasound_ga_days: null,
      ob_lock_enabled: true,
    });
  });

  it('builds ultrasound scan payload with exact GA days and optional lock', () => {
    const payload = buildDatingPayload({
      datingSource: 'ultrasound',
      obLockEnabled: true,
      pregnancyStartDate: null,
      dueDate: null,
      ultrasoundDate: new Date(2026, 2, 1, 12, 0, 0),
      ultrasoundGaWeeks: 12,
      ultrasoundGaDays: 2,
    });

    expect(payload).toEqual({
      pregnancy_start_date: '2025-12-05',
      dating_source: 'ultrasound',
      locked_due_date: '2026-09-11',
      ultrasound_date: '2026-03-01',
      ultrasound_ga_days: 86,
      ob_lock_enabled: true,
    });
  });

  it('switches modes and adjusts ultrasound weeks/days via steppers', async () => {
    let latest: DatingMethodValue = {
      datingSource: 'lmp',
      obLockEnabled: false,
      pregnancyStartDate: new Date(2026, 0, 1, 12, 0, 0),
      dueDate: null,
      ultrasoundDate: new Date(2026, 2, 1, 12, 0, 0),
      ultrasoundGaWeeks: 12,
      ultrasoundGaDays: 2,
    };
    const onChange = jest.fn((next: DatingMethodValue) => {
      latest = next;
    });

    const screen = await renderWithProviders(<DatingMethodSelector value={latest} onChange={onChange} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Ultrasound dating method' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      datingSource: 'ultrasound',
      obLockEnabled: true,
    }));

    const ultrasoundScreen = await renderWithProviders(<DatingMethodSelector value={latest} onChange={onChange} />);
    await fireEvent.press(ultrasoundScreen.getByRole('button', { name: 'Increase ultrasound weeks' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ ultrasoundGaWeeks: 13 }));

    await fireEvent.press(ultrasoundScreen.getByRole('button', { name: 'Increase ultrasound days' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ ultrasoundGaDays: 3 }));
  });
});
