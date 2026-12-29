import {
  highlightPattern,
  parseQuery,
  scoreVerse,
  wordKey,
} from '../src/bible/verseSearch';

const score = (text: string, query: string, minMatched?: number) => {
  const terms = parseQuery(query);
  return scoreVerse(text, query, terms, minMatched ?? terms.length);
};

describe('verse search matching', () => {
  it('treats archaic and modern forms as the same word', () => {
    expect(wordKey('said')).toBe(wordKey('saith'));
    expect(wordKey('says')).toBe(wordKey('sayeth'));
    expect(wordKey('LORD')).toBe(wordKey("Lord's"));
    expect(wordKey('redeemed')).toBe(wordKey('redeemeth'));
  });

  it('ignores small words unless the query is only small words', () => {
    expect(parseQuery('thus said the Lord').map(t => t.word)).toEqual([
      'thus',
      'said',
      'lord',
    ]);
    expect(parseQuery('the').map(t => t.word)).toEqual(['the']);
  });

  it('finds "Thus saith the LORD" for "thus said the Lord"', () => {
    expect(score('Thus saith the LORD, Let my people go.', 'thus said the Lord')).toBeGreaterThan(0);
  });

  it('ranks the whole phrase in order above scattered words', () => {
    const phrase = score('Thus saith the LORD of hosts', 'thus said the Lord');
    const scattered = score('The LORD said unto Moses, thus shalt thou', 'thus said the Lord');
    expect(phrase).toBeGreaterThan(scattered);
    expect(scattered).toBeGreaterThan(0);
  });

  it('rejects verses missing words, unless fewer are allowed', () => {
    expect(score('And the LORD spake unto Moses', 'thus said the Lord')).toBe(0);
    expect(score('And the LORD said unto Moses', 'thus said the Lord', 2)).toBeGreaterThan(0);
  });

  it('matches whole words, not parts of words', () => {
    expect(score('He went thither', 'the')).toBe(0);
  });

  it('highlights every form of the words', () => {
    const pattern = highlightPattern('thus said the Lord')!;
    const parts = 'Thus saith the LORD'.split(pattern);
    expect(parts.filter((_, i) => i % 2 === 1)).toEqual(['Thus', 'saith', 'LORD']);
  });

  it('copes with punctuation in the query', () => {
    expect(() => highlightPattern('(love) [joy]?')).not.toThrow();
    expect(score('Love suffereth long', '(love)')).toBeGreaterThan(0);
  });
});
