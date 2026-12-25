import React from 'react';
import { WaitingModeCard } from './WaitingModeCard';
import { resolvePregnancyTimeline } from '@/utils/date';
import { renderWithProviders } from '../../../test/testUtils';

/** Renders the card for somebody who is exactly this many days pregnant. */
async function renderAt(days: number, babyCount: 1 | 2 | 3) {
  const start = new Date();
  start.setDate(start.getDate() - days);
  const pad = (value: number) => String(value).padStart(2, '0');
  const timeline = resolvePregnancyTimeline({
    pregnancy_start_date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    baby_count: babyCount,
  } as never);
  expect(timeline.isWaitingMode).toBe(true);
  return renderWithProviders(
    <WaitingModeCard
      gestationalLabel={timeline.label}
      daysPastDue={timeline.daysPastDue}
      phase={timeline.phase}
      babyCount={timeline.babyCount}
      expectedDeliveryWindow={timeline.expectedDeliveryWindow}
      stillWaitingConfirmedAt={null}
      onConfirmStillWaiting={jest.fn()}
    />
  );
}

describe('WaitingModeCard', () => {
  it('keeps the calm wording for one baby past the due date', async () => {
    const screen = await renderAt(283, 1);
    expect(screen.getByText('Waiting calmly for baby')).toBeTruthy();
    expect(screen.getByText('+3 days')).toBeTruthy();
  });

  it.each([
    [264, 2 as const, 'Past the usual window for twins', '36–37 weeks'],
    [275, 2 as const, 'Past 39 weeks with twins: check in with your care team', '36–37 weeks'],
    [254, 3 as const, 'Past 36 weeks with triplets: check in with your care team', '32–34 weeks'],
  ])('at %i days with %i babies points to the care team, not to 40 or 42 weeks', async (days, babies, title, window) => {
    const screen = await renderAt(days, babies);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(new RegExp(window))).toBeTruthy();
    expect(screen.queryByText(/42 weeks|completely normal|\+0/)).toBeNull();
    expect(screen.getByRole('button', { name: "No, the babies haven't arrived yet" })).toBeTruthy();
  });
});
