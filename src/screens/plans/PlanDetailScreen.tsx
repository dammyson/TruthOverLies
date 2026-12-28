import React, {useCallback, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import dayjs from 'dayjs';

import {getPlan, PlanDetail, startPlan} from '../../api/devotionalPlans';
import {useAppContext} from '../../context/AppContext';
import {useTheme} from '../../context/ThemeContext';
import {RootStackParamList} from '../../navigation/RootNavigator';
import {spacing} from '../../theme/spacing';
import {PlanHero} from './PlanCover';
import {usePlanStyles} from './planStyles';

type Props = NativeStackScreenProps<RootStackParamList, 'PlanDetail'>;

function PlanDetailScreen({navigation, route}: Props) {
  const {planId} = route.params;
  const {authToken} = useAppContext();
  const {colors} = useTheme();
  const styles = usePlanStyles();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!authToken) {
        setError('Sign in to read and start devotional plans.');
        return;
      }
      getPlan(authToken, planId)
        .then(setPlan)
        .catch(e => setError(e instanceof Error ? e.message : 'Could not load this plan.'));
    }, [authToken, planId]),
  );

  const start = async () => {
    if (!authToken || !plan) return;
    setStarting(true);
    setError(null);
    try {
      const progress = await startPlan(authToken, plan.id);
      navigation.replace('PlanProgress', {enrollmentId: progress.id});
      if (progress.nextDay) {
        navigation.navigate('PlanDay', {
          enrollmentId: progress.id,
          dayNumber: progress.nextDay,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start this plan.');
    } finally {
      setStarting(false);
    }
  };

  if (!plan) {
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

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.background}}
      contentContainerStyle={{paddingBottom: 80}}
      contentInsetAdjustmentBehavior="never"
    >
      <PlanHero plan={plan}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
            marginBottom: spacing.sm,
          }}
        >
          <View style={[pill.base, {backgroundColor: colors.primaryDark}]}>
            <Text style={[pill.text, {color: '#FFFDF5'}]}>{plan.dayCount}-day plan</Text>
          </View>
          {plan.feelings.slice(0, 3).map(feeling => (
            <View
              key={feeling.id}
              style={[
                pill.base,
                {
                  backgroundColor: colors.background + 'E6',
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[pill.text, {color: colors.text}]}>{feeling.name}</Text>
            </View>
          ))}
        </View>
        <Text style={[styles.title, {fontSize: 30, lineHeight: 36}]} accessibilityRole="header">
          {plan.title}
        </Text>
        <Text style={[styles.subtle, {marginTop: 4}]}>by {plan.authorName}</Text>
      </PlanHero>

      <View style={{paddingHorizontal: spacing.md + 2}}>
        {plan.summary ? (
          <Text style={[styles.body, {color: colors.muted, marginTop: spacing.md}]}>{plan.summary}</Text>
        ) : null}
        {plan.description ? <Text style={[styles.body, {marginTop: spacing.md}]}>{plan.description}</Text> : null}

        {error ? <Text style={[styles.error, {marginTop: spacing.md}]}>{error}</Text> : null}

        {!plan.enrollment && plan.completedBefore ? <CompletedBeforeNote {...plan.completedBefore} /> : null}

        {plan.enrollment ? (
          <Pressable
            accessibilityRole="button"
            style={({pressed}) => [styles.primaryButton, pressed && {opacity: 0.85}]}
            onPress={() =>
              navigation.replace('PlanProgress', {
                enrollmentId: plan.enrollment!.id,
              })
            }
          >
            <Text style={styles.primaryButtonText}>Continue · Day {plan.enrollment.currentDay}</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={starting}
            style={({pressed}) => [styles.primaryButton, (pressed || starting) && {opacity: 0.85}]}
            onPress={start}
          >
            {starting ? (
              <ActivityIndicator color="#FFFDF5" />
            ) : (
              <Text style={styles.primaryButtonText}>{plan.completedBefore ? 'Start again today' : 'Start today'}</Text>
            )}
          </Pressable>
        )}
        {!plan.enrollment ? (
          <Text style={[styles.subtle, {textAlign: 'center', marginTop: spacing.sm}]}>
            You'll get one day each day, starting today.
          </Text>
        ) : null}

        <Text style={[styles.eyebrow, styles.sectionGap]}>What's inside</Text>
        {plan.days.map(day => (
          <View key={day.dayNumber} style={styles.card}>
            <Text style={styles.subtle}>Day {day.dayNumber}</Text>
            <Text style={[styles.cardTitle, {marginTop: 2}]}>{day.title}</Text>
            {day.scriptureReferences.length ? (
              <Text style={[styles.subtle, {marginTop: 4}]}>{day.scriptureReferences.join(' · ')}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const pill = StyleSheet.create({
  base: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  text: {fontSize: 12, lineHeight: 16, fontWeight: '700'},
});

/** Shown on a plan the user has finished before, so starting it again is a conscious choice. */
function CompletedBeforeNote({times, lastCompletedAt}: {times: number; lastCompletedAt: string | null}) {
  const {colors} = useTheme();
  const styles = usePlanStyles();
  const when = lastCompletedAt ? dayjs(lastCompletedAt).format('D MMMM YYYY') : null;
  const headline = times > 1 ? `You've completed this plan ${times} times` : "You've completed this plan";
  return (
    <View
      accessible
      accessibilityRole="text"
      style={[
        styles.card,
        {
          flexDirection: 'row',
          gap: spacing.sm + 4,
          alignItems: 'center',
          marginTop: spacing.md,
          marginBottom: 0,
        },
      ]}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{color: '#FFFDF5', fontWeight: '700', fontSize: 16}} importantForAccessibility="no">
          ✓
        </Text>
      </View>
      <View style={{flex: 1}}>
        <Text style={styles.cardTitle}>{headline}</Text>
        <Text style={[styles.subtle, {marginTop: 2}]}>
          {when ? `Last finished on ${when}. ` : ''}You can go through it again whenever you like.
        </Text>
      </View>
    </View>
  );
}

export default PlanDetailScreen;
