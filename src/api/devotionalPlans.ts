import dayjs from 'dayjs';

import request from './client';

/**
 * Devotional plans: a topic over a set number of days. Starting a plan makes today day 1, and each
 * calendar day opens the next one. Days that went by without being finished stay open as "missed".
 *
 * Every progress call sends the phone's local date, so a new day opens at the user's midnight.
 */

export type PlanDayState = 'completed' | 'today' | 'missed' | 'upcoming';

export type PlanSummary = {
  id: number;
  title: string;
  summary: string;
  description: string;
  coverImageUrl: string | null;
  dayCount: number;
  authorName: string;
  /** Feelings the plan speaks to, from the same list as check-ins. */
  feelings: {id: number; name: string; kind: string}[];
};

export type PlanOutlineDay = {
  dayNumber: number;
  title: string;
  scriptureReferences: string[];
};

export type ProgressDay = PlanOutlineDay & {
  /** YYYY-MM-DD the day opens. */
  date: string;
  state: PlanDayState;
  locked: boolean;
  completedAt: string | null;
};

export type PlanProgress = {
  id: number;
  planId: number;
  status: 'active' | 'completed' | 'stopped';
  startDate: string;
  endDate: string;
  currentDay: number;
  /** The day to open first: today's if it's still to do, else the earliest missed one. */
  nextDay: number | null;
  dayCount: number;
  completedCount: number;
  missedCount: number;
  days: ProgressDay[];
  plan: PlanSummary;
};

export type PlanDetail = PlanSummary & {
  days: PlanOutlineDay[];
  /** The user's current run through this plan, if they started it. */
  enrollment: PlanProgress | null;
  /** Set when the user has finished this plan before (they can start it again). */
  completedBefore: {times: number; lastCompletedAt: string | null} | null;
};

export type PlanDayContent = {
  dayNumber: number;
  title: string;
  scriptureReferences: string[];
  body: string;
  reflection: string;
  prayer: string;
  date: string;
  state: PlanDayState;
  completedAt: string | null;
  previousDay: number | null;
  nextDay: number | null;
  /** True while the next day hasn't opened yet. */
  nextDayLocked: boolean;
  nextDayDate: string | null;
  plan: PlanSummary;
};

type Raw = Record<string, any>;

export function localDate(): string {
  return dayjs().format('YYYY-MM-DD');
}

function toPlan(raw: Raw): PlanSummary {
  return {
    id: raw.id,
    title: raw.title,
    summary: raw.summary ?? '',
    description: raw.description ?? '',
    coverImageUrl: raw.cover_image_url ?? null,
    dayCount: raw.day_count ?? 0,
    authorName: raw.author?.name ?? 'Truth Over Lies',
    feelings: raw.feelings ?? [],
  };
}

function toOutlineDay(raw: Raw): PlanOutlineDay {
  return {
    dayNumber: raw.day_number,
    title: raw.title,
    scriptureReferences: raw.scripture_references ?? [],
  };
}

function toProgress(raw: Raw): PlanProgress {
  return {
    id: raw.id,
    planId: raw.plan_id,
    status: raw.status,
    startDate: raw.start_date,
    endDate: raw.end_date,
    currentDay: raw.current_day,
    nextDay: raw.next_day ?? null,
    dayCount: raw.day_count,
    completedCount: raw.completed_count,
    missedCount: raw.missed_count,
    days: (raw.days ?? []).map((day: Raw) => ({
      ...toOutlineDay(day),
      date: day.date,
      state: day.state,
      locked: day.locked,
      completedAt: day.completed_at ?? null,
    })),
    plan: toPlan(raw.plan),
  };
}

const withDate = (path: string) => `${path}${path.includes('?') ? '&' : '?'}date=${localDate()}`;

/** Published plans. Pass a feeling id to get only plans tagged with it, e.g. after a check-in. */
export async function listPlans(feelingId?: number): Promise<PlanSummary[]> {
  const raw = await request<{items: Raw[]}>(
    feelingId == null ? '/devotional-plans' : `/devotional-plans?feeling_id=${feelingId}`,
  );
  return raw.items.map(toPlan);
}

export async function listMyPlans(token: string, includeFinished = false): Promise<PlanProgress[]> {
  const raw = await request<{items: Raw[]}>(
    withDate(`/devotional-plans/me${includeFinished ? '?include_finished=true' : ''}`),
    {},
    token,
  );
  return raw.items.map(toProgress);
}

export async function getPlan(token: string, planId: number): Promise<PlanDetail> {
  const raw = await request<Raw>(withDate(`/devotional-plans/${planId}`), {}, token);
  return {
    ...toPlan(raw),
    days: (raw.days ?? []).map(toOutlineDay),
    enrollment: raw.enrollment ? toProgress(raw.enrollment) : null,
    completedBefore: raw.completed_before
      ? {times: raw.completed_before.times, lastCompletedAt: raw.completed_before.last_completed_at ?? null}
      : null,
  };
}

export async function startPlan(token: string, planId: number, restart = false): Promise<PlanProgress> {
  const raw = await request<Raw>(
    `/devotional-plans/${planId}/start`,
    {method: 'POST', body: JSON.stringify({start_date: localDate(), restart})},
    token,
  );
  return toProgress(raw);
}

export async function getProgress(token: string, enrollmentId: number): Promise<PlanProgress> {
  return toProgress(await request<Raw>(withDate(`/devotional-plans/enrollments/${enrollmentId}`), {}, token));
}

export async function getPlanDay(token: string, enrollmentId: number, dayNumber: number): Promise<PlanDayContent> {
  const raw = await request<Raw>(
    withDate(`/devotional-plans/enrollments/${enrollmentId}/days/${dayNumber}`),
    {},
    token,
  );
  return {
    ...toOutlineDay(raw),
    body: raw.body,
    reflection: raw.reflection ?? '',
    prayer: raw.prayer ?? '',
    date: raw.date,
    state: raw.state,
    completedAt: raw.completed_at ?? null,
    previousDay: raw.previous_day ?? null,
    nextDay: raw.next_day ?? null,
    nextDayLocked: !!raw.next_day_locked,
    nextDayDate: raw.next_day_date ?? null,
    plan: toPlan(raw.plan),
  };
}

export async function setDayComplete(
  token: string,
  enrollmentId: number,
  dayNumber: number,
  complete: boolean,
): Promise<PlanProgress> {
  const raw = await request<Raw>(
    withDate(`/devotional-plans/enrollments/${enrollmentId}/days/${dayNumber}/complete`),
    {method: complete ? 'POST' : 'DELETE'},
    token,
  );
  return toProgress(raw);
}

export async function leavePlan(token: string, enrollmentId: number): Promise<void> {
  await request<void>(`/devotional-plans/enrollments/${enrollmentId}`, {method: 'DELETE'}, token);
}
