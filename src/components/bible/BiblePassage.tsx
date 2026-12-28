import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {BiblePassageTitle, BibleVerse} from '../../api/bible';
import * as bibleRepo from '../../bible/bibleRepo';
import {renderOsisRichText} from '../../bible/osisRichText';
import {useTheme} from '../../context/ThemeContext';
import {radius, spacing} from '../../theme/spacing';
import {typography} from '../../theme/typography';

const FONT_SIZES: Record<string, number> = {sm: 14, md: 17, lg: 20, xl: 24};
const LINE_MULTIPLIERS: Record<string, number> = {compact: 1.4, normal: 1.65, relaxed: 2.0};

/** Font size and line height for the reader's text, from the user's Bible style settings. */
export function bibleTextMetrics(style: bibleRepo.BibleStyle) {
  const fontSize = FONT_SIZES[style.fontSize] ?? 17;
  const lineHeight = Math.round(fontSize * (LINE_MULTIPLIERS[style.lineSpacing] ?? 1.65));
  return {fontSize, lineHeight};
}

/**
 * The verse styles shared by the Bible tab and anywhere else Scripture is shown,
 * so a passage reads the same wherever it appears.
 */
export function bibleTextStyles(colors: ReturnType<typeof useTheme>['colors'], style: bibleRepo.BibleStyle) {
  const {fontSize, lineHeight} = bibleTextMetrics(style);
  const separated = style.verseLayout === 'separated';
  return {
    verseBlock: {
      flexDirection: 'row' as const,
      alignItems: 'flex-start' as const,
      paddingVertical: separated ? 6 : 2,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.sm,
      marginBottom: separated ? 2 : 0,
    },
    verseNumCol: {
      alignItems: 'center' as const,
      marginRight: 6,
    },
    verseNum: {
      fontSize: 11,
      fontWeight: '700' as const,
      color: colors.primaryDark,
      marginTop: 5,
      minWidth: 18,
      textAlign: 'right' as const,
    },
    verseText: {
      ...typography.body,
      color: colors.text,
      lineHeight,
      fontSize,
      flex: 1,
    },
    passageTitle: {
      ...typography.subhead,
      color: colors.primaryDark,
      fontWeight: '700' as const,
      marginTop: spacing.md,
      marginBottom: spacing.xs,
      paddingHorizontal: spacing.xs,
    },
    passageTitleContinuous: {
      ...typography.subhead,
      color: colors.primaryDark,
      fontWeight: '700' as const,
    },
    verseNumInline: {
      fontSize: 10,
      fontWeight: '700' as const,
      color: colors.primaryDark,
    },
  };
}

/** The user's saved Bible style (font size, spacing, layout), kept up to date on mount. */
export function useBibleStyle(): bibleRepo.BibleStyle {
  const [style, setStyle] = useState(bibleRepo.getBibleStyle());
  useEffect(() => {
    let alive = true;
    bibleRepo.getSavedBibleStyle().then(s => alive && setStyle(s));
    return () => {
      alive = false;
    };
  }, []);
  return style;
}

/**
 * Read-only verses laid out like the Bible tab: section titles, verse numbers, and the
 * user's chosen font size, spacing and separated/continuous layout.
 */
export function BiblePassage({
  verses,
  passageTitles = [],
  keyPrefix = 'v',
}: {
  verses: BibleVerse[];
  passageTitles?: BiblePassageTitle[];
  keyPrefix?: string;
}) {
  const {colors} = useTheme();
  const bibleStyle = useBibleStyle();
  const styles = useMemo(() => StyleSheet.create(bibleTextStyles(colors, bibleStyle)), [colors, bibleStyle]);

  if (bibleStyle.verseLayout === 'continuous') {
    return (
      <Text style={styles.verseText}>
        {verses.map((v, i) => {
          const section = passageTitles.find(s => s.verse_start === v.verse);
          return (
            <Text key={`${keyPrefix}-${v.chapter}-${v.verse}`}>
              {section ? (
                <Text style={styles.passageTitleContinuous}>
                  {i > 0 ? '\n\n' : ''}
                  {section.title}
                  {'\n'}
                </Text>
              ) : null}
              <Text style={styles.verseNumInline}>{v.verse} </Text>
              {renderOsisRichText(v.text, styles.verseText)}
              {'  '}
            </Text>
          );
        })}
      </Text>
    );
  }

  return (
    <View>
      {verses.map(v => {
        const section = passageTitles.find(s => s.verse_start === v.verse);
        return (
          <View key={`${keyPrefix}-${v.chapter}-${v.verse}`}>
            {section ? <Text style={styles.passageTitle}>{section.title}</Text> : null}
            <View style={styles.verseBlock}>
              <View style={styles.verseNumCol}>
                <Text style={styles.verseNum}>{v.verse}</Text>
              </View>
              <Text style={styles.verseText}>{renderOsisRichText(v.text, styles.verseText)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
