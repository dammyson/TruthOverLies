import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Alert, Linking, Platform, Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import DateTimePicker, {DateTimePickerEvent} from '@react-native-community/datetimepicker';

import {useTheme} from '../context/ThemeContext';
import {
  DEFAULT_DAILY_VERSE_SETTINGS,
  DailyVerseSettings,
  getDailyVerseSettings,
  setDailyVerseSettings,
} from '../notifications/dailyVerse';
import {spacing} from '../theme/spacing';

const formatTime = (hour: number, minute: number) =>
  new Date(2000, 0, 1, hour, minute).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});

/** On/off and time for the daily Verse of the Day notification (scheduled on the phone). */
function DailyVerseSetting() {
  const {colors, isDark} = useTheme();
  const [settings, setSettings] = useState<DailyVerseSettings>(DEFAULT_DAILY_VERSE_SETTINGS);
  const [showPicker, setShowPicker] = useState(false);
  const timeSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getDailyVerseSettings().then(setSettings);
    return () => {
      if (timeSaveTimer.current) clearTimeout(timeSaveTimer.current);
    };
  }, []);

  const save = async (next: DailyVerseSettings) => {
    setSettings(next);
    const allowed = await setDailyVerseSettings(next);
    if (!allowed) {
      Alert.alert(
        'Notifications are off',
        'Allow notifications for this app in Settings to get the verse of the day.',
        [
          {text: 'Not now', style: 'cancel'},
          {text: 'Open Settings', onPress: () => Linking.openSettings()},
        ],
      );
    }
  };

  // The iOS spinner reports every step while it turns, so save once it settles.
  const onTimeChange = (event: DateTimePickerEvent, picked?: Date) => {
    if (Platform.OS === 'android') setShowPicker(false);
    if (event.type !== 'set' || !picked) return;
    const next = {...settings, hour: picked.getHours(), minute: picked.getMinutes()};
    setSettings(next);
    if (timeSaveTimer.current) clearTimeout(timeSaveTimer.current);
    timeSaveTimer.current = setTimeout(() => save(next), 800);
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: {flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm},
        rowText: {flex: 1, marginRight: spacing.md},
        name: {fontSize: 16, color: colors.text},
        time: {fontSize: 14, color: colors.muted, marginTop: 2},
        timeValue: {color: colors.primaryDark, fontWeight: '600'},
      }),
    [colors],
  );

  const timeLabel = formatTime(settings.hour, settings.minute);

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          style={styles.rowText}
          disabled={!settings.enabled}
          onPress={() => setShowPicker(prev => !prev)}
          accessibilityRole="button"
          accessibilityLabel={`Verse of the Day time, ${timeLabel}`}
          accessibilityHint="Changes when the notification arrives">
          <Text style={styles.name}>Verse of the Day</Text>
          <Text style={styles.time}>
            {settings.enabled ? (
              <>
                Every day at <Text style={styles.timeValue}>{timeLabel}</Text>
              </>
            ) : (
              'Off'
            )}
          </Text>
        </Pressable>
        <Switch
          accessibilityLabel="Verse of the Day"
          value={settings.enabled}
          onValueChange={enabled => {
            if (!enabled) setShowPicker(false);
            save({...settings, enabled});
          }}
          thumbColor={colors.white}
          trackColor={{false: colors.border, true: colors.primary}}
        />
      </View>
      {showPicker && settings.enabled && (
        <DateTimePicker
          value={new Date(2000, 0, 1, settings.hour, settings.minute)}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onTimeChange}
          themeVariant={isDark ? 'dark' : 'light'}
        />
      )}
    </View>
  );
}

export default DailyVerseSetting;
