import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import {getNotificationGroups, NotificationGroup, setGroupSubscription} from '../api/notifications';
import DailyVerseSetting from './DailyVerseSetting';
import {useAppContext} from '../context/AppContext';
import {useTheme} from '../context/ThemeContext';
import {radius, spacing} from '../theme/spacing';
import {typography} from '../theme/typography';

/** Lets people choose which notification groups they're in. */
function NotificationGroupsModal({visible, onClose}: {visible: boolean; onClose: () => void}) {
  const {authToken} = useAppContext();
  const {colors} = useTheme();
  const [groups, setGroups] = useState<NotificationGroup[] | null>(null);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !authToken) return;
    let open = true;
    setGroups(null);
    setError('');
    getNotificationGroups(authToken)
      .then(result => open && setGroups(result))
      .catch(() => open && setError("We couldn't load your groups. Close this and try again."));
    return () => {
      open = false;
    };
  }, [visible, authToken]);

  const toggle = async (id: string, subscribed: boolean) => {
    if (!authToken) return;
    const show = (value: boolean) =>
      setGroups(current => current?.map(g => (g.id === id ? {...g, subscribed: value} : g)) ?? null);
    setError('');
    setSavingId(id);
    show(subscribed);
    try {
      await setGroupSubscription(id, subscribed, authToken);
    } catch {
      show(!subscribed);
      setError("We couldn't save that. Please try again.");
    } finally {
      setSavingId(null);
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        backdrop: {
          flex: 1,
          backgroundColor: 'rgba(20,14,10,0.55)',
          justifyContent: 'center',
          paddingHorizontal: spacing.lg,
        },
        card: {
          alignSelf: 'center',
          width: '100%',
          maxWidth: 380,
          maxHeight: '80%',
          backgroundColor: colors.surface,
          borderRadius: radius.xxl,
          padding: spacing.lg,
        },
        title: {fontSize: 20, fontWeight: '700', color: colors.text},
        text: {fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: spacing.xs},
        list: {flexGrow: 0, marginVertical: spacing.md},
        row: {flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm},
        divider: {
          height: StyleSheet.hairlineWidth,
          backgroundColor: colors.border,
          marginVertical: spacing.sm,
        },
        name: {flex: 1, fontSize: 16, color: colors.text, marginRight: spacing.md},
        button: {
          minHeight: 50,
          borderRadius: radius.lg,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        },
        buttonText: {...typography.headline, color: colors.white},
        link: {minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs},
        linkText: {fontSize: 14, fontWeight: '600', color: colors.primaryDark},
      }),
    [colors],
  );

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.backdrop}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.card}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.text}>Choose what you'd like to hear about.</Text>
          <ScrollView style={styles.list}>
            <DailyVerseSetting />
            <View style={styles.divider} />
            {!groups && !error && <ActivityIndicator color={colors.primary} />}
            {groups?.length === 0 && <Text style={styles.text}>There are no groups to join yet.</Text>}
            {groups?.map(group => (
              <View key={group.id} style={styles.row}>
                <Text style={styles.name}>{group.name}</Text>
                <Switch
                  accessibilityLabel={group.name}
                  disabled={savingId !== null}
                  onValueChange={value => toggle(group.id, value)}
                  thumbColor={colors.white}
                  trackColor={{false: colors.border, true: colors.primary}}
                  value={group.subscribed}
                />
              </View>
            ))}
            {!!error && <Text style={styles.text}>{error}</Text>}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.button}>
            <Text style={styles.buttonText}>Done</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => Linking.openSettings()} style={styles.link}>
            <Text style={styles.linkText}>Turn all notifications on or off</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default NotificationGroupsModal;
