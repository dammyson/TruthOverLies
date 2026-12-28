import {parseReference} from '../src/utils/verseNavigation';

describe('parseReference', () => {
  it.each([
    ['John 3:16', {bookName: 'John', chapter: 3, verse: 16, verseEnd: undefined}],
    ['Philippians 4:6-7', {bookName: 'Philippians', chapter: 4, verse: 6, verseEnd: 7}],
    ['Psalm 23:1–6', {bookName: 'Psalm', chapter: 23, verse: 1, verseEnd: 6}],
    ['1 John 4:8', {bookName: '1 John', chapter: 4, verse: 8, verseEnd: undefined}],
    ['1John 4:8-10', {bookName: '1 John', chapter: 4, verse: 8, verseEnd: 10}],
    ['Song of Solomon 2:4', {bookName: 'Song of Solomon', chapter: 2, verse: 4, verseEnd: undefined}],
    ['Psalm 23', {bookName: 'Psalm', chapter: 23, verse: undefined, verseEnd: undefined}],
  ])('reads %s', (reference, expected) => {
    expect(parseReference(reference)).toEqual(expected);
  });

  it('ignores a backwards range and rejects nonsense', () => {
    expect(parseReference('Isaiah 40:31-29')?.verseEnd).toBeUndefined();
    expect(parseReference('not a verse')).toBeNull();
  });
});
