import AsyncStorage from '@react-native-async-storage/async-storage';
import * as bibleApi from '../api/bible';
import {ApiError} from '../api/types';
import {getDb} from './db';
import {osisToPlainText} from './osisRichText';
import {parseQuery, scoreVerse} from './verseSearch';

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// ── SQLite cache helpers ──────────────────────────────────────────────────────

function cacheGet<T>(key: string): T | null {
  const db = getDb();
  const result = db.executeSync('SELECT val FROM cache WHERE key = ?', [key]);
  const row = result.rows[0];
  return row ? (JSON.parse(String(row.val)) as T) : null;
}

function cacheSet(key: string, value: unknown): void {
  const db = getDb();
  db.executeSync(
    'INSERT OR REPLACE INTO cache (key, val, ts) VALUES (?, ?, ?)',
    [key, JSON.stringify(value), new Date().toISOString()],
  );
}

// Module-level set so the modal can show in-progress status for background downloads
const _activeDownloads = new Set<string>();

export function isDownloadInProgress(id: string): boolean {
  return _activeDownloads.has(id);
}

// In-memory registry of downloaded translation IDs.
// Seeded from SQLite on first access and refreshed after each write so it survives
// app restarts and stays in sync with the database.
let _downloadedSet: Set<string> | null = null;

function refreshDownloadedSet(): Set<string> {
  const db = getDb();
  const result = db.executeSync('SELECT id FROM translations');
  _downloadedSet = new Set(result.rows.map(r => String(r.id)));
  return _downloadedSet;
}

function getDownloadedSet(): Set<string> {
  if (_downloadedSet !== null) {
    return _downloadedSet;
  }
  return refreshDownloadedSet();
}

const K = {
  translations: 'translations_list',
  books: (t: string) => `books/${t}`,
  chapter: (t: string, book: string, ch: number) => `ch/2/${t}/${book}/${ch}`,
};

// ── Translation list ──────────────────────────────────────────────────────────

export async function getTranslations(): Promise<bibleApi.BibleTranslation[]> {
  const cached = cacheGet<bibleApi.BibleTranslation[]>(K.translations);
  if (cached) {
    return cached;
  }
  const list = await bibleApi.getTranslations();
  const normalized = list.map(item => ({
    id: item.id,
    name: item.name,
    language: item.language ?? 'en',
    version: item.version ?? 1,
    sizeBytes: item.sizeBytes ?? 0,
  }));
  cacheSet(K.translations, normalized);
  return normalized;
}

// ── Books ─────────────────────────────────────────────────────────────────────

export async function getBooks(translation: string): Promise<bibleApi.BibleBook[]> {
  const cached = cacheGet<bibleApi.BibleBook[]>(K.books(translation));
  if (cached) {
    return cached;
  }
  const books = await bibleApi.getBooks(translation);
  cacheSet(K.books(translation), books);
  return books;
}

// ── Chapter ───────────────────────────────────────────────────────────────────
// Priority: SQLite verses (downloaded offline) → SQLite cache (online) → API

export async function getChapter(
  translation: string,
  bookId: string,
  chapter: number,
): Promise<bibleApi.BibleVerse[]> {
  const content = await getChapterContent(translation, bookId, chapter);
  return content.verses;
}

export type ChapterContent = {
  verses: bibleApi.BibleVerse[];
  passageTitles: bibleApi.BiblePassageTitle[];
};

export async function getChapterContent(
  translation: string,
  bookId: string,
  chapter: number,
): Promise<ChapterContent> {
  // 1. Offline — read directly from the downloaded verses table
  if (await isTranslationDownloaded(translation)) {
    const db = getDb();
    const result = db.executeSync(
      'SELECT verse, text FROM verses WHERE translation = ? AND book = ? AND chapter = ? ORDER BY verse ASC',
      [translation, bookId, chapter],
    );
    const rows = result.rows as Array<{verse: number; text: string}>;
    if (rows.length > 0) {
      const titleResult = db.executeSync(
        'SELECT verse_start, verse_end, title FROM passage_titles WHERE translation = ? AND book = ? AND chapter = ? ORDER BY verse_start ASC',
        [translation, bookId, chapter],
      );
      const titleRows = titleResult.rows as Array<{
        verse_start: number;
        verse_end: number | null;
        title: string;
      }>;

      return {
        verses: rows.map(r => ({chapter, verse: r.verse, text: r.text})),
        passageTitles: titleRows.map(row => ({
          verse_start: row.verse_start,
          verse_end: row.verse_end,
          title: row.title,
        })),
      };
    }
    // Offline storage is empty for this chapter — fall through to online
  }

  // 2. Online — check cache then fetch
  const cacheKey = K.chapter(translation, bookId, chapter);
  const cached = cacheGet<bibleApi.BibleVerse[]>(cacheKey);
  const passageTitleCacheKey = `${cacheKey}/passage-titles`;
  const cachedTitles = cacheGet<bibleApi.BiblePassageTitle[]>(passageTitleCacheKey);
  if (cached) {
    return {
      verses: cached,
      passageTitles: cachedTitles ?? [],
    };
  }
  const res = await bibleApi.getChapterContent(bookId, chapter, translation);
  const chapterPassageTitles = (res.passage_titles ?? [])
    .filter(section => section.chapter === chapter)
    .map(section => ({
      verse_start: section.verse_start,
      verse_end: section.verse_end,
      title: section.title,
    }));
  const chapVerses = res.items.filter(v => v.chapter === chapter);
  cacheSet(cacheKey, chapVerses);
  cacheSet(passageTitleCacheKey, chapterPassageTitles);
  return {
    verses: chapVerses,
    passageTitles: chapterPassageTitles,
  };
}

// ── Download status ───────────────────────────────────────────────────────────

export async function getDownloadedTranslations(): Promise<string[]> {
  return Array.from(getDownloadedSet());
}

export async function isTranslationDownloaded(translationId: string): Promise<boolean> {
  return getDownloadedSet().has(translationId);
}

// ── Download all verses for a translation → SQLite ───────────────────────────

async function downloadBookWithRetry(
  translationId: string,
  bookId: string,
  maxRetries = 4,
): Promise<bibleApi.BibleDownloadBook | null> {
  let delay = 2000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await bibleApi.downloadBook(translationId, bookId);
    } catch (err) {
      const isRateLimit = err instanceof ApiError && err.status === 429;
      if (isRateLimit && attempt < maxRetries) {
        await sleep(delay);
        delay = Math.min(delay * 2, 16000);
        continue;
      }
      return null;
    }
  }
  return null;
}

export async function downloadTranslation(
  translationId: string,
  books: bibleApi.BibleBook[],
  onProgress: (pct: number) => void,
): Promise<void> {
  _activeDownloads.add(translationId);
  const db = getDb();

  try {
    const payload = await bibleApi.downloadTranslationPayload(translationId);
    const bookEntries = Object.entries(payload.books ?? {});

    if (!bookEntries.length) {
      throw new Error(`No books returned for translation ${translationId}`);
    }

    const totalBooks = bookEntries.length;
    for (const [index, [bookId, bookData]] of bookEntries.entries()) {
      await db.transaction(async tx => {
        for (const chStr of Object.keys(bookData)) {
          const ch = Number(chStr);
          for (const vStr of Object.keys(bookData[chStr])) {
            await tx.execute(
              'INSERT OR REPLACE INTO verses (translation, book, chapter, verse, text) VALUES (?, ?, ?, ?, ?)',
              [translationId, bookId, ch, Number(vStr), bookData[chStr][vStr]],
            );
          }
        }
      });

      onProgress((index + 1) / totalBooks);
    }

    const passageTitles = payload.passage_titles ?? {};
    await db.transaction(async tx => {
      for (const [bookId, chapterMap] of Object.entries(passageTitles)) {
        for (const [chapterStr, sections] of Object.entries(chapterMap)) {
          const chapterNum = Number(chapterStr);
          for (const section of sections) {
            await tx.execute(
              'INSERT OR REPLACE INTO passage_titles (translation, book, chapter, verse_start, verse_end, title) VALUES (?, ?, ?, ?, ?, ?)',
              [
                translationId,
                bookId,
                chapterNum,
                Number(section.verse_start),
                section.verse_end == null ? null : Number(section.verse_end),
                section.title,
              ],
            );
          }
        }
      }
    });

    const version = Number(payload.version ?? 1);
    await db.transaction(async tx => {
      await tx.execute(
        'INSERT OR REPLACE INTO translations (id, downloaded_at, version) VALUES (?, ?, ?)',
        [translationId, new Date().toISOString(), version],
      );
    });

    refreshDownloadedSet();
    onProgress(1);
  } catch (err) {
    console.warn('[Bible] translation download failed:', err);
    throw err;
  } finally {
    _activeDownloads.delete(translationId);
  }
}

// ── Delete a downloaded translation ──────────────────────────────────────────

export async function deleteTranslation(translationId: string): Promise<void> {
  const db = getDb();
  await db.transaction(async tx => {
    await tx.execute('DELETE FROM verses WHERE translation = ?', [translationId]);
    await tx.execute('DELETE FROM passage_titles WHERE translation = ?', [translationId]);
    await tx.execute('DELETE FROM translations WHERE id = ?', [translationId]);
  });
  refreshDownloadedSet();
}

// ── Search (SQLite only — requires downloaded translation) ────────────────────
// Matches words, not the exact phrase, so "thus said the Lord" finds "Thus saith
// the LORD". Results are plain text (markup stripped), best match first.

export type SearchResult = {
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
};

export async function searchVerses(
  translation: string,
  query: string,
  limit = 100,
): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const downloaded = await isTranslationDownloaded(translation);
  if (!downloaded) return [];

  const terms = parseQuery(trimmed);
  if (terms.length === 0) return [];

  const books = await getBooks(translation);
  const bookMap = new Map(books.map(b => [b.id, b.name]));
  const bookOrder = new Map(books.map((b, i) => [b.id, i]));
  const db = getDb();

  // SQL narrows the candidates (a LIKE per form of each word), then each verse
  // is scored on its plain text: the stored text carries OSIS markup between words.
  const runPass = (requireAll: boolean, minMatched: number) => {
    const groups = terms.map(
      t => `(${t.likePatterns.map(() => 'lower(text) LIKE ?').join(' OR ')})`,
    );
    const params = terms.flatMap(t => t.likePatterns.map(p => `%${p}%`));
    const result = db.executeSync(
      `SELECT book, chapter, verse, text FROM verses WHERE translation = ? AND (${groups.join(
        requireAll ? ' AND ' : ' OR ',
      )}) LIMIT 5000`,
      [translation, ...params],
    );
    const rows = result.rows as Array<{
      book: string;
      chapter: number;
      verse: number;
      text: string;
    }>;
    return rows
      .map(r => {
        const text = osisToPlainText(r.text);
        return {row: r, text, score: scoreVerse(text, trimmed, terms, minMatched)};
      })
      .filter(hit => hit.score > 0);
  };

  // Verses with every word first; if few, also those missing one word.
  let hits = runPass(true, terms.length);
  if (hits.length < 20 && terms.length > 1) {
    const seen = new Set(hits.map(h => `${h.row.book}.${h.row.chapter}.${h.row.verse}`));
    const extra = runPass(false, Math.max(1, terms.length - 1)).filter(
      h => !seen.has(`${h.row.book}.${h.row.chapter}.${h.row.verse}`),
    );
    hits = hits.concat(extra);
  }

  hits.sort(
    (a, b) =>
      b.score - a.score ||
      (bookOrder.get(a.row.book) ?? 999) - (bookOrder.get(b.row.book) ?? 999) ||
      a.row.chapter - b.row.chapter ||
      a.row.verse - b.row.verse,
  );

  return hits.slice(0, limit).map(({row, text}) => ({
    bookId: row.book,
    bookName: bookMap.get(row.book) ?? row.book,
    chapter: row.chapter,
    verse: row.verse,
    text,
  }));
}

// ── Selected translation (persisted choice, works online or offline) ─────────

export function getSelectedTranslation(): string | null {
  return cacheGet<string>('selected_translation');
}

export function setSelectedTranslation(id: string): void {
  cacheSet('selected_translation', id);
}

export type BibleLocation = {
  bookId: string;
  bookName: string;
  chapter: number;
  translation: string;
};

export function resolveBibleInitialLocation(
  lastLocation: BibleLocation | null,
  selectedTranslation: string | null,
): BibleLocation {
  return (
    lastLocation ?? {
      bookId: 'GEN',
      bookName: 'Genesis',
      chapter: 1,
      translation: selectedTranslation ?? 'KJV',
    }
  );
}

export function getLastBibleLocation(): BibleLocation | null {
  return cacheGet<BibleLocation>('last_bible_location');
}

export async function getSavedBibleLocation(): Promise<BibleLocation | null> {
  try {
    const raw = await AsyncStorage.getItem('last_bible_location');
    return raw ? (JSON.parse(raw) as BibleLocation) : null;
  } catch {
    return getLastBibleLocation();
  }
}

export function setLastBibleLocation(location: BibleLocation): void {
  cacheSet('last_bible_location', location);
  AsyncStorage.setItem('last_bible_location', JSON.stringify(location)).catch(() => {});
  setSelectedTranslation(location.translation);
}

// ── Bible reading style ───────────────────────────────────────────────────────

export type BibleStyle = {
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  lineSpacing: 'compact' | 'normal' | 'relaxed';
  verseLayout: 'separated' | 'continuous';
};

const DEFAULT_BIBLE_STYLE: BibleStyle = {
  fontSize: 'md',
  lineSpacing: 'normal',
  verseLayout: 'separated',
};

export function getBibleStyle(): BibleStyle {
  return cacheGet<BibleStyle>('bible_style') ?? DEFAULT_BIBLE_STYLE;
}

export function setBibleStyle(style: BibleStyle): void {
  cacheSet('bible_style', style);
  AsyncStorage.setItem('bible_style', JSON.stringify(style)).catch(() => {});
}

export async function getSavedBibleStyle(): Promise<BibleStyle> {
  try {
    const raw = await AsyncStorage.getItem('bible_style');
    if (raw) {
      const parsed = JSON.parse(raw) as BibleStyle;
      cacheSet('bible_style', parsed);
      return parsed;
    }
    return getBibleStyle();
  } catch {
    return getBibleStyle();
  }
}

// ── Default bible download (KJV on first login) ───────────────────────────────

export async function ensureKjvDownloaded(): Promise<void> {
  if (_activeDownloads.has('KJV')) {
    return; // already in progress
  }
  try {
    const already = await isTranslationDownloaded('KJV');
    if (already) {
      if (!getSelectedTranslation()) {
        setSelectedTranslation('KJV');
      }
      return;
    }
    console.log('[Bible] Downloading KJV in background...');
    const books = await getBooks('KJV');
    await downloadTranslation('KJV', books, () => {}); // downloadTranslation owns _activeDownloads
    if (!getSelectedTranslation()) {
      setSelectedTranslation('KJV');
    }
    console.log('[Bible] KJV download complete');
  } catch (err) {
    console.warn('[Bible] KJV background download failed:', err);
  }
}
