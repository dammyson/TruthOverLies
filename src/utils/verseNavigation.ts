import * as bibleRepo from '../bible/bibleRepo';
import {BibleNavTarget} from '../context/BibleNavContext';

export function parseReference(
  reference: string,
): {bookName: string; chapter: number; verse?: number; verseEnd?: number} | null {
  // Handles references like "John 3:16", "Philippians 4:6-7", "1 John 4:8", and "Psalm 23".
  const match = reference
    .trim()
    .match(/^((?:\d\s*)?[A-Za-z]+(?:\s+[A-Za-z]+)*)\s+(\d+)(?::(\d+)(?:\s*[-\u2013]\s*(\d+))?)?$/);

  if (!match) {
    return null;
  }

  const verse = match[3] != null ? parseInt(match[3], 10) : undefined;
  const verseEnd = match[4] != null ? parseInt(match[4], 10) : undefined;
  return {
    bookName: match[1].replace(/^(\d)\s*/, '$1 ').trim(),
    chapter: parseInt(match[2], 10),
    verse,
    verseEnd: verse != null && verseEnd != null && verseEnd > verse ? verseEnd : undefined,
  };
}

export type PassageTarget = BibleNavTarget & {
  /** Last verse of a range like "Philippians 4:6-7"; unset for a single verse or whole chapter. */
  verseEnd?: number;
};

export async function resolveReferenceToBibleTarget(
  reference: string,
): Promise<PassageTarget | null> {
  const parsed = parseReference(reference);
  if (!parsed) {
    return null;
  }

  const translation = bibleRepo.getSelectedTranslation() ?? 'KJV';
  const books = await bibleRepo.getBooks(translation);

  const query = parsed.bookName.toLowerCase();
  // An exact name wins, so "John" never lands on a book that merely starts the same way.
  const book =
    books.find(item => item.name.toLowerCase() === query) ??
    books.find(
      item =>
        item.name.toLowerCase().startsWith(query) ||
        query.startsWith(item.name.toLowerCase()),
    );

  if (!book) {
    return null;
  }

  return {
    bookId: book.id,
    bookName: book.name,
    chapter: Math.min(parsed.chapter, book.chapter_count),
    chapterCount: book.chapter_count,
    verse: parsed.verse,
    verseEnd: parsed.verseEnd,
  };
}
