import React from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import Purchases from 'react-native-purchases';
import PaywallScreen from './paywall';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { fireEvent, renderWithProviders, waitFor } from '../../test/testUtils';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));

const store = Purchases as jest.Mocked<typeof Purchases>;
const offering = {
  annual: { product: { price: 40, priceString: '€40.00', pricePerMonthString: '€3.33', introPrice: null } },
  monthly: { product: { price: 5, priceString: '€5.00', introPrice: null } },
};

describe('PaywallScreen', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    store.getOfferings.mockResolvedValue({ current: offering } as never);
    store.getCustomerInfo.mockResolvedValue({ entitlements: { active: {} } } as never);
    store.purchasePackage.mockResolvedValue({} as never);
  });

  it('shows no price until the store sends one, and can try again', async () => {
    store.getOfferings.mockRejectedValueOnce(new Error('offline'));
    const screen = await renderWithProviders(<PaywallScreen />);

    const retry = await screen.findByRole('button', { name: 'Try Again' });
    expect(screen.queryByText(/[$€]\d|SAVE|free trial/i)).toBeNull();

    await fireEvent.press(retry);
    expect(await screen.findByRole('button', { name: 'Subscribe for €40.00/year' })).toBeTruthy();
    expect(screen.getByText('SAVE 33%')).toBeTruthy();
  });

  it('does not sell what is free', async () => {
    const screen = await renderWithProviders(<PaywallScreen />);
    await screen.findByRole('button', { name: 'Subscribe for €40.00/year' });
    expect(screen.queryByText(/micronutrient|checkup|kick|hydration|vitamin/i)).toBeNull();
  });

  it('turns Pro on after the purchase', async () => {
    store.getCustomerInfo.mockResolvedValue({ entitlements: { active: { pro: {} } } } as never);
    const screen = await renderWithProviders(<PaywallScreen />);
    await fireEvent.press(await screen.findByRole('radio', { name: /Monthly Access/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Subscribe for €5.00/month' }));

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(store.purchasePackage).toHaveBeenCalledWith(offering.monthly);
    expect(useSubscriptionStore.getState().isPremium).toBe(true);
  });

  it.each([
    ['is not active yet', () => store.getCustomerInfo.mockResolvedValue({ entitlements: { active: {} } } as never)],
    ['cannot be checked', () => store.getCustomerInfo.mockRejectedValue(new Error('offline'))],
  ])('never calls a paid purchase failed when Pro %s', async (_case, arrange) => {
    arrange();
    const screen = await renderWithProviders(<PaywallScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Subscribe for €40.00/year' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Payment received', expect.any(String)));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });
});
