import React, {useMemo} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import dayjs from 'dayjs';

import {PlanDayState} from '../../api/devotionalPlans';
import {useTheme} from '../../context/ThemeContext';
import {typography} from '../../theme/typography';
import {radius, spacing} from '../../theme/spacing';

export function usePlanStyles() {
  const {colors, isDark} = useTheme();
  return useMemo(
    () =>
      StyleSheet.create({
        card: {
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          borderRadius: radius.xl,
          padding: spacing.md,
          marginBottom: spacing.sm,
        },
        eyebrow: {
          ...typography.eyebrow,
          color: colors.muted,
          marginBottom: spacing.sm,
        },
        sectionGap: {marginTop: spacing.lg},
        title: {...typography.title2, color: colors.text, fontWeight: '700'},
        cardTitle: {
          ...typography.headline,
          color: colors.text,
          fontWeight: '700',
        },
        body: {...typography.body, color: colors.text, lineHeight: 27},
        subtle: {...typography.footnote, color: colors.muted},
        reference: {
          ...typography.subhead,
          color: colors.primary,
          fontWeight: '700',
        },
        primaryButton: {
          backgroundColor: colors.primaryDark,
          borderRadius: radius.lg,
          paddingVertical: 14,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: spacing.md,
        },
        primaryButtonText: {
          ...typography.subhead,
          color: '#FFFDF5',
          fontWeight: '700',
        },
        secondaryButton: {
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          paddingVertical: 13,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: spacing.sm,
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
        },
        secondaryButtonText: {
          ...typography.subhead,
          color: colors.primaryDark,
          fontWeight: '600',
        },
        progressTrack: {
          height: 6,
          borderRadius: 3,
          backgroundColor: isDark ? colors.surfaceStrong : colors.backgroundAccentSoft,
          overflow: 'hidden',
          marginTop: spacing.sm,
        },
        progressFill: {
          height: 6,
          borderRadius: 3,
          backgroundColor: colors.primary,
        },
        error: {
          ...typography.footnote,
          color: colors.errorText,
          backgroundColor: colors.errorBg,
          padding: spacing.md,
          borderRadius: radius.md,
          overflow: 'hidden',
          marginBottom: spacing.md,
        },
        center: {paddingVertical: spacing.xxl, alignItems: 'center'},
      }),
    [colors, isDark],
  );
}

/** Shown in place of content that failed to load, with a way to try again. */
export function LoadError({message, onRetry}: {message: string; onRetry: () => void}) {
  const styles = usePlanStyles();
  const {colors} = useTheme();
  return (
    <View style={[styles.card, {alignItems: 'center', paddingVertical: spacing.lg}]} accessibilityRole="alert">
      <Text style={[styles.cardTitle, {textAlign: 'center'}]}>Couldn't load this</Text>
      <Text style={[styles.subtle, {marginTop: 4, textAlign: 'center'}]}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({pressed}) => [
          styles.secondaryButton,
          {marginTop: spacing.md, paddingHorizontal: spacing.lg, alignSelf: 'stretch'},
          pressed && {opacity: 0.7},
        ]}
      >
        <Text style={[styles.secondaryButtonText, {color: colors.primaryDark}]}>Try again</Text>
      </Pressable>
    </View>
  );
}

export function ProgressBar({done, total}: {done: number; total: number}) {
  const styles = usePlanStyles();
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <View
      style={styles.progressTrack}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 0,
        max: total,
        now: done,
        text: `${done} of ${total} days done`,
      }}
    >
      <View style={[styles.progressFill, {width: `${percent}%`}]} />
    </View>
  );
}

const LABELS: Record<PlanDayState, string> = {
  completed: 'Done',
  today: 'Today',
  missed: 'Not completed',
  upcoming: 'Locked',
};

/** The little marker beside each day: ✓ done, ● today, ! missed, 🔒 upcoming. */
export function DayStateBadge({state, date}: {state: PlanDayState; date: string}) {
  const {colors, isDark} = useTheme();
  const tone = {
    completed: {bg: colors.successBg, fg: colors.successText},
    today: {bg: colors.primaryDark, fg: '#FFFDF5'},
    missed: {bg: colors.errorBg, fg: colors.errorText},
    upcoming: {
      bg: isDark ? colors.surfaceStrong : colors.backgroundAccentSoft,
      fg: colors.muted,
    },
  }[state];
  const label = state === 'upcoming' ? `Opens ${dayjs(date).format('ddd D MMM')}` : LABELS[state];
  return (
    <View
      style={{
        backgroundColor: tone.bg,
        borderRadius: radius.full,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      <Text style={{...typography.caption1, color: tone.fg, fontWeight: '700'}}>{label}</Text>
    </View>
  );
}

export function progressLine(completed: number, total: number, missed: number): string {
  const base = `${completed} of ${total} ${total === 1 ? 'day' : 'days'} done`;
  return missed ? `${base} · ${missed} to catch up` : base;
}
