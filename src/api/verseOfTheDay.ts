import request from './client';
import {ApiVerseOfTheDayEntry} from './types';
import {localDateKey} from '../utils/date';

export function getVerseOfTheDay(date = localDateKey()) {
  return request<ApiVerseOfTheDayEntry[]>(`/verse-of-the-day?date=${encodeURIComponent(date)}`);
}
