import type { Challenge, CheckIn, DB, Postcard, Student } from '../types';
import { DAY, toDateKey } from './dates';
import { newId } from './auth';
import { teacherName } from './engagement';

/**
 * 회기에서 같이 보기 (플라네타리움 · 별자리 이름 짓기 · 엽서).
 * 지난 회기 이후의 기록을 시간 순서대로 다시 띄운다. 상담사 전용 정보는 쓰지 않는다.
 */

export type PlanetEvent =
  | { kind: 'star'; at: string; checkIn: CheckIn }
  | { kind: 'meteor'; at: string; id: string }
  | { kind: 'courage'; at: string; challenge: Challenge };

/** 재생 범위의 시작: 지난 회기(지금 회기가 시작된 때). 그 뒤 기록이 없으면 최근 7일 */
export function playbackStart(db: DB, student: Student, now = Date.now()) {
  const since = student.sessionStartedAt ? new Date(student.sessionStartedAt).getTime() : now - 7 * DAY;
  const any = db.checkIns.some((c) => c.studentId === student.id && new Date(c.timestamp).getTime() > since);
  return any ? since : now - 7 * DAY;
}

/** 재생할 사건들: 별(체크인) · 별똥별 · 용기의 별, 시간순 */
export function buildTimeline(db: DB, student: Student, now = Date.now()): PlanetEvent[] {
  const from = playbackStart(db, student, now);
  const inRange = (iso?: string) => Boolean(iso) && new Date(iso!).getTime() > from && new Date(iso!).getTime() <= now;
  const events: PlanetEvent[] = [
    ...db.checkIns.filter((c) => c.studentId === student.id && inRange(c.timestamp)).map((c) => ({ kind: 'star' as const, at: c.timestamp, checkIn: c })),
    ...db.meteorSessions.filter((m) => m.studentId === student.id && inRange(m.startedAt)).map((m) => ({ kind: 'meteor' as const, at: m.startedAt, id: m.id })),
    ...db.challenges
      .filter((c) => c.studentId === student.id && c.status === '완료' && inRange(c.completedAt))
      .map((c) => ({ kind: 'courage' as const, at: c.completedAt!, challenge: c })),
  ];
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

/** 사건 하나당 시간: 0.8초, 다 합쳐 20초를 넘지 않게 줄인다 */
export const stepMs = (count: number) => (count > 0 ? Math.min(800, 20_000 / count) : 800);

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
/** "월요일 밤 9시" */
export function timeLabel(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  const period = h < 5 ? '새벽' : h < 12 ? '아침' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${WEEKDAY[d.getDay()]}요일 ${period} ${h12}시`;
}

/* ---------- 별자리 이름 ---------- */

export const NAME_MAX = 12;

export const nameOf = (student: Student, word: string) => student.constellationNames?.find((n) => n.word === word)?.name;

export function setConstellationName(db: DB, studentId: string, word: string, name: string, session: number): DB {
  const at = new Date().toISOString();
  const clean = name.trim().slice(0, NAME_MAX);
  return {
    ...db,
    students: db.students.map((s) => {
      if (s.id !== studentId) return s;
      const list = (s.constellationNames ?? []).filter((n) => n.word !== word);
      // 이름을 바꿔도 처음 지은 회기는 그대로 둔다 ("지난 회기에 지은 별자리" 알림용)
      const prev = s.constellationNames?.find((n) => n.word === word);
      return { ...s, constellationNames: clean ? [...list, { word, name: clean, session: prev?.session ?? session, at }] : list };
    }),
  };
}

/** 같은 세부 감정 단어가 2번 이상 = 별자리 */
export function constellationWords(stars: CheckIn[]) {
  const count = new Map<string, number>();
  for (const c of stars) count.set(c.emotionWord, (count.get(c.emotionWord) ?? 0) + 1);
  return [...count.entries()].filter(([, n]) => n >= 2).map(([w]) => w);
}

/* ---------- 엽서 ---------- */

/** 이번 주 통한 기술: 이 별들에 쓴 전략 중 전후 세기가 평균적으로 가장 많이 내려간 것 (내려간 게 없으면 없음) */
export function bestSkill(db: DB, stars: CheckIn[]): string | undefined {
  const byId = new Map(stars.map((c) => [c.id, c]));
  const drops = new Map<string, number[]>();
  for (const u of db.strategyUses) {
    const c = byId.get(u.checkInId);
    if (!c) continue;
    drops.set(u.strategy, [...(drops.get(u.strategy) ?? []), c.intensity - u.actualAfter]);
  }
  let best: string | undefined;
  let bestAvg = 0;
  for (const [s, l] of drops) {
    const avg = l.reduce((a, b) => a + b, 0) / l.length;
    if (avg > bestAvg) [best, bestAvg] = [s, avg];
  }
  return best;
}

export const TO_NEXT_ME_MAX = 40;

export function makePostcard(db: DB, student: Student, stars: CheckIn[], memorable: CheckIn | null, toNextMe = '', now = Date.now()): Postcard {
  const words = constellationWords(stars);
  const from = playbackStart(db, student, now);
  const courage = db.challenges.filter(
    (c) => c.studentId === student.id && c.status === '완료' && c.completedAt && new Date(c.completedAt).getTime() > from,
  ).length;
  // 이 기간 가장 최근 관측소 신호
  const note = stars.filter((c) => c.reaction && c.reactionAt).sort((a, b) => (b.reactionAt! > a.reactionAt! ? 1 : -1))[0];
  return {
    id: newId('pc'),
    studentId: student.id,
    session: student.currentSession,
    date: toDateKey(now),
    stars: stars.map((c) => ({ valence: c.valence, arousal: c.arousal, intensity: c.intensity, word: c.emotionWord })),
    constellations: words.map((w) => ({ word: w, name: nameOf(student, w) })),
    courage,
    memorable: memorable ? { word: memorable.emotionWord, situation: memorable.situation, date: memorable.timestamp } : undefined,
    skill: bestSkill(db, stars),
    toNextMe: toNextMe.trim().slice(0, TO_NEXT_ME_MAX) || undefined,
    observatoryNote: note ? { text: note.reaction!, from: teacherName(db, student.counselorId) } : undefined,
    createdAt: new Date(now).toISOString(),
  };
}
