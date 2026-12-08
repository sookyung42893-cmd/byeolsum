import type { CheckIn, DB, Student } from '../types';
import { PLANETS, missionsOfPlanet } from '../data/planets';
import { checkInsInWeek, inWeek, lastCheckIn } from './selectors';
import { DAY, daysSince, daysUntil, startOfDay } from './dates';
import { topWords } from './metrics';
import { hasDiscovery, progressOf } from './voyage';

/**
 * 꾸준히 쓰게 돕는 기능들 (연속 기록·미접속 벌칙·횟수 보상은 쓰지 않는다).
 * 모든 문장은 규칙으로 만든다 (AI 아님). 평가하거나 걱정하는 말은 넣지 않고 사실만.
 */

/* ---------- 관측소 신호 (상담사 확인·반응) ---------- */

/** 아직 학생이 열어 보지 않은 상담사 반응이 있는 별 */
export function unreadReactions(db: DB, studentId: string): CheckIn[] {
  return db.checkIns
    .filter((c) => c.studentId === studentId && c.reaction && (!c.reactionReadAt || (c.reactionAt && c.reactionReadAt < c.reactionAt)))
    .sort((a, b) => (b.reactionAt ?? '').localeCompare(a.reactionAt ?? ''));
}

export const REACTION_MAX = 60;

/* ---------- 끊겼을 때 다시 잡기 ---------- */

/** 오랜만에 들어온 것인지 (3일 이상). 기준: 지난번 들어온 때 → 없으면 마지막 기록 → 가입한 때 */
export function isReturningAfterGap(db: DB, student: Student, now = Date.now()) {
  const last = student.lastVisitAt ?? lastCheckIn(db, student.id)?.timestamp ?? student.joinedAt;
  return daysSince(last, now) >= 3;
}

/* ---------- 이번 주 나의 밤하늘 (주간 리포트) ---------- */

/** 회기 전날과 회기 날에 열린다. 다음 회기 날짜가 없으면 일요일에 열린다 */
export function weeklyReportOpen(student: Student, now = Date.now()) {
  if (student.nextSessionDate) {
    const d = daysUntil(student.nextSessionDate, now);
    return d === 0 || d === 1;
  }
  return new Date(now).getDay() === 0;
}

export interface WeeklyReport {
  stars: CheckIn[];
  topWords: string[];
  bestSkill: string | null;
  courage: number;
  discoveries: string[];
}

export function weeklyReport(db: DB, student: Student, now = Date.now()): WeeklyReport {
  const stars = checkInsInWeek(db, student.id, 0, now);
  const words = topWords(stars, 2).map((w) => w.word);

  // 가장 효과 있었던 기술: 이번 주 별에 쓴 기술 중 사용 전후 강도 차이 평균이 가장 큰 것
  const byId = new Map(stars.map((c) => [c.id, c]));
  const drops = new Map<string, number[]>();
  for (const u of db.strategyUses) {
    const c = byId.get(u.checkInId);
    if (!c) continue;
    drops.set(u.strategy, [...(drops.get(u.strategy) ?? []), c.intensity - u.actualAfter]);
  }
  let bestSkill: string | null = null;
  let best = 0;
  for (const [s, list] of drops) {
    const avg = list.reduce((a, b) => a + b, 0) / list.length;
    if (avg > best) {
      best = avg;
      bestSkill = s;
    }
  }

  const courage = db.challenges.filter((c) => c.studentId === student.id && c.status === '완료' && c.completedAt && inWeek(c.completedAt, 0, now)).length;

  // 이번 주에 새로 얻은 발견물 = 마지막 미션을 이번 주에 마친 행성
  const discoveries = PLANETS.filter((p) => {
    if (!hasDiscovery(db, student.id, p.id)) return false;
    const last = missionsOfPlanet(p.id)
      .map((m) => progressOf(db, student.id, m.id)?.completedAt)
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop();
    return Boolean(last && inWeek(last, 0, now));
  }).map((p) => p.discoveryName);

  return { stars, topWords: words, bestSkill, courage, discoveries };
}

/** 마지막 글자에 받침이 있는지 (한글이 아니면 받침 없음으로) */
function hasBatchim(word: string) {
  const ch = word.trim().slice(-1).charCodeAt(0);
  return ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 !== 0;
}
/** 받침에 맞춰 조사 붙이기: josa('렌즈', '을', '를') → '렌즈를' */
export const josa = (word: string, withBatchim: string, without: string) => `${word}${hasBatchim(word) ? withBatchim : without}`;

/** 주간 리포트 문장 (학생 말투, 사실만) */
export function weeklyLines(r: WeeklyReport): string[] {
  const lines: string[] = [];
  if (r.stars.length === 0) lines.push('이번 주엔 아직 띄운 별이 없어.');
  else lines.push(`이번 주엔 별을 ${r.stars.length}개 띄웠어.${r.topWords.length ? ` 가장 많이 뜬 마음은 ${josa(r.topWords.join(', '), '이야', '야')}.` : ''}`);
  if (r.bestSkill) lines.push(`이번 주엔 ${josa(r.bestSkill, '이', '가')} 제일 도움 됐어.`);
  const got: string[] = [];
  if (r.courage) got.push(`용기의 별 ${r.courage}개`);
  if (r.discoveries.length) got.push(`발견물 ${r.discoveries.join(', ')}`);
  if (got.length) lines.push(`이번 주에 ${josa(got.length > 1 ? `${josa(got[0], '과', '와')} ${got[1]}` : got[0], '을', '를')} 새로 얻었어.`);
  return lines;
}

/** 학생이 고른 "같이 보고 싶은 별" (최근 8일 안에 고른 것만) */
export function pickedStarOf(db: DB, student: Student, now = Date.now()): CheckIn | undefined {
  const p = student.pickedStar;
  if (!p || now - new Date(p.at).getTime() > 8 * DAY) return undefined;
  return db.checkIns.find((c) => c.id === p.checkInId && c.studentId === student.id);
}

/** 오늘 0시 (테스트 편의) */
export const todayStart = (now = Date.now()) => startOfDay(now);

/** 학생에게 보일 선생님 이름: "이윤슬 상담사" → "이윤슬 선생님" */
export function teacherName(db: DB, counselorId: string | null | undefined) {
  const name = db.accounts.find((a) => a.id === counselorId)?.displayName ?? '';
  if (!name) return '선생님';
  return name.endsWith(' 상담사') ? `${name.slice(0, -4)} 선생님` : `${name} 선생님`;
}
