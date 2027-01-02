import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import dayjs from 'dayjs';

import {getPlanDay, PlanDayContent, PlanProgress, setDayComplete} from '../../api/devotionalPlans';
import {useAppContext} from '../../context/AppContext';
import {useBibleNav} from '../../context/BibleNavContext';
import {useTheme} from '../../context/ThemeContext';
import {RootStackParamList} from '../../navigation/RootNavigator';
import {typography} from '../../theme/typography';
import {radius, spacing} from '../../theme/spacing';
import {PassageTarget} from '../../utils/verseNavigation';
import {PlanPassage} from './PlanPassage';
import {DayStateBadge, LoadError, usePlanStyles} from './planStyles';

type Props = NativeStackScreenProps<RootStackParamList, 'PlanDay'>;

function PlanDayScreen({navigation, route}: Props) {
  const {enrollmentId, dayNumber} = route.params;
  const {authToken} = useAppContext();
  const {navigateTo} = useBibleNav();
  const {colors, isDark} = useTheme();
  const styles = usePlanStyles();
  const [day, setDay] = useState<PlanDayContent | null>(null);
  const [progress, setProgress] = useState<Pick<PlanProgress, 'days' | 'status'> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 0 is the devotional; 1..n are the day's Bible readings, in order.
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const load = useCallback(() => {
    if (!authToken) return;
    setDay(null);
    setError(null);
    setPage(0);
    getPlanDay(authToken, enrollmentId, dayNumber)
      .then(setDay)
      .catch(e => setError(e instanceof Error ? e.message : 'Could not open this day.'));
  }, [authToken, enrollmentId, dayNumber]);

  useEffect(load, [load]);

  const goTo = (next: number) => {
    setPage(next);
    scrollRef.current?.scrollTo({y: 0, animated: false});
  };

  const openInBible = (target: PassageTarget) => {
    navigation.popToTop();
    navigateTo(target);
  };

  const toggle = async () => {
    if (!authToken || !day) return;
    const complete = day.state !== 'completed';
    setSaving(true);
    try {
      const updated = await setDayComplete(authToken, enrollmentId, dayNumber, complete);
      const entry = updated.days.find(d => d.dayNumber === dayNumber);
      setDay({
        ...day,
        state: entry?.state ?? day.state,
        completedAt: entry?.completedAt ?? null,
      });
      setProgress(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your progress.');
    } finally {
      setSaving(false);
    }
  };

  if (!day) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          padding: spacing.md + 2,
        }}
      >
        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : (
          <ActivityIndicator style={{marginTop: 40}} color={colors.primary} />
        )}
      </View>
    );
  }

  const done = day.state === 'completed';
  const nextLocked = day.nextDayLocked;
  const finished = progress?.status === 'completed';
  const readings = day.scriptureReferences;
  const pageLabels = ['Devotional', ...readings];
  const pageCount = pageLabels.length;
  const current = Math.min(page, pageCount - 1);

  return (
    <View style={{flex: 1, backgroundColor: colors.background}}>
      {pageCount > 1 ? <PagePager labels={pageLabels} current={current} onChange={goTo} /> : null}

      <ScrollView
        ref={scrollRef}
        style={{flex: 1}}
        contentContainerStyle={{padding: spacing.md + 2, paddingBottom: 80}}
      >
        {current === 0 ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: spacing.sm,
              }}
            >
              <Text style={[styles.eyebrow, {marginBottom: 0}]}>
                Day {day.dayNumber} of {day.plan.dayCount}
              </Text>
              <DayStateBadge state={day.state} date={day.date} />
            </View>
            <Text style={styles.title} accessibilityRole="header">
              {day.title}
            </Text>
            <Text style={[styles.subtle, {marginTop: 4}]}>
              {day.plan.title} · {dayjs(day.date).format('dddd D MMMM')}
            </Text>
            {day.state === 'missed' ? (
              <Text style={[styles.subtle, {marginTop: spacing.sm, color: colors.errorText}]}>
                You didn't finish this day yet. It's never too late to catch up.
              </Text>
            ) : null}

            {readings.length ? (
              <View
                style={{
                  marginTop: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.lg,
                  backgroundColor: isDark ? colors.surface : colors.backgroundAccentSoft,
                  gap: 6,
                }}
              >
                <Text style={{...typography.eyebrow, color: colors.muted}}>Read</Text>
                {readings.map((reference, i) => (
                  <Pressable
                    key={`${i}-${reference}`}
                    accessibilityRole="button"
                    accessibilityHint="Shows this passage"
                    hitSlop={8}
                    onPress={() => goTo(i + 1)}
                  >
                    <Text style={styles.reference}>{reference} ›</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {error ? <Text style={[styles.error, {marginTop: spacing.md}]}>{error}</Text> : null}

            <Text style={[styles.body, {marginTop: spacing.lg}]}>{day.body}</Text>

            {day.reflection ? (
              <View style={[styles.card, {marginTop: spacing.lg}]}>
                <Text style={styles.eyebrow}>Reflect</Text>
                <Text style={styles.body}>{day.reflection}</Text>
              </View>
            ) : null}
            {day.prayer ? (
              <View style={[styles.card, {marginTop: spacing.sm}]}>
                <Text style={styles.eyebrow}>Pray</Text>
                <Text style={[styles.body, {fontStyle: 'italic'}]}>{day.prayer}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <PlanPassage
            key={`${current}-${readings[current - 1]}`}
            reference={readings[current - 1]}
            onOpenInBible={openInBible}
          />
        )}

        {current < pageCount - 1 ? (
          <Pressable
            accessibilityRole="button"
            style={({pressed}) => [styles.secondaryButton, {marginTop: spacing.lg}, pressed && {opacity: 0.85}]}
            onPress={() => goTo(current + 1)}
          >
            <Text style={styles.secondaryButtonText}>
              {current === 0 ? 'Read' : 'Next'}: {pageLabels[current + 1]} →
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{checked: done, busy: saving}}
          disabled={saving}
          style={({pressed}) => [
            done ? styles.secondaryButton : styles.primaryButton,
            {marginTop: spacing.lg},
            (pressed || saving) && {opacity: 0.85},
          ]}
          onPress={toggle}
        >
          {saving ? (
            <ActivityIndicator color={done ? colors.primary : '#FFFDF5'} />
          ) : (
            <Text style={done ? styles.secondaryButtonText : styles.primaryButtonText}>
              {done ? '✓ Done — tap to undo' : 'Mark day as done'}
            </Text>
          )}
        </Pressable>
        {finished ? (
          <Text
            style={[
              styles.subtle,
              {
                textAlign: 'center',
                marginTop: spacing.sm,
                color: colors.successText,
              },
            ]}
          >
            That was the last one. You finished the plan! 🎉
          </Text>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            gap: spacing.sm,
            marginTop: spacing.md,
          }}
        >
          {day.previousDay ? (
            <Pressable
              accessibilityRole="button"
              style={[styles.secondaryButton, {flex: 1}]}
              onPress={() => navigation.setParams({dayNumber: day.previousDay!})}
            >
              <Text style={styles.secondaryButtonText}>← Day {day.previousDay}</Text>
            </Pressable>
          ) : null}
          {day.nextDay ? (
            <Pressable
              accessibilityRole="button"
              disabled={nextLocked}
              style={[styles.secondaryButton, {flex: 1}, nextLocked && {opacity: 0.5}]}
              onPress={() => navigation.setParams({dayNumber: day.nextDay!})}
            >
              <Text style={styles.secondaryButtonText}>
                {nextLocked && day.nextDayDate
                  ? `Day ${day.nextDay} opens ${dayjs(day.nextDayDate).format('ddd')}`
                  : `Day ${day.nextDay} →`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

/** ‹ Devotional · John 14:1-6 › — steps between the devotional and each of the day's readings. */
function PagePager({labels, current, onChange}: {labels: string[]; current: number; onChange: (page: number) => void}) {
  const {colors, isDark} = useTheme();
  const atStart = current === 0;
  const atEnd = current === labels.length - 1;

  const arrow = (direction: 'back' | 'forward') => {
    const disabled = direction === 'back' ? atStart : atEnd;
    const target = direction === 'back' ? current - 1 : current + 1;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={disabled ? undefined : `${direction === 'back' ? 'Previous' : 'Next'}: ${labels[target]}`}
        accessibilityState={{disabled}}
        disabled={disabled}
        hitSlop={6}
        onPress={() => onChange(target)}
        style={({pressed}) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          opacity: disabled ? 0.3 : pressed ? 0.7 : 1,
        })}
      >
        <Text
          style={{
            fontSize: 24,
            lineHeight: 26,
            fontWeight: '600',
            color: colors.primaryDark,
          }}
        >
          {direction === 'back' ? '‹' : '›'}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        backgroundColor: colors.background,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
      }}
    >
      {arrow('back')}
      <View style={{flex: 1, alignItems: 'center'}} accessible accessibilityLiveRegion="polite">
        <Text
          numberOfLines={1}
          style={{
            ...typography.subhead,
            fontWeight: '700',
            color: colors.text,
          }}
        >
          {labels[current]}
        </Text>
        <View
          style={{flexDirection: 'row', gap: 5, marginTop: 5}}
          accessibilityLabel={`${current + 1} of ${labels.length}`}
        >
          {labels.map((label, i) => (
            <View
              key={`${i}-${label}`}
              style={{
                width: i === current ? 14 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: i === current ? colors.primary : colors.border,
              }}
            />
          ))}
        </View>
      </View>
      {arrow('forward')}
    </View>
  );
}

export default PlanDayScreen;
