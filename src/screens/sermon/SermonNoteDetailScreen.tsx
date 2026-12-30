import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  AppState,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Path, Rect } from 'react-native-svg';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import {
  RichEditor,
  RichToolbar,
  actions,
} from 'react-native-pell-rich-editor';
import { launchImageLibrary } from 'react-native-image-picker';

import KeyboardDismissButton from '../../components/KeyboardDismissButton';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { stripHtmlToPlainText } from '../../utils/text';
import { localDateKey } from '../../utils/date';
import { useTheme } from '../../context/ThemeContext';
import { useSermonNotes } from '../../context/SermonNoteContext';
import { typography } from '../../theme/typography';
import { radius, spacing } from '../../theme/spacing';

type Props = NativeStackScreenProps<RootStackParamList, 'SermonNoteDetail'>;

/** How long typing must pause before the note saves on its own. */
const AUTOSAVE_DELAY_MS = 1200;
const UNTITLED = 'Untitled sermon';
const EMPTY_BODY = '<p></p>';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const snapshotKey = (title: string, sermonDate: string, body: string) =>
  JSON.stringify([title.trim(), sermonDate, body]);

function SermonNoteDetailScreen({ route, navigation }: Props) {
  const { colors, isDark } = useTheme();
  const { sermonNotes, createSermonNote, updateSermonNote, deleteSermonNote } =
    useSermonNotes();

  // Set as soon as the first auto-save creates the note.
  const noteId = route.params?.noteId;
  const [existing] = useState(() =>
    sermonNotes.find(item => item.id === noteId),
  );

  const richEditor = useRef<RichEditor>(null);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [sermonDate, setSermonDate] = useState(
    existing?.sermonDate ?? localDateKey(),
  );
  const [body, setBody] = useState(existing?.body ?? '');
  const [status, setStatus] = useState<SaveStatus>(
    existing ? 'saved' : 'idle',
  );
  const [showPicker, setShowPicker] = useState(false);

  // ── Auto-save ────────────────────────────────────────────────────────────
  // Refs, so the save that runs when the screen closes sees the latest text.
  const noteIdRef = useRef<number | undefined>(noteId);
  const latestRef = useRef({ title, sermonDate, body });
  latestRef.current = { title, sermonDate, body };
  const lastSavedKeyRef = useRef(
    existing
      ? snapshotKey(existing.title, existing.sermonDate, existing.body)
      : snapshotKey('', sermonDate, ''),
  );
  const inFlightRef = useRef<Promise<void> | null>(null);
  const deletedRef = useRef(false);

  const saveRef = useRef<() => Promise<void>>(async () => {});
  saveRef.current = async () => {
    // One save at a time: wait for the running one, then save what changed since.
    while (inFlightRef.current) {
      await inFlightRef.current;
    }
    if (deletedRef.current) return;

    const latest = latestRef.current;
    const key = snapshotKey(latest.title, latest.sermonDate, latest.body);
    if (key === lastSavedKeyRef.current) return;
    // Don't create an empty note just because the screen was opened.
    if (!latest.title.trim() && !stripHtmlToPlainText(latest.body)) return;

    const params = {
      title: latest.title.trim() || UNTITLED,
      sermonDate: latest.sermonDate,
      // The server rejects an empty body; an empty paragraph is what the editor
      // itself holds when blank, and shows as no text in the notes list.
      body: latest.body.trim() ? latest.body : EMPTY_BODY,
    };
    const run = (async () => {
      setStatus('saving');
      try {
        if (noteIdRef.current == null) {
          const created = await createSermonNote(params);
          noteIdRef.current = created.id;
          navigation.setParams({ noteId: created.id });
        } else {
          await updateSermonNote(noteIdRef.current, params);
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
    const timer = setTimeout(() => saveRef.current(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [title, sermonDate, body]);

  // Save straight away when leaving the screen or the app.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', () => {
      saveRef.current();
    });
    const appState = AppState.addEventListener('change', next => {
      if (next !== 'active') saveRef.current();
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [navigation]);

  const dateObj = useMemo(() => {
    const parsed = new Date(sermonDate + 'T00:00:00');
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [sermonDate]);

  const handleDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setShowPicker(false);
    }
    if (selected) {
      setSermonDate(localDateKey(selected));
    }
  };

  const displayDate = useMemo(() => {
    return dateObj.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [dateObj]);

  // Save status badge in the navigation header. Tapping "Not saved" retries.
  useLayoutEffect(() => {
    const label = {
      idle: 'Draft',
      saving: 'Saving…',
      saved: 'Saved',
      error: 'Not saved · Retry',
    }[status];
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          disabled={status !== 'error'}
          onPress={() => saveRef.current()}
          hitSlop={8}
          accessibilityRole={status === 'error' ? 'button' : 'text'}
          accessibilityLabel={label}
          style={{ borderRadius: radius.full, overflow: 'hidden' }}
        >
          <Text
            style={{
              ...typography.caption1,
              color: status === 'error' ? colors.destructive : colors.muted,
              fontWeight: '600',
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            {label}
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, colors, status]);

  const handleDelete = () => {
    if (noteId == null) return;
    Alert.alert(
      'Delete sermon note?',
      'This will permanently remove this sermon note.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            // Stop auto-save first so leaving the screen doesn't save it again.
            deletedRef.current = true;
            try {
              await inFlightRef.current;
              await deleteSermonNote(noteId);
              navigation.goBack();
            } catch {
              deletedRef.current = false;
              Alert.alert('Error', 'Unable to delete sermon note.');
            }
          },
        },
      ],
    );
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: { flex: 1, backgroundColor: colors.background },
        safeArea: { flex: 1, backgroundColor: colors.background },
        scrollContent: {
          flexGrow: 1,
          paddingHorizontal: spacing.md + 2,
          paddingTop: spacing.sm,
          paddingBottom: spacing.md,
        },
        fieldLabel: {
          ...typography.eyebrow,
          color: colors.muted,
          marginBottom: 8,
          marginTop: spacing.md,
        },
        input: {
          ...typography.body,
          color: colors.text,
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: 12,
        },
        dateTrigger: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: 12,
        },
        dateTriggerText: {
          ...typography.body,
          color: colors.text,
        },
        bodyLabel: {
          ...typography.eyebrow,
          color: colors.muted,
          marginBottom: 8,
          marginTop: spacing.md,
        },
        editorWrap: {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          borderRadius: radius.md,
          overflow: 'hidden',
          // Fill the rest of the screen, down to the toolbar.
          flex: 1,
          minHeight: 200,
        },
        editor: {
          flex: 1,
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
        },
        toolbar: {
          borderRadius: radius.md,
          backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
          marginTop: spacing.sm,
        },
        savedText: {
          ...typography.caption1,
          color: colors.muted,
          textAlign: 'right',
          marginTop: 6,
        },
        deleteBar: {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          marginHorizontal: spacing.md + 2,
        },
        deleteRow: {
          alignItems: 'center',
          paddingVertical: spacing.md,
        },
        pressed: { opacity: 0.6 },
        deleteText: {
          ...typography.footnote,
          color: colors.destructive,
          fontWeight: '600',
        },
      }),
    [colors, isDark],
  );

  // Keep the editor above the keyboard. KeyboardAvoidingView measures this screen relative
  // to the area under the header, so it leaves the bottom behind the keyboard. Pad by the
  // keyboard's height instead, less what it already covers below the content: the delete
  // bar and the bottom safe area (iOS; Android resizes the window itself).
  const safeInsets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [deleteBarHeight, setDeleteBarHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const onChange = Keyboard.addListener('keyboardWillChangeFrame', e => {
      setKeyboardHeight(
        Math.max(0, Dimensions.get('screen').height - e.endCoordinates.screenY),
      );
    });
    const onHide = Keyboard.addListener('keyboardWillHide', () => setKeyboardHeight(0));
    return () => {
      onChange.remove();
      onHide.remove();
    };
  }, []);
  const keyboardInset = Math.max(
    0,
    keyboardHeight - safeInsets.bottom - (noteId != null ? deleteBarHeight : 0),
  );

  // When the notes editor gets focus, scroll its label to the top so the editor and the
  // toolbar sit above the keyboard: right away, and again once the keyboard has shrunk
  // the scroll area (see the ScrollView's onLayout).
  const scrollRef = useRef<ScrollView>(null);
  const bodyLabelYRef = useRef(0);
  const editorFocusedRef = useRef(false);
  const scrollToEditor = useCallback(() => {
    if (editorFocusedRef.current) {
      scrollRef.current?.scrollTo({ y: bodyLabelYRef.current, animated: true });
    }
  }, []);

  // A tap outside the fields closes the keyboard, the rich-text editor's included.
  const dismissKeyboard = useCallback(() => {
    richEditor.current?.blurContentEditor();
    Keyboard.dismiss();
  }, []);

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />
        <Pressable
          style={{ flex: 1, paddingBottom: keyboardInset }}
          onPress={dismissKeyboard}
          accessible={false}
        >
          <ScrollView
            ref={scrollRef}
            onLayout={scrollToEditor}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
          >
            {/* SERMON TITLE */}
            <Text style={styles.fieldLabel}>Sermon Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              style={styles.input}
              placeholder="Enter sermon title"
              placeholderTextColor={colors.placeholder}
            />

            {/* DATE */}
            <Text style={styles.fieldLabel}>Date</Text>
            <Pressable
              style={({ pressed }) => [
                styles.dateTrigger,
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => setShowPicker(prev => !prev)}
            >
              <Text style={styles.dateTriggerText}>{displayDate}</Text>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Rect
                  x="3"
                  y="4"
                  width="18"
                  height="18"
                  rx="2"
                  stroke={colors.muted}
                  strokeWidth="1.6"
                />
                <Path
                  d="M16 2v4M8 2v4M3 10h18"
                  stroke={colors.muted}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>
            {showPicker && (
              <DateTimePicker
                value={dateObj}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={handleDateChange}
                themeVariant={isDark ? 'dark' : 'light'}
              />
            )}

            {/* BODY / NOTES */}
            <Text
              style={styles.bodyLabel}
              onLayout={e => {
                bodyLabelYRef.current = e.nativeEvent.layout.y - spacing.sm;
              }}
            >
              Body / Notes
            </Text>
            <View style={styles.editorWrap}>
              <RichEditor
                ref={richEditor}
                style={styles.editor}
                initialContentHTML={body}
                onChange={setBody}
                onFocus={() => {
                  editorFocusedRef.current = true;
                  setTimeout(scrollToEditor, 50);
                }}
                onBlur={() => {
                  editorFocusedRef.current = false;
                }}
                placeholder="Write your sermon notes here…"
                useContainer={false}
                editorStyle={{
                  backgroundColor: isDark
                    ? colors.surface
                    : colors.surfaceStrong,
                  color: colors.text,
                  placeholderColor: colors.placeholder,
                  contentCSSText: `
                    font-family: -apple-system, sans-serif;
                    font-size: 15px;
                    line-height: 1.6;
                    padding: 12px;
                  `,
                }}
              />
            </View>

            <RichToolbar
              editor={richEditor}
              style={styles.toolbar}
              iconTint={colors.muted}
              selectedIconTint={colors.primaryDark}
              actions={[
                actions.setBold,
                actions.setItalic,
                actions.setUnderline,
                actions.insertBulletsList,
                actions.insertOrderedList,
                actions.insertImage,
                actions.insertLink,
                actions.undo,
                actions.redo,
              ]}
              onPressAddImage={() => {
                launchImageLibrary(
                  { mediaType: 'photo', includeBase64: true, quality: 0.8 },
                  async response => {
                    if (response.didCancel || response.errorCode) return;
                    const asset = response.assets?.[0];
                    if (!asset) return;

                    if (asset.base64 && asset.type) {
                      // Local photo — use base64 directly
                      richEditor.current?.insertImage(
                        `data:${asset.type};base64,${asset.base64}`,
                      );
                    } else if (asset.uri) {
                      // iCloud / unavailable locally — fetch and convert
                      try {
                        const res = await fetch(asset.uri);
                        const blob = await res.blob();
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            richEditor.current?.insertImage(reader.result);
                          }
                        };
                        reader.readAsDataURL(blob);
                      } catch {
                        Alert.alert(
                          'Image unavailable',
                          'Could not load this photo. Make sure it is downloaded from iCloud and try again.',
                        );
                      }
                    }
                  },
                );
              }}
            />

            <Text style={styles.savedText}>
              Changes save automatically as you type.
            </Text>
          </ScrollView>
          <KeyboardDismissButton
            onDismiss={() => richEditor.current?.blurContentEditor()}
          />
        </Pressable>

        {/* DELETE, pinned to the bottom (once the note exists). Outside the
            keyboard-avoiding view so the keyboard covers it while typing. */}
        {noteId != null && (
          <View
            style={styles.deleteBar}
            onLayout={e => setDeleteBarHeight(e.nativeEvent.layout.height)}
          >
            <Pressable
              style={({ pressed }) => [styles.deleteRow, pressed && styles.pressed]}
              onPress={handleDelete}
              accessibilityRole="button"
            >
              <Text style={styles.deleteText}>Delete note</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

export default SermonNoteDetailScreen;
