import React, {useCallback, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, ScrollView, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import dayjs from 'dayjs';

import {getProgress, leavePlan, PlanProgress, startPlan} from '../../api/devotionalPlans';
import {useAppContext} from '../../context/AppContext';
import {useTheme} from '../../context/ThemeContext';
import {RootStackParamList} from '../../navigation/RootNavigator';
import {spacing} from '../../theme/spacing';
import {PlanHero} from './PlanCover';
import {DayStateBadge, ProgressBar, progressLine, usePlanStyles} from './planStyles';

type Props = NativeStackScreenProps<RootStackParamList, 'PlanProgress'>;

function PlanProgressScreen({navigation, route}: Props) {
  const {enrollmentId} = route.params;
  const {authToken} = useAppContext();
  const {colors} = useTheme();
  const styles = usePlanStyles();
  const insets = useSafeAreaInsets();
  const [progress, setProgress] = useState<PlanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!authToken) return;
      getProgress(authToken, enrollmentId)
        .then(setProgress)
        .catch(e => setError(e instanceof Error ? e.message : 'Could not load your progress.'));
    }, [authToken, enrollmentId]),
  );

  const confirmLeave = () =>
    Alert.alert('Leave this plan?', "Your progress won't be kept. You can start the plan again any time.", [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Leave plan',
        style: 'destructive',
        onPress: async () => {
          if (!authToken) return;
          try {
            await leavePlan(authToken, enrollmentId);
            navigation.goBack();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not leave the plan.');
          }
        },
      },
    ]);

  const restart = async () => {
    if (!authToken || !progress) return;
    try {
      const fresh = await startPlan(authToken, progress.planId, true);
      navigation.replace('PlanProgress', {enrollmentId: fresh.id});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the plan again.');
    }
  };

  if (!progress) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          padding: spacing.md + 2,
          paddingTop: insets.top + 64,
        }}
      >
        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : (
          <ActivityIndicator style={{marginTop: 40}} color={colors.primary} />
        )}
      </View>
    );
  }

  const next = progress.days.find(d => d.dayNumber === progress.nextDay);
  const finished = progress.status === 'completed';

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.background}}
      contentContainerStyle={{paddingBottom: 80}}
      contentInsetAdjustmentBehavior="never"
    >
      <PlanHero plan={progress.plan} ratio={0.62}>
        <Text style={styles.eyebrow}>
          Started {dayjs(progress.startDate).format('D MMM')} · {progress.plan.authorName}
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {progress.plan.title}
        </Text>
      </PlanHero>
      <View style={{paddingHorizontal: spacing.md + 2}}>
        <ProgressBar done={progress.completedCount} total={progress.dayCount} />
        <Text style={[styles.subtle, {marginTop: 6}]}>
          {progressLine(progress.completedCount, progress.dayCount, progress.missedCount)}
        </Text>

        {error ? <Text style={[styles.error, {marginTop: spacing.md}]}>{error}</Text> : null}

        {finished ? (
          <View
            style={[
              styles.card,
              {
                marginTop: spacing.md,
                backgroundColor: colors.successBg,
                borderColor: colors.successBg,
              },
            ]}
          >
            <Text style={[styles.cardTitle, {color: colors.successText}]}>You finished this plan 🎉</Text>
            <Text style={[styles.subtle, {color: colors.successText, marginTop: 4}]}>
              Well done for sticking with it. Read any day again below.
            </Text>
          </View>
        ) : next ? (
          <Pressable
            accessibilityRole="button"
            style={({pressed}) => [styles.primaryButton, pressed && {opacity: 0.85}]}
            onPress={() =>
              navigation.navigate('PlanDay', {
                enrollmentId,
                dayNumber: next.dayNumber,
              })
            }
          >
            <Text style={styles.primaryButtonText}>
              {next.state === 'today' ? `Read day ${next.dayNumber}` : `Catch up on day ${next.dayNumber}`}
            </Text>
          </Pressable>
        ) : (
          <View style={[styles.card, {marginTop: spacing.md}]}>
            <Text style={styles.cardTitle}>You're up to date</Text>
            <Text style={[styles.subtle, {marginTop: 4}]}>The next day opens tomorrow.</Text>
          </View>
        )}

        <Text style={[styles.eyebrow, styles.sectionGap]}>Days</Text>
        {progress.days.map(day => (
          <Pressable
            key={day.dayNumber}
            disabled={day.locked}
            accessibilityRole="button"
            accessibilityState={{disabled: day.locked}}
            accessibilityHint={day.locked ? `Opens on ${dayjs(day.date).format('dddd D MMMM')}` : undefined}
            style={({pressed}) => [styles.card, day.locked && {opacity: 0.55}, pressed && {opacity: 0.8}]}
            onPress={() =>
              navigation.navigate('PlanDay', {
                enrollmentId,
                dayNumber: day.dayNumber,
              })
            }
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Text style={styles.subtle}>Day {day.dayNumber}</Text>
              <DayStateBadge state={day.state} date={day.date} />
            </View>
            <Text style={[styles.cardTitle, {marginTop: 4}]}>{day.title}</Text>
            {day.scriptureReferences.length ? (
              <Text style={[styles.subtle, {marginTop: 2}]}>{day.scriptureReferences.join(' · ')}</Text>
            ) : null}
          </Pressable>
        ))}

        {finished ? (
          <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={restart}>
            <Text style={styles.secondaryButtonText}>Start again from day 1</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={confirmLeave}>
            <Text style={[styles.secondaryButtonText, {color: colors.errorText}]}>Leave plan</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

export default PlanProgressScreen;
