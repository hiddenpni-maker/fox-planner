import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { LanguageCode, ReminderItem, TextToneId } from '../types/planner';
import { buildPlayfulReminderCopy } from './reminderCopy';

export { buildPlayfulReminderCopy };

const ANDROID_CHANNEL_ID = 'pni-reminders-v2';
const ACTION_CATEGORY_ID = 'pni_reminder_actions';

let mobileChannelReady = false;

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Safe fallback if handler cannot bind in a headless runtime.
  }
}

/** Configures Android high-priority heads-up channel (with double-pulse vibration & orange LED) and quick actions. */
async function ensureMobileNotificationChannel(): Promise<void> {
  if (mobileChannelReady || Platform.OS === 'web') return;
  mobileChannelReady = true;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: 'یادآورهای پنی (Pni Reminders)',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 180, 120, 220],
        lightColor: '#E8915E',
        sound: 'default',
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }

    await Notifications.setNotificationCategoryAsync(ACTION_CATEGORY_ID, [
      {
        identifier: 'START_NOW',
        buttonTitle: 'انجامش میدم!',
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'SNOOZE_10',
        buttonTitle: '۱۰ دقیقه بعد',
        options: { opensAppToForeground: false },
      },
    ]);
  } catch {
    // Gracefully ignore on runtimes that do not support channels/categories.
  }
}

/** Requests local notification permissions on Mobile (expo-notifications) OR Web (Browser Notification API). */
export async function ensureLocalNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      const g = globalThis as unknown as {
        Notification?: {
          permission: string;
          requestPermission: () => Promise<string>;
        };
      };
      if (!g.Notification) return false;
      if (g.Notification.permission === 'granted') return true;
      if (g.Notification.permission === 'denied') return false;
      const res = await g.Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }

  try {
    await ensureMobileNotificationChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

/**
 * Fires a real OS/Browser desktop notification on Web with Pni's creative copy,
 * clicks focus the tab, and briefly flashes the browser tab title so it's impossible to miss.
 */
export async function triggerWebSystemNotification(
  reminder: Pick<ReminderItem, 'title' | 'details' | 'tone'>,
  lang: LanguageCode,
  textTone: TextToneId = 'standard'
): Promise<boolean> {
  if (Platform.OS !== 'web') return false;
  const { title, body } = buildPlayfulReminderCopy(reminder, lang, textTone);

  // Creative tab title flash (works even if OS notifications are muted)
  try {
    const doc = (globalThis as unknown as { document?: { title: string } }).document;
    if (doc) {
      const originalTitle = doc.title;
      let toggle = true;
      const flashTimer = setInterval(() => {
        doc.title = toggle ? `🔔 ${reminder.title} — Pni` : originalTitle;
        toggle = !toggle;
      }, 900);
      setTimeout(() => {
        clearInterval(flashTimer);
        doc.title = originalTitle;
      }, 9000);
    }
  } catch {
    // Ignore if document is unavailable.
  }

  try {
    const granted = await ensureLocalNotificationPermission();
    if (!granted) return false;
    const g = globalThis as unknown as {
      Notification?: new (
        title: string,
        opts?: { body?: string; icon?: string; tag?: string; requireInteraction?: boolean }
      ) => { onclick?: () => void };
      focus?: () => void;
    };
    if (!g.Notification) return false;

    const notif = new g.Notification(title, {
      body,
      icon: '/favicon.png',
      tag: `pni-rem-${reminder.title}`,
      requireInteraction: false,
    });
    notif.onclick = () => {
      try {
        g.focus?.();
      } catch {
        // Ignore window focus errors.
      }
    };
    return true;
  } catch {
    return false;
  }
}

/** Schedules a local device notification on Android/iOS (with heads-up channel & quick actions) and returns its ID. */
export async function scheduleDeviceReminder(
  reminder: ReminderItem,
  lang: LanguageCode,
  textTone: TextToneId = 'standard'
): Promise<string | undefined> {
  if (!reminder.enabled) return undefined;

  // On Web, request browser notification permission upfront so system alerts work when the reminder fires
  if (Platform.OS === 'web') {
    void ensureLocalNotificationPermission();
    return undefined;
  }

  const granted = await ensureLocalNotificationPermission();
  if (!granted) return undefined;

  const { title, body } = buildPlayfulReminderCopy(reminder, lang, textTone);
  const content: Notifications.NotificationContentInput = {
    title,
    body,
    sound: 'default',
    categoryIdentifier: ACTION_CATEGORY_ID,
    priority: Notifications.AndroidNotificationPriority.MAX,
    ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
  };

  try {
    if (reminder.notificationId) {
      await Notifications.cancelScheduledNotificationAsync(reminder.notificationId).catch(() => {});
    }

    if (reminder.repeat === 'daily') {
      return await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: reminder.hour,
          minute: reminder.minute,
        },
      });
    }

    const [y, m, d] = reminder.dateKey.split('-').map(Number);
    const targetDate = new Date(y, (m || 1) - 1, d || 1, reminder.hour, reminder.minute, 0);
    if (reminder.repeat === 'weekly') {
      return await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: targetDate.getDay() + 1, // 1=Sun..7=Sat
          hour: reminder.hour,
          minute: reminder.minute,
        },
      });
    }

    if (targetDate.getTime() <= Date.now() + 2000) {
      return undefined;
    }

    return await Notifications.scheduleNotificationAsync({
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: targetDate,
      },
    });
  } catch {
    return undefined;
  }
}

export async function cancelDeviceReminder(notificationId?: string): Promise<void> {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore already canceled IDs.
  }
}
