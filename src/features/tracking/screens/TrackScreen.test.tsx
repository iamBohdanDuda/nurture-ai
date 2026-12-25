import React from 'react';
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { TrackScreen } from './TrackScreen';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

jest.mock('../components/TrackingSummaryHeader', () => ({
  TrackingSummaryHeader: () => null,
}));
jest.mock('../components/WeeklyAveragesWidget', () => ({
  WeeklyAveragesWidget: () => null,
}));
jest.mock('../components/WaterTracker', () => ({
  WaterTracker: () => null,
}));
jest.mock('../components/VitaminChecklist', () => ({
  VitaminChecklist: () => null,
}));
jest.mock('../components/SymptomLogger', () => ({
  SymptomLogger: () => {
    const { Text } = require('@/theme/restyleComponents');
    return <Text>SymptomLoggerMock</Text>;
  },
}));
jest.mock('../components/MealScanner', () => ({
  MealScanner: () => {
    const { Text } = require('@/theme/restyleComponents');
    return <Text>MealScannerMock</Text>;
  },
}));
jest.mock('../components/KickCounter', () => ({
  KickCounter: () => {
    const { Text } = require('@/theme/restyleComponents');
    return <Text>KickCounterMock</Text>;
  },
}));
jest.mock('../components/WeightLogger', () => ({
  WeightLogger: () => {
    const { Text } = require('@/theme/restyleComponents');
    return <Text>WeightLoggerMock</Text>;
  },
}));

const useLocalSearchParamsMock = useLocalSearchParams as jest.Mock;

describe('TrackScreen redirects', () => {
  beforeEach(() => {
    useLocalSearchParamsMock.mockReset();
  });

  it('switches to the all tab and scrolls to top when redirected with tab=all', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    useLocalSearchParamsMock.mockReturnValue({ tab: 'all', focus: '1' });

    const screen = await renderWithProviders(<TrackScreen />);

    expect(screen.getByText('SymptomLoggerMock')).toBeTruthy();
    expect(screen.getByText('MealScannerMock')).toBeTruthy();
    expect(screen.getByText('KickCounterMock')).toBeTruthy();
    expect(screen.getByText('WeightLoggerMock')).toBeTruthy();
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true }));
    scrollTo.mockRestore();
  });

  it('shows only the selected tracker tab on redirect', async () => {
    useLocalSearchParamsMock.mockReturnValue({ tab: 'meals', focus: '2' });

    const screen = await renderWithProviders(<TrackScreen />);

    expect(screen.getByText('MealScannerMock')).toBeTruthy();
    expect(screen.queryByText('SymptomLoggerMock')).toBeNull();
    expect(screen.queryByText('KickCounterMock')).toBeNull();
  });

  it('brings the selected filter into view and announces it', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    useLocalSearchParamsMock.mockReturnValue({ tab: 'weight', focus: '5' });
    const screen = await renderWithProviders(<TrackScreen />);

    const weight = screen.getByRole('button', { name: 'Weight', selected: true });
    expect(screen.getAllByRole('button', { selected: true })).toHaveLength(1);
    await fireEvent(weight.parent!, 'layout', { nativeEvent: { layout: { x: 420, y: 0, width: 90, height: 36 } } });
    expect(scrollTo).toHaveBeenCalledWith({ x: 380, animated: true });
    scrollTo.mockRestore();
  });

  it('shows kicks and weight in separate tabs', async () => {
    useLocalSearchParamsMock.mockReturnValue({ tab: 'kicks', focus: '3' });
    const kicksScreen = await renderWithProviders(<TrackScreen />);
    expect(kicksScreen.getByText('KickCounterMock')).toBeTruthy();
    expect(kicksScreen.queryByText('WeightLoggerMock')).toBeNull();

    useLocalSearchParamsMock.mockReturnValue({ tab: 'weight', focus: '4' });
    const weightScreen = await renderWithProviders(<TrackScreen />);
    expect(weightScreen.getByText('WeightLoggerMock')).toBeTruthy();
    expect(weightScreen.queryByText('KickCounterMock')).toBeNull();
  });
});
