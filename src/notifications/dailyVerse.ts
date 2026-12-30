// Daily "Verse of the Day" notification, scheduled on the phone itself.
//
// Each time the app opens (at most once a day), it schedules one notification per day at
// the chosen time, in the phone's own time zone: VERSE_DAYS days carrying that day's verse,
// then REMINDER_DAYS more with a generic reminder, so people who don't open the app for a
// while still get a daily nudge. Each is a one-off: iOS ignores the start date of a
// repeating trigger, and allows at most 64 pending notifications per app.

import {useEffect} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AlarmType,
  AndroidImportance,
  AuthorizationStatus,
  TriggerType,
  type TimestampTrigger,
} from '@notifee/react-native';

import {getVerseOfTheDay} from '../api/verseOfTheDay';

const SETTINGS_KEY = 'daily_verse_notification_settings';
const LAST_SYNC_KEY = 'daily_verse_notification_last_sync';
const CHANNEL_ID = 'daily-verse';
const ID_PREFIX = 'daily-verse-';
const VERSE_CACHE_KEY = 'daily_verse_notification_verses';
const VERSE_DAYS = 30;
const REMINDER_DAYS = 30;
const GENERIC_BODY = 'Your verse for today is ready. Tap to read it.';

export type DailyVerseSettings = {enabled: boolean; hour: number; minute: number};

export const DEFAULT_DAILY_VERSE_SETTINGS: DailyVerseSettings = {
  enabled: true,
  hour: 7,
  minute: 30,
};

export async function getDailyVerseSettings(): Promise<DailyVerseSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    return raw ? {...DEFAULT_DAILY_VERSE_SETTINGS, ...JSON.parse(raw)} : DEFAULT_DAILY_VERSE_SETTINGS;
  } catch {
    return DEFAULT_DAILY_VERSE_SETTINGS;
  }
}

/** Saves the setting and reschedules straight away. Returns false if notifications are blocked. */
export async function setDailyVerseSettings(settings: DailyVerseSettings): Promise<boolean> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  return syncDailyVerseNotifications({force: true});
}

/** Local calendar date, e.g. "2026-12-29". */
function dateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function cancelScheduled(): Promise<void> {
  const ids = await notifee.getTriggerNotificationIds();
  await notifee.cancelTriggerNotifications(ids.filter(id => id.startsWith(ID_PREFIX)));
}

async function hasPermission(): Promise<boolean> {
  const settings = await notifee.requestPermission();
  return (
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
  );
}

let syncing: Promise<boolean> | null = null;

/**
 * Brings the scheduled notifications in line with the setting. Cheap to call often:
 * unless forced, it does the work once per day. Returns false if notifications are blocked.
 */
export function syncDailyVerseNotifications({force = false} = {}): Promise<boolean> {
  // A forced sync (a changed setting) runs again after any sync already under way.
  const run: Promise<boolean> =
    syncing && force
      ? syncing.catch(() => true).then(() => runSync(true))
      : syncing ?? runSync(force);
  const tracked = run.finally(() => {
    if (syncing === tracked) syncing = null;
  });
  syncing = tracked;
  return tracked;
}

async function runSync(force: boolean): Promise<boolean> {
  const settings = await getDailyVerseSettings();
  if (!settings.enabled) {
    await cancelScheduled();
    await AsyncStorage.removeItem(LAST_SYNC_KEY);
    return true;
  }

  const now = new Date();
  // Times are scheduled in the phone's current time zone, so a change of zone (travel, or a
  // daylight-saving switch) must reschedule even if today's sync already ran.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  const syncStamp = `${dateKey(now)}@${settings.hour}:${settings.minute}@${timeZone}${now.getTimezoneOffset()}`;
  if (!force && (await AsyncStorage.getItem(LAST_SYNC_KEY)) === syncStamp) return true;

  if (!(await hasPermission())) return false;

  await notifee.createChannel({
    id: CHANNEL_ID,
    name: 'Verse of the Day',
    importance: AndroidImportance.DEFAULT,
  });

  // Verses already fetched, by date, so changing the time doesn't download them again.
  let cache: Record<string, string> = {};
  try {
    cache = JSON.parse((await AsyncStorage.getItem(VERSE_CACHE_KEY)) ?? '{}');
  } catch {
    cache = {};
  }

  // Fetch first, so a slow network never leaves a gap between cancelling and scheduling.
  const days: Array<{when: Date; key: string; body: string}> = [];
  const freshCache: Record<string, string> = {};
  for (let i = 0; i < VERSE_DAYS + REMINDER_DAYS; i++) {
    const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, settings.hour, settings.minute);
    if (when.getTime() <= now.getTime() + 60_000) continue;
    const key = dateKey(when);
    let body = GENERIC_BODY;
    if (i < VERSE_DAYS) {
      if (cache[key]) {
        body = cache[key];
      } else {
        try {
          const verse = (await getVerseOfTheDay(key))?.[0];
          // For dates with no verse yet, the API returns an older one: keep the reminder.
          if (verse?.text && verse.date === key) {
            body = `“${verse.text}” — ${verse.book} ${verse.chapter}:${verse.verse}`;
          }
        } catch {
          // Keep the generic reminder for this day; the next sync tries again.
        }
      }
      if (body !== GENERIC_BODY) freshCache[key] = body;
    }
    days.push({when, key, body});
  }

  await cancelScheduled();
  for (const day of days) {
    const trigger: TimestampTrigger = {
      type: TriggerType.TIMESTAMP,
      timestamp: day.when.getTime(),
      // Android: by default Notifee schedules through WorkManager, which battery saving can
      // hold back for hours. An alarm that may fire while the phone is idle arrives within
      // minutes, and unlike an exact alarm needs no special permission.
      alarmManager: {type: AlarmType.SET_AND_ALLOW_WHILE_IDLE},
    };
    await notifee.createTriggerNotification(
      {
        id: `${ID_PREFIX}${day.key}`,
        title: 'Verse of the Day',
        body: day.body,
        data: {type: 'verse_of_the_day', date: day.key},
        android: {
          channelId: CHANNEL_ID,
          smallIcon: 'ic_notification',
          color: '#3A2620',
          pressAction: {id: 'default'},
        },
      },
      trigger,
    );
  }

  await AsyncStorage.setItem(VERSE_CACHE_KEY, JSON.stringify(freshCache));
  await AsyncStorage.setItem(LAST_SYNC_KEY, syncStamp);
  return true;
}

/** Keeps the daily verse scheduled while someone is signed in: on start and each time the app reopens. */
export function useDailyVerseNotifications(active: boolean) {
  useEffect(() => {
    if (!active) return;
    syncDailyVerseNotifications().catch(error => console.warn('[daily verse] could not schedule', error));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') syncDailyVerseNotifications().catch(() => {});
    });
    return () => sub.remove();
  }, [active]);
}
