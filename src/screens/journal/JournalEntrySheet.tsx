import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import dayjs from 'dayjs';
import Svg, {Path} from 'react-native-svg';
import {useTheme} from '../../context/ThemeContext';
import {useJournals} from '../../context/JournalContext';
import CloseButton from '../../components/CloseButton';
import KeyboardDismissButton from '../../components/KeyboardDismissButton';
import {Journal} from '../../types/app';
import {typography} from '../../theme/typography';
import {radius, spacing} from '../../theme/spacing';

function TrashIcon({color}: {color: string}) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M12 11v6M14 11v6"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** How long typing must pause before the entry saves on its own. */
const AUTOSAVE_DELAY_MS = 1200;

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const snapshotKey = (entryText: string, struggle: string) =>
  JSON.stringify([entryText.trim(), struggle.trim()]);

type Props = {
  visible: boolean;
  entry?: Journal | null;
  onClose: () => void;
};

function JournalEntrySheet({visible, entry, onClose}: Props) {
  const {colors, isDark} = useTheme();
  const {createJournal, updateJournal, deleteJournal} = useJournals();

  const [entryText, setEntryText] = useState('');
  const [struggle, setStruggle] = useState('');
  // Set once the entry exists on the server: opened for editing, or first auto-save.
  const [entryId, setEntryId] = useState<number | null>(null);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const isEditing = entryId != null;

  // ── Auto-save ────────────────────────────────────────────────────────────
  // Refs, so the save that runs on close sees the latest text.
  const entryIdRef = useRef<number | null>(null);
  const latestRef = useRef({entryText, struggle});
  latestRef.current = {entryText, struggle};
  const lastSavedKeyRef = useRef(snapshotKey('', ''));
  const inFlightRef = useRef<Promise<void> | null>(null);
  const deletedRef = useRef(false);

  // Each time the sheet opens, start from the entry it was opened with.
  useEffect(() => {
    if (!visible) return;
    const text = entry?.entryText ?? '';
    const strug = entry?.struggle ?? '';
    setEntryText(text);
    setStruggle(strug);
    setEntryId(entry?.id ?? null);
    entryIdRef.current = entry?.id ?? null;
    lastSavedKeyRef.current = snapshotKey(text, strug);
    deletedRef.current = false;
    setStatus(entry ? 'saved' : 'idle');
  }, [visible, entry]);

  const saveRef = useRef<() => Promise<void>>(async () => {});
  saveRef.current = async () => {
    // One save at a time: wait for the running one, then save what changed since.
    while (inFlightRef.current) {
      await inFlightRef.current;
    }
    if (deletedRef.current) return;

    const latest = latestRef.current;
    const key = snapshotKey(latest.entryText, latest.struggle);
    if (key === lastSavedKeyRef.current) return;
    // The entry text is required; nothing is saved until there is some.
    const text = latest.entryText.trim();
    if (!text) return;

    const params = {entryText: text, struggle: latest.struggle.trim() || undefined};
    const run = (async () => {
      setStatus('saving');
      try {
        if (entryIdRef.current == null) {
          const created = await createJournal(params);
          entryIdRef.current = created.id;
          setEntryId(created.id);
        } else {
          await updateJournal(entryIdRef.current, params);
        }
        lastSavedKeyRef.current = key;
        setStatus('saved');
      } catch {
        setStatus('error');
      }
    })();
    inFlightRef.current = run;
    try {
      await run;
    } finally {
      inFlightRef.current = null;
    }
  };

  // Save once typing pauses.
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => saveRef.current(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [visible, entryText, struggle]);

  // Save straight away if the app goes to the background.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', next => {
      if (next !== 'active') saveRef.current();
    });
    return () => sub.remove();
  }, [visible]);

  // Keep the content above the keyboard. KeyboardAvoidingView measures itself relative to
  // the sheet rather than the screen, so inside a page-sheet modal it leaves the bottom of
  // the content behind the keyboard. The sheet reaches the bottom of the screen, so pad by
  // how far the keyboard rises from there (iOS; Android resizes the window itself).
  const [keyboardInset, setKeyboardInset] = useState(0);

  // The struggle box sits at the bottom, so bring it into view when it's focused: right
  // away, and again once the keyboard has shrunk the scroll area (see onLayout below).
  const scrollRef = useRef<ScrollView>(null);
  const struggleFocusedRef = useRef(false);
  const scrollToStruggle = useCallback(() => {
    if (struggleFocusedRef.current) scrollRef.current?.scrollToEnd({animated: true});
  }, []);
  useEffect(() => {
    if (!visible || Platform.OS !== 'ios') return;
    const onChange = Keyboard.addListener('keyboardWillChangeFrame', e => {
      setKeyboardInset(Math.max(0, Dimensions.get('screen').height - e.endCoordinates.screenY));
    });
    const onHide = Keyboard.addListener('keyboardWillHide', () => setKeyboardInset(0));
    return () => {
      onChange.remove();
      onHide.remove();
      setKeyboardInset(0);
    };
  }, [visible]);

  // Closing (button or swipe down) saves any last changes first.
  const handleClose = useCallback(() => {
    saveRef.current();
    onClose();
  }, [onClose]);

  const statusLabel = {
    idle: 'Draft',
    saving: 'Saving…',
    saved: 'Saved',
    error: 'Not saved · Retry',
  }[status];

  const handleDelete = useCallback(() => {
    if (entryId == null) return;
    Alert.alert(
      'Delete Entry',
      'This journal entry will be permanently deleted.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            // Stop auto-save first so closing doesn't save the entry again.
            deletedRef.current = true;
            try {
              await inFlightRef.current;
              await deleteJournal(entryId);
              onClose();
            } catch {
              deletedRef.current = false;
              Alert.alert('Error', 'Unable to delete this entry.');
            }
          },
        },
      ],
    );
  }, [entryId, deleteJournal, onClose]);

  const formattedDate = useMemo(() => {
    const d = entry ? dayjs(entry.createdAt) : dayjs();
    return d.format('ddd, D MMM YYYY');
  }, [entry]);

  // Colors
  const primaryDark = '#361f1a';
  const shadowColor = isDark ? 'rgba(54,31,26,0.35)' : 'rgba(54,31,26,0.12)';
  const deleteColor = '#FFFDF5';
  const deleteBtnBg = 'rgba(255,253,245,0.12)';

  const styles = useMemo(
    () =>
      StyleSheet.create({
        sheet: {flex: 1, backgroundColor: colors.background},
        kav: {flex: 1},
        grabber: {
          width: 36,
          height: 4,
          borderRadius: 2,
          backgroundColor: colors.border,
          alignSelf: 'center',
          marginTop: spacing.sm,
          marginBottom: spacing.xs,
        },
        // ── Header ─────────────────────────────────────────────────
        closeRow: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.xs,
          paddingBottom: spacing.sm,
        },
        headerWrapper: {
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.lg,
        },
        headerCard: {
          backgroundColor: primaryDark,
          borderRadius: 24,
          padding: spacing.lg,
        },
        headerLabel: {
          ...typography.caption1,
          fontWeight: '700',
          color: 'rgba(255,255,255,0.5)',
          letterSpacing: 1.4,
          textTransform: 'uppercase',
          marginBottom: spacing.xs,
        },
        headerDate: {
          ...typography.title2,
          fontWeight: '800',
          color: '#FFFDF5',
          letterSpacing: -0.3,
        },
        deleteBtn: {
          position: 'absolute',
          top: spacing.md,
          right: spacing.md,
          padding: 8,
          borderRadius: radius.lg,
        },
        // ── Body ───────────────────────────────────────────────────
        body: {
          flex: 1,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
        },
        bodyContent: {
          flexGrow: 1,
        },
        fieldBlock: {
          marginBottom: spacing.lg,
        },
        // The struggle field takes whatever height is left, above the keyboard when it's open.
        fillFieldBlock: {
          flex: 1,
          minHeight: 120,
        },
        fillFieldWrap: {
          flex: 1,
        },
        sectionLabel: {
          ...typography.caption1,
          fontWeight: '700',
          color: colors.muted,
          letterSpacing: 0.9,
          textTransform: 'uppercase',
          marginBottom: spacing.sm,
        },
        fieldShadow: {
          position: 'absolute',
          top: 5,
          left: 0,
          right: 0,
          bottom: -5,
          borderRadius: 20,
        },
        fieldCard: {
          borderRadius: 20,
          backgroundColor: isDark ? '#1E1A14' : '#FFFFFF',
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
        },
        textInput: {
          ...typography.body,
          color: colors.text,
          lineHeight: 26,
          textAlignVertical: 'top',
          minHeight: 190,
          paddingTop: 0,
        },
        struggleInput: {
          ...typography.subhead,
          color: colors.text,
          lineHeight: 22,
          textAlignVertical: 'top',
          flex: 1,
          paddingTop: 0,
        },
        // ── Save status ────────────────────────────────────────────
        statusText: {
          ...typography.caption1,
          fontWeight: '600',
          color: colors.muted,
        },
        statusError: {
          color: colors.destructive,
        },
        autosaveNote: {
          ...typography.caption1,
          color: colors.muted,
          textAlign: 'center',
          marginTop: -spacing.sm,
        },
      }),
    [colors, isDark],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
      onDismiss={handleClose}>
      <View style={styles.sheet}>
        <View style={[styles.kav, {paddingBottom: keyboardInset}]}>
          {/* A tap anywhere outside the two text boxes closes the keyboard. */}
          <Pressable style={styles.kav} onPress={Keyboard.dismiss} accessible={false}>

          <View style={styles.grabber} />
          {/* Close button — above the card */}
          <View style={styles.closeRow}>
            <Pressable
              disabled={status !== 'error'}
              onPress={() => saveRef.current()}
              hitSlop={8}
              accessibilityRole={status === 'error' ? 'button' : 'text'}
              accessibilityLabel={statusLabel}>
              <Text style={[styles.statusText, status === 'error' && styles.statusError]}>
                {statusLabel}
              </Text>
            </Pressable>
            <CloseButton onPress={handleClose} />
          </View>

          {/* Header card */}
          <View style={styles.headerWrapper}>
            <View style={styles.headerCard}>
              <Text style={styles.headerLabel}>
                {isEditing ? 'Edit Entry' : 'New Entry'}
              </Text>
              <Text style={styles.headerDate}>{formattedDate}</Text>

              {isEditing && (
                <Pressable
                  style={({pressed}) => [
                    styles.deleteBtn,
                    {backgroundColor: deleteBtnBg},
                    pressed && {opacity: 0.65},
                  ]}
                  onPress={handleDelete}
                  hitSlop={8}>
                  <TrashIcon color={deleteColor} />
                </Pressable>
              )}
            </View>
          </View>

          <ScrollView
            ref={scrollRef}
            onLayout={scrollToStruggle}
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>

            {/* Main entry field */}
            <View style={styles.fieldBlock}>
              <Text style={styles.sectionLabel}>What's on your heart</Text>
              <View>
                <View style={[styles.fieldShadow, {backgroundColor: shadowColor}]} />
                <View style={styles.fieldCard}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Write freely — this is your space with God..."
                    placeholderTextColor={colors.placeholder}
                    value={entryText}
                    onChangeText={setEntryText}
                    multiline
                    maxLength={5000}
                    autoFocus={!isEditing}
                  />
                </View>
              </View>
            </View>

            {/* Struggle field */}
            <View style={[styles.fieldBlock, styles.fillFieldBlock]}>
              <Text style={styles.sectionLabel}>What are you struggling with? (optional)</Text>
              <View style={styles.fillFieldWrap}>
                <View style={[styles.fieldShadow, {backgroundColor: shadowColor}]} />
                <View style={[styles.fieldCard, styles.fillFieldWrap]}>
                  <TextInput
                    style={styles.struggleInput}
                    placeholder="Name the struggle, give it to God..."
                    placeholderTextColor={colors.placeholder}
                    value={struggle}
                    onChangeText={setStruggle}
                    onFocus={() => {
                      struggleFocusedRef.current = true;
                      setTimeout(scrollToStruggle, 50);
                    }}
                    onBlur={() => {
                      struggleFocusedRef.current = false;
                    }}
                    multiline
                    maxLength={250}
                  />
                </View>
              </View>
            </View>

            <Text style={styles.autosaveNote}>Changes save automatically as you type.</Text>
            <View style={{height: spacing.lg}} />
          </ScrollView>
          </Pressable>

          <KeyboardDismissButton />
        </View>
      </View>
    </Modal>
  );
}

export default JournalEntrySheet;
