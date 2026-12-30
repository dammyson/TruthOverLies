import {localDateKey} from '../src/utils/date';

describe('localDateKey', () => {
  it("uses the phone's calendar date, not UTC's, late in the evening", () => {
    // 11:30 pm local time on 30 Dec. West of UTC (e.g. New York) this is already
    // 31 Dec in UTC, so toISOString() would give the wrong day.
    const lateEvening = new Date(2026, 11, 30, 23, 30);
    expect(localDateKey(lateEvening)).toBe('2026-12-30');
  });

  it('uses the local date just after midnight', () => {
    const justAfterMidnight = new Date(2026, 0, 1, 0, 15);
    expect(localDateKey(justAfterMidnight)).toBe('2026-01-01');
  });

  it('pads months and days', () => {
    expect(localDateKey(new Date(2026, 2, 5, 12))).toBe('2026-03-05');
  });
});
