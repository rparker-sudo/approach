import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Rest done, rotate, and (2.5.0) pause and resume. */
export function buzz() {
  if (Platform.OS === 'web') {
    try {
      (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.([200, 100, 200]);
    } catch {
      /* not supported */
    }
  } else {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }
}
