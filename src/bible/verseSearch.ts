// Word matching for verse search.
//
// People type modern English ("thus said the Lord") but older translations use
// archaic forms ("Thus saith the LORD"), so words are compared through groups of
// equivalent forms and a light suffix stemmer instead of as an exact phrase.

const EQUIVALENT_FORMS: string[][] = [
  ['say', 'says', 'saith', 'sayeth', 'said', 'saying', 'sayest'],
  ['have', 'has', 'hath', 'hast', 'had', 'hadst'],
  ['do', 'does', 'doth', 'dost', 'did', 'didst', 'doeth'],
  ['you', 'thee', 'thou', 'ye', 'your', 'yours', 'thy', 'thine', 'yourself', 'thyself'],
  ['come', 'comes', 'cometh', 'came', 'coming'],
  ['go', 'goes', 'goeth', 'went', 'gone', 'going'],
  ['give', 'gives', 'giveth', 'gave', 'given', 'giving'],
  ['know', 'knows', 'knoweth', 'knew', 'known', 'knowest'],
  ['speak', 'speaks', 'speaketh', 'spake', 'spoke', 'spoken', 'speaking'],
  ['make', 'makes', 'maketh', 'made', 'making'],
  ['take', 'takes', 'taketh', 'took', 'taken'],
  ['see', 'sees', 'seeth', 'saw', 'seen'],
  ['hear', 'hears', 'heareth', 'heard'],
  ['shall', 'will', 'shalt', 'wilt'],
  ['fear', 'afraid', 'feareth', 'feared'],
];

const FORM_TO_GROUP = new Map<string, number>();
EQUIVALENT_FORMS.forEach((forms, index) =>
  forms.forEach(form => FORM_TO_GROUP.set(form, index)),
);

// Too common to narrow a search; ignored unless the query is only these.
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'the', 'of', 'to', 'in', 'is', 'it', 'that', 'for', 'on',
  'with', 'as', 'be', 'this', 'was', 'at', 'by', 'or', 'but', 'so', 'unto',
]);

/** Lower-case words of a plain-text string. */
export function splitWords(text: string): string[] {
  return text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
}

function stem(word: string): string {
  const w = word.replace(/'s$/, '');
  for (const suffix of ['eth', 'est', 'ing', 'ed', 'es', 's']) {
    if (w.length - suffix.length >= 3 && w.endsWith(suffix)) {
      return w.slice(0, -suffix.length);
    }
  }
  return w;
}

/** A canonical key: words with the same key count as the same word. */
export function wordKey(word: string): string {
  const w = word.toLowerCase().replace(/'s$/, '');
  const group = FORM_TO_GROUP.get(w);
  return group === undefined ? `s:${stem(w)}` : `g:${group}`;
}

export type SearchTerm = {
  word: string;
  key: string;
  /** Substrings for the SQL LIKE pre-filter (may over-match; checked in JS). */
  likePatterns: string[];
};

/** The words of a query that matter for matching. */
export function parseQuery(query: string): SearchTerm[] {
  const words = Array.from(new Set(splitWords(query)));
  const meaningful = words.filter(w => !STOP_WORDS.has(w));
  const chosen = meaningful.length > 0 ? meaningful : words;
  return chosen.map(word => {
    const group = FORM_TO_GROUP.get(word);
    const likePatterns =
      group === undefined ? [stem(word)] : EQUIVALENT_FORMS[group];
    return {word, key: wordKey(word), likePatterns};
  });
}

/**
 * Scores a verse against the query, or returns 0 if it isn't a match.
 * Verses with every word score highest, and the whole phrase in order most of all.
 */
export function scoreVerse(
  plainText: string,
  query: string,
  terms: SearchTerm[],
  minMatched: number,
): number {
  if (terms.length === 0) return 0;
  const verseWords = splitWords(plainText);
  const verseKeys = new Set(verseWords.map(wordKey));
  const matched = terms.filter(t => verseKeys.has(t.key)).length;
  if (matched < minMatched) return 0;

  let score = matched * 10;
  if (matched === terms.length) score += 20;

  // Whole query (including small words) appears in order, form-insensitively.
  const queryKeys = splitWords(query).map(wordKey);
  const keys = verseWords.map(wordKey);
  if (queryKeys.length > 1) {
    for (let i = 0; i + queryKeys.length <= keys.length; i++) {
      if (queryKeys.every((k, j) => keys[i + j] === k)) {
        score += 50;
        break;
      }
    }
  }
  return score;
}

/** A regex that finds every form of the query's words, for highlighting. */
export function highlightPattern(query: string): RegExp | null {
  const terms = parseQuery(query);
  if (terms.length === 0) return null;
  const keys = new Set(terms.map(t => t.key));
  return new RegExp(
    `\\b(${Array.from(keys)
      .map(key =>
        key.startsWith('g:')
          ? EQUIVALENT_FORMS[Number(key.slice(2))].join('|')
          : `${key.slice(2)}[a-z']*`,
      )
      .join('|')})\\b`,
    'gi',
  );
}
