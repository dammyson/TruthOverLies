import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import dayjs from 'dayjs';

import {PlanOutlineDay, ProgressDay} from '../../api/devotionalPlans';
import {useTheme} from '../../context/ThemeContext';
import {spacing} from '../../theme/spacing';
import {typography} from '../../theme/typography';
import {dayWindow} from './dayWindow';
import {usePlanStyles} from './planStyles';

type Day = PlanOutlineDay & Partial<Pick<ProgressDay, 'state' | 'date' | 'locked'>>;

type Props = {
  days: Day[];
  /** The day to show the list around. */
  focusDay?: number;
  /** Leave out for a list that's only for looking at. */
  onOpen?: (dayNumber: number) => void;
};

/** Days added per tap, so a year-long plan doesn't open all at once. */
const STEP = 30;

/** A plan's days as compact rows. A long plan starts with the days around `focusDay`; the rest fold away. */
export function PlanDayList({days, focusDay = 1, onOpen}: Props) {
  const styles = usePlanStyles();
  const [extraBefore, setExtraBefore] = useState(0);
  const [extraAfter, setExtraAfter] = useState(0);

  const visible = dayWindow(
    days.length,
    days.findIndex(d => d.dayNumber === focusDay),
  );
  const start = Math.max(0, visible.start - extraBefore);
  const end = Math.min(days.length, visible.end + extraAfter);
  const toCatchUp = days.slice(0, start).filter(d => d.state === 'missed').length;

  return (
    <View style={[styles.card, {padding: 0, overflow: 'hidden'}]}>
      {extraBefore ? <FoldRow label="Hide earlier days" onPress={() => setExtraBefore(0)} /> : null}
      {start > 0 ? (
        <FoldRow
          divider={extraBefore > 0}
          label={`${showLabel(start, 'earlier')}${toCatchUp ? ` · ${toCatchUp} to catch up` : ''}`}
          onPress={() => setExtraBefore(extra => extra + STEP)}
        />
      ) : null}
      {days.slice(start, end).map((day, i) => (
        <DayRow key={day.dayNumber} day={day} divider={i > 0 || visible.start > 0} onOpen={onOpen} />
      ))}
      {end < days.length ? (
        <FoldRow
          divider
          label={showLabel(days.length - end, 'more')}
          onPress={() => setExtraAfter(extra => extra + STEP)}
        />
      ) : null}
      {extraAfter ? <FoldRow divider label="Show fewer days" onPress={() => setExtraAfter(0)} /> : null}
    </View>
  );
}

/** "Show 13 more days", or "Show 30 of 358 more days" when they won't all fit in one step. */
const showLabel = (left: number, kind: string) =>
  `Show ${left > STEP ? `${STEP} of ${left}` : left} ${kind} ${left === 1 ? 'day' : 'days'}`;

function DayRow({day, divider, onOpen}: {day: Day; divider: boolean; onOpen?: (dayNumber: number) => void}) {
  const {colors, isDark} = useTheme();
  const styles = usePlanStyles();
  const quiet = {
    bg: isDark ? colors.surfaceStrong : colors.backgroundAccentSoft,
    fg: colors.muted,
  };
  const tone = {
    completed: {bg: colors.successBg, fg: colors.successText, note: 'Done'},
    today: {bg: colors.primaryDark, fg: '#FFFDF5', note: 'Today'},
    missed: {bg: colors.errorBg, fg: colors.errorText, note: 'Catch up'},
    upcoming: {
      ...quiet,
      note: day.date ? dayjs(day.date).format('ddd D MMM') : '',
    },
    none: {...quiet, note: ''},
  }[day.state ?? 'none'];
  const references = day.scriptureReferences.join(' · ');
  const spokenNote =
    day.state === 'upcoming' && day.date ? `opens ${dayjs(day.date).format('dddd D MMMM')}` : tone.note;

  const content = (
    <>
      <View style={[row.number, {backgroundColor: tone.bg}]}>
        <Text style={{...typography.footnote, color: tone.fg, fontWeight: '700'}}>
          {day.state === 'completed' ? '✓' : day.dayNumber}
        </Text>
      </View>
      <View style={{flex: 1}}>
        <Text
          numberOfLines={onOpen ? 1 : 2}
          style={{
            ...typography.subhead,
            color: colors.text,
            fontWeight: day.state === 'today' ? '700' : '600',
          }}
        >
          {day.title}
        </Text>
        {references ? (
          <Text numberOfLines={1} style={styles.subtle}>
            {references}
          </Text>
        ) : null}
      </View>
      {tone.note ? (
        <Text
          style={{
            ...typography.caption1,
            fontWeight: '700',
            color: day.state === 'today' ? colors.primary : day.state === 'upcoming' ? colors.muted : tone.fg,
          }}
        >
          {tone.note}
        </Text>
      ) : null}
    </>
  );
  const style = [
    row.base,
    divider && {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
  ];
  const label = [`Day ${day.dayNumber}`, day.title, references, spokenNote].filter(Boolean).join(', ');

  if (!onOpen) {
    return (
      <View style={style} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      disabled={day.locked}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!day.locked}}
      style={({pressed}) => [style, day.locked && {opacity: 0.6}, pressed && {opacity: 0.7}]}
      onPress={() => onOpen(day.dayNumber)}
    >
      {content}
    </Pressable>
  );
}

function FoldRow({label, divider, onPress}: {label: string; divider?: boolean; onPress: () => void}) {
  const {colors} = useTheme();
  const styles = usePlanStyles();
  return (
    <Pressable
      accessibilityRole="button"
      style={({pressed}) => [
        row.fold,
        divider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        },
        pressed && {opacity: 0.7},
      ]}
      onPress={onPress}
    >
      <Text style={styles.reference}>{label}</Text>
    </Pressable>
  );
}

const row = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  number: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fold: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
