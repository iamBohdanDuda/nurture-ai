import React from 'react';
import { HealthLogProposalCard } from './HealthLogProposalCard';
import { useAuthStore } from '@/stores/authStore';
import { type HealthLogProposal } from '@/types/database';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

const proposal: HealthLogProposal = {
  id: 'proposal-1', user_id: 'user-1', chat_id: 'chat-1', message_id: 'ai-1',
  kind: 'glucose', payload: { value_mgdl: 98, context: 'fasting' },
  status: 'pending', created_at: '2026-01-01T00:00:00.000Z', resolved_at: null,
};

const bpProposal: HealthLogProposal = {
  id: 'proposal-2', user_id: 'user-1', chat_id: 'chat-1', message_id: 'ai-1',
  kind: 'blood_pressure', payload: { systolic_mmhg: 120, diastolic_mmhg: 80 },
  status: 'pending', created_at: '2026-01-01T00:00:00.000Z', resolved_at: null,
};

describe('HealthLogProposalCard', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useAuthStore.setState({ user: { id: 'user-1', glucose_unit: 'mg/dL' } as never });
  });

  it('shows the reading and saves only after the user confirms', async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    const onDismiss = jest.fn().mockResolvedValue(undefined);
    const screen = await renderWithProviders(
      <HealthLogProposalCard proposals={[proposal]} onConfirm={onConfirm} onDismiss={onDismiss} />
    );

    expect(screen.getByText(/Blood glucose: 98 mg\/dL/)).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Confirm and save reading' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith([proposal]));
  });

  it('confirms all readings from one scan with a single tap', async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    const screen = await renderWithProviders(
      <HealthLogProposalCard proposals={[proposal, bpProposal]} onConfirm={onConfirm} onDismiss={jest.fn()} />
    );

    expect(screen.getByText(/Blood glucose: 98 mg\/dL/)).toBeTruthy();
    expect(screen.getByText(/Blood pressure: 120\/80 mmHg/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm and save reading' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Confirm and save all readings' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledWith([proposal, bpProposal]);
  });

  it('dismisses without saving and hides buttons once resolved', async () => {
    const onDismiss = jest.fn().mockResolvedValue(undefined);
    const screen = await renderWithProviders(
      <HealthLogProposalCard proposals={[proposal]} onConfirm={jest.fn()} onDismiss={onDismiss} />
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss reading' }));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith([proposal]));

    const resolved = await renderWithProviders(
      <HealthLogProposalCard
        proposals={[{ ...proposal, status: 'confirmed' }]}
        onConfirm={jest.fn()}
        onDismiss={jest.fn()}
      />
    );
    expect(resolved.getByText('Saved to tracking logs')).toBeTruthy();
    expect(resolved.queryByRole('button', { name: 'Confirm and save reading' })).toBeNull();
  });
});
