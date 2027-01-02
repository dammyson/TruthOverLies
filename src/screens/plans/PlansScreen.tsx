import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {listMyPlans, listPlans, PlanProgress, PlanSummary} from '../../api/devotionalPlans';
import {useAppContext} from '../../context/AppContext';
import {useTheme} from '../../context/ThemeContext';
import {RootStackParamList} from '../../navigation/RootNavigator';
import {radius, spacing} from '../../theme/spacing';
import {typography} from '../../theme/typography';
import {CoverCard, PlanCover, planPalette} from './PlanCover';
import {LoadError, ProgressBar, usePlanStyles} from './planStyles';

/** The Plans tab: the user's plans in progress, then every other published plan. */
function PlansScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {authToken} = useAppContext();
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  // On iOS the tab bar floats over the screen, so leave room for it.
  const tabBarSpace = Platform.OS === 'ios' ? 49 + insets.bottom : 0;
  const styles = usePlanStyles();
  const [mine, setMine] = useState<PlanProgress[]>([]);
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [all, active] = await Promise.all([listPlans(), authToken ? listMyPlans(authToken) : Promise.resolve([])]);
      setPlans(all);
      setMine(active);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load plans.');
      setPlans(current => current ?? []);
    }
  }, [authToken]);

  // Reload when coming back, so progress and newly opened days are current.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const nothingLoaded = !plans?.length && !mine.length;
  const retry = () => {
    setPlans(null);
    load();
  };

  const startedIds = new Set(mine.map(p => p.planId));
  const explore = (plans ?? []).filter(p => !startedIds.has(p.id));
  const [featured, ...rest] = explore;
  const pad = spacing.md + 2;
  const contentWidth = width - pad * 2;
  const mineWidth = mine.length > 1 ? Math.round(contentWidth * 0.86) : contentWidth;

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.background}}
      contentContainerStyle={{
        padding: spacing.md + 2,
        paddingTop: insets.top + spacing.md + 2,
        paddingBottom: tabBarSpace + 100,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <View style={{marginBottom: spacing.lg}}>
        <Text style={[styles.eyebrow, {color: colors.primaryDark, marginBottom: spacing.xs}]}>Grow daily</Text>
        <Text
          style={{
            ...typography.title2,
            fontWeight: '700',
            color: colors.text,
          }}
          accessibilityRole="header"
        >
          Plans
        </Text>
        <Text
          style={{
            ...typography.subhead,
            color: colors.muted,
            marginTop: spacing.xs,
          }}
        >
          A few minutes with God each day, one topic at a time.
        </Text>
      </View>

      {/* With nothing loaded, the error takes the list's place below instead. */}
      {error && !nothingLoaded ? <Text style={styles.error}>{error}</Text> : null}

      {mine.length ? (
        <>
          <Text style={styles.eyebrow}>Your plans</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={mineWidth + spacing.sm}
            style={{marginHorizontal: -pad}}
            contentContainerStyle={{paddingHorizontal: pad, gap: spacing.sm}}
          >
            {mine.map(progress => {
              const next = progress.days.find(d => d.dayNumber === progress.nextDay);
              return (
                <Pressable
                  key={progress.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${progress.plan.title}, day ${progress.currentDay} of ${progress.dayCount}`}
                  style={({pressed}) => pressed && {opacity: 0.85, transform: [{scale: 0.985}]}}
                  onPress={() =>
                    navigation.navigate('PlanProgress', {
                      enrollmentId: progress.id,
                    })
                  }
                >
                  <CoverCard plan={progress.plan} width={mineWidth} imageHeight={Math.round(mineWidth * 0.5)}>
                    <Text style={styles.eyebrow}>
                      Day {progress.currentDay} of {progress.dayCount}
                    </Text>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {progress.plan.title}
                    </Text>
                    {next ? (
                      <Text style={[styles.subtle, {marginTop: 2}]} numberOfLines={1}>
                        {next.state === 'today' ? 'Today' : 'Catch up'}: {next.title}
                      </Text>
                    ) : null}
                    <ProgressBar done={progress.completedCount} total={progress.dayCount} />
                  </CoverCard>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      <Text style={[styles.eyebrow, mine.length ? styles.sectionGap : null]}>
        {mine.length ? 'More plans' : 'Devotional plans'}
      </Text>
      {plans === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error && nothingLoaded ? (
        <LoadError message={error} onRetry={retry} />
      ) : explore.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{mine.length ? "You've started every plan" : 'No plans yet'}</Text>
          <Text style={[styles.subtle, {marginTop: 4}]}>New plans are added regularly. Check back soon.</Text>
        </View>
      ) : (
        <>
          {/* The first plan gets the full poster treatment. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Featured: ${featured.title}, ${dayLabel(featured.dayCount)} by ${featured.authorName}`}
            style={({pressed}) => [{marginBottom: spacing.md}, pressed && {opacity: 0.88, transform: [{scale: 0.99}]}]}
            onPress={() => navigation.navigate('PlanDetail', {planId: featured.id})}
          >
            <CoverCard plan={featured} width={contentWidth} imageHeight={Math.round((contentWidth * 9) / 16)}>
              <Text style={[styles.eyebrow, {color: colors.primaryDark}]}>
                Featured · {dayLabel(featured.dayCount)}
              </Text>
              <Text style={[styles.title, {fontSize: 26, lineHeight: 32}]} numberOfLines={3}>
                {featured.title}
              </Text>
              {featured.summary ? (
                <Text style={[styles.subtle, {marginTop: 6, fontSize: 15, lineHeight: 21}]} numberOfLines={3}>
                  {featured.summary}
                </Text>
              ) : null}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: spacing.sm + 2,
                }}
              >
                {featured.feelings.slice(0, 3).map(feeling => (
                  <FeelingChip key={feeling.id} plan={featured} name={feeling.name} />
                ))}
                <Text style={styles.subtle}>by {featured.authorName}</Text>
              </View>
            </CoverCard>
          </Pressable>

          {rest.map(plan => (
            <Pressable
              key={plan.id}
              accessibilityRole="button"
              style={({pressed}) => [
                styles.card,
                {
                  flexDirection: 'row',
                  gap: spacing.md,
                  alignItems: 'center',
                  padding: spacing.sm + 2,
                },
                pressed && {opacity: 0.8},
              ]}
              onPress={() => navigation.navigate('PlanDetail', {planId: plan.id})}
            >
              <PlanCover plan={plan} width={112} height={84} radius={radius.lg} />
              <View style={{flex: 1}}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {plan.title}
                </Text>
                {plan.summary ? (
                  <Text style={[styles.subtle, {marginTop: 2}]} numberOfLines={2}>
                    {plan.summary}
                  </Text>
                ) : null}
                <Text style={[styles.subtle, {marginTop: 4}]} numberOfLines={1}>
                  {[dayLabel(plan.dayCount), plan.authorName, ...plan.feelings.slice(0, 2).map(f => f.name)].join(
                    ' · ',
                  )}
                </Text>
              </View>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

/** A feeling tag tinted with the plan's palette, so the colour still says "Anxious" or "Grateful". */
function FeelingChip({plan, name}: {plan: Parameters<typeof planPalette>[0]; name: string}) {
  const {isDark} = useTheme();
  const [deep, , light] = planPalette(plan).gradient;
  const tint = isDark ? light : deep;
  return (
    <View style={{borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: tint + '24'}}>
      <Text style={{fontSize: 12, lineHeight: 16, fontWeight: '700', color: tint}}>{name}</Text>
    </View>
  );
}

const dayLabel = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

export default PlansScreen;
