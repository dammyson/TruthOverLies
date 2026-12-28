import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, Text, View} from 'react-native';

import {BiblePassageTitle, BibleVerse} from '../../api/bible';
import * as bibleRepo from '../../bible/bibleRepo';
import {BiblePassage} from '../../components/bible/BiblePassage';
import SkeletonBlock from '../../components/SkeletonBlock';
import {useTheme} from '../../context/ThemeContext';
import {radius, spacing} from '../../theme/spacing';
import {PassageTarget, resolveReferenceToBibleTarget} from '../../utils/verseNavigation';
import {usePlanStyles} from './planStyles';

type Loaded = {
  target: PassageTarget;
  translation: string;
  verses: BibleVerse[];
  passageTitles: BiblePassageTitle[];
};

/** One of a plan day's readings, shown with the Bible tab's layout and the user's translation. */
export function PlanPassage({
  reference,
  onOpenInBible,
}: {
  reference: string;
  /** Opens the full chapter in the Bible tab. */
  onOpenInBible: (target: PassageTarget) => void;
}) {
  const {colors} = useTheme();
  const styles = usePlanStyles();
  const [passage, setPassage] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<'not-found' | 'failed' | null>(null);

  const load = useCallback(async () => {
    setPassage(null);
    setProblem(null);
    try {
      const target = await resolveReferenceToBibleTarget(reference);
      if (!target) {
        setProblem('not-found');
        return;
      }
      const translation = bibleRepo.getSelectedTranslation() ?? 'KJV';
      const content = await bibleRepo.getChapterContent(translation, target.bookId, target.chapter);
      const first = target.verse ?? 1;
      const last = target.verse == null ? Infinity : target.verseEnd ?? target.verse;
      const verses = content.verses
        .filter((v, i, all) => all.findIndex(x => x.verse === v.verse) === i)
        .filter(v => v.verse >= first && v.verse <= last);
      if (verses.length === 0) {
        setProblem('not-found');
        return;
      }
      setPassage({
        target,
        translation,
        verses,
        passageTitles: content.passageTitles,
      });
    } catch {
      setProblem('failed');
    }
  }, [reference]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          flexWrap: 'wrap',
        }}
      >
        <Text style={[styles.title, {flexShrink: 1}]} accessibilityRole="header">
          {reference}
        </Text>
        {passage ? (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 3,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text style={[styles.subtle, {fontWeight: '700'}]}>{passage.translation}</Text>
          </View>
        ) : null}
      </View>

      <View style={{marginTop: spacing.md}}>
        {problem === 'not-found' ? (
          <Text style={styles.subtle}>We couldn't find this passage in the Bible.</Text>
        ) : problem === 'failed' ? (
          <View style={{gap: spacing.sm}}>
            <Text style={styles.subtle}>Couldn't load this passage. Check your connection.</Text>
            <Pressable accessibilityRole="button" onPress={load} hitSlop={8}>
              <Text style={styles.reference}>Try again</Text>
            </Pressable>
          </View>
        ) : !passage ? (
          <View style={{gap: spacing.md}} accessibilityLabel="Loading passage">
            {[80, 50, 80].map((height, i) => (
              <SkeletonBlock key={i} height={height} borderRadius={radius.sm} />
            ))}
          </View>
        ) : (
          <BiblePassage verses={passage.verses} passageTitles={passage.passageTitles} keyPrefix={reference} />
        )}
      </View>

      {passage ? (
        <Pressable
          accessibilityRole="button"
          style={({pressed}) => [styles.secondaryButton, {marginTop: spacing.lg}, pressed && {opacity: 0.85}]}
          onPress={() => onOpenInBible(passage.target)}
        >
          <Text style={styles.secondaryButtonText}>
            Read all of {passage.target.bookName} {passage.target.chapter}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
