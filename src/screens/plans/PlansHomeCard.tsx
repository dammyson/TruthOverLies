import React, {useCallback, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {listMyPlans, PlanProgress} from '../../api/devotionalPlans';
import {useAppContext} from '../../context/AppContext';
import {TAB, useTabNav} from '../../context/TabNavContext';
import {RootStackParamList} from '../../navigation/RootNavigator';
import {radius, spacing} from '../../theme/spacing';
import {PlanCover} from './PlanCover';
import {ProgressBar, usePlanStyles} from './planStyles';
import {useTheme} from '../../context/ThemeContext';

/** Home screen entry point: the plan in progress, or an invitation to start one. */
function PlansHomeCard() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {authToken} = useAppContext();
  const {jumpTo} = useTabNav();
  const {colors} = useTheme();
  const styles = usePlanStyles();
  const [active, setActive] = useState<PlanProgress | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!authToken) return;
      listMyPlans(authToken)
        .then(items => setActive(items[0] ?? null))
        .catch(() => {});
    }, [authToken]),
  );

  const next = active?.days.find(d => d.dayNumber === active.nextDay);
  // Before anyone starts a plan, the card shows artwork in the "Hopeful" palette.
  const coverPlan = active?.plan ?? INVITE;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        active
          ? `Your plan, ${active.plan.title}. ${next ? `Day ${next.dayNumber}: ${next.title}` : 'All caught up'}`
          : 'Devotional plans. Grow a little every day. Browse plans'
      }
      style={({pressed}) => [
        styles.card,
        {marginTop: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm + 2},
        pressed && {opacity: 0.85},
      ]}
      onPress={() =>
        active
          ? next
            ? navigation.navigate('PlanDay', {enrollmentId: active.id, dayNumber: next.dayNumber})
            : navigation.navigate('PlanProgress', {enrollmentId: active.id})
          : jumpTo(TAB.plans)
      }
    >
      <PlanCover plan={coverPlan} width={104} height={104} radius={radius.lg} />
      <View style={{flex: 1}}>
        <Text style={[styles.eyebrow, {marginBottom: 2}]}>
          {active ? `Your plan · Day ${active.currentDay} of ${active.dayCount}` : 'Devotional plans'}
        </Text>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {active ? active.plan.title : 'Grow a little every day'}
        </Text>
        <Text style={[styles.subtle, {marginTop: 2}]} numberOfLines={2}>
          {active
            ? next
              ? `${next.state === 'today' ? 'Today' : 'Catch up'}: ${next.title}`
              : 'All caught up. The next day opens tomorrow.'
            : 'A short devotional with Scripture each day.'}
        </Text>
        {active ? <ProgressBar done={active.completedCount} total={active.dayCount} /> : null}
        <Text style={[styles.subtle, {marginTop: spacing.xs + 2, color: colors.primary, fontWeight: '700'}]}>
          {active ? (next ? 'Continue →' : 'See your plan →') : 'Browse plans →'}
        </Text>
      </View>
    </Pressable>
  );
}

const INVITE = {
  id: 7,
  title: 'Devotional plans',
  coverImageUrl: null,
  feelings: [{id: 0, name: 'Hopeful', kind: 'feeling'}],
};

export default PlansHomeCard;
