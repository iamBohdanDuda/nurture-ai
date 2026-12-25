import { Alert } from 'react-native';

/** Asks before sending AI output for review, then says truthfully whether it was stored. */
export function confirmReport(title: string, send: () => Promise<void>) {
  Alert.alert(
    title,
    'Its text will be saved for our safety review and kept until you delete your account. If you have urgent symptoms or medical concerns, contact your healthcare provider or emergency services now.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        onPress: () =>
          send().then(
            () => Alert.alert('Report saved', 'Thank you for helping keep NurtureAI safe.'),
            () => Alert.alert('Not reported', 'Check your connection and try again.')
          ),
      },
    ]
  );
}
