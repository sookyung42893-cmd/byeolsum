import type { CheckIn, DB, FormulationKey, MissionProgress, Student } from '../types';
import { QUADRANTS } from '../data/emotions';
import { stationOfSession } from '../data/planets';
import { checkInsInWeek, checkInsOf } from './selectors';
import { DAY } from './dates';
import { RECENT_DAYS, quadrantDistribution, round1, strategyEffects, topTimeBucket, topWords } from './metrics';
import { activeChallenge, challengesOf, completedCount, courageStars, progressOf, requiredMissions } from './voyage';

/**
 * 사례개념화 "앱 기록 근거".
 * AI나 외부 API 없이, 기록을 계산해 정해진 문장 틀로 '사실'만 적는다. 해석은 상담사가 쓴다.
 * 각 항목은 "가져오기"로 입력칸에 그대로 붙는다.
 */
export interface Evidence {
  id: string;
  /** 근거 묶음 이름 (패널에서 작은 제목) */
  group: string;
  text: string;
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const md = (t: number | string) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const mdw = (t: number | string) => `${md(t)}(${WEEKDAY[new Date(t).getDay()]})`;
const hm = (t: string) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const clip = (s: string, n: number) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t;
};
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** "11/12~11/25" 같은 최근 기간 이름 */
function recentRange(now: number) {
  return `${md(now - (RECENT_DAYS - 1) * DAY)}~${md(now)}`;
}

function recentCheckIns(db: DB, studentId: string, now: number): CheckIn[] {
  return checkInsOf(db, studentId).filter((c) => now - new Date(c.timestamp).getTime() <= RECENT_DAYS * DAY);
}

/** 미션 첫 완료 + 반복 기록을 날짜와 함께 */
function missionRecords(p: MissionProgress | undefined) {
  if (!p || p.status !== '완료') return [];
  const first = { at: p.completedAt ?? '', reflection: p.reflection, moodBefore: p.moodBefore, moodAfter: p.moodAfter };
  return [first, ...(p.repeats ?? [])];
}

export function caseEvidence(db: DB, student: Student, now = Date.now()): Record<FormulationKey, Evidence[]> {
  const id = student.id;
  const range = recentRange(now);
  const recent = recentCheckIns(db, id, now);

  /* ---------- 호소 문제 ---------- */
  const presenting: Evidence[] = [];
  if (recent.length) {
    const dist = quadrantDistribution(recent)
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count)
      .map((d) => `${QUADRANTS[d.quadrant].label} ${d.pct}%`);
    presenting.push({ id: 'quad', group: '감정 사분면 분포', text: `${range} 감정 기록 ${recent.length}개: ${dist.join(', ')}.` });
    const words = topWords(recent, 3).map((w) => `${w.word} ${w.count}회`);
    presenting.push({ id: 'words', group: '많이 띄운 감정 단어', text: `${range} 많이 띄운 감정 단어: ${words.join(', ')}.` });
  }
  const weeks = [2, 1, 0]
    .map((ago) => {
      const list = checkInsInWeek(db, id, ago, now);
      const end = now - ago * 7 * DAY;
      return list.length ? `${md(end - 6 * DAY)}~${md(end)} ${round1(mean(list.map((c) => c.intensity)))}` : null;
    })
    .filter((x): x is string => Boolean(x));
  if (weeks.length) presenting.push({ id: 'trend', group: '평균 강도 추이', text: `주별 평균 강도(0~10): ${weeks.join(' → ')}.` });

  /* ---------- 촉발 요인 ---------- */
  const precipitating: Evidence[] = [];
  const highs = recent.filter((c) => c.intensity >= 7);
  const peak = topTimeBucket(highs);
  if (peak) {
    precipitating.push({ id: 'time', group: '시간대 패턴', text: `${range} 강도 7 이상 ${highs.length}회 중 ${peak.count}회가 ${peak.name}.` });
  }
  [...highs]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 6)
    .forEach((c) =>
      precipitating.push({
        id: `high-${c.id}`,
        group: '강도 7 이상 기록',
        text: `${mdw(c.timestamp)} ${hm(c.timestamp)} ${c.emotionWord} ${c.intensity}점${c.situation.trim() ? ` · "${clip(c.situation, 30)}"` : ''}.`,
      }),
    );

  /* ---------- 유지 요인 ---------- */
  const perpetuating: Evidence[] = [];
  missionRecords(progressOf(db, id, 'p2-real')).forEach((r, i) => {
    if (r.reflection) perpetuating.push({ id: `escape-${i}`, group: '도망 포착 기록', text: `도망 포착(${md(r.at)}): "${clip(r.reflection, 60)}"` });
  });
  missionRecords(progressOf(db, id, 'p2-opposite')).forEach((r, i) => {
    const mood = r.moodBefore !== undefined && r.moodAfter !== undefined ? ` 기분 ${r.moodBefore} → ${r.moodAfter}` : '';
    perpetuating.push({
      id: `opposite-${i}`,
      group: '반대로 한 걸음 전후 기분',
      text: `반대로 한 걸음(${md(r.at)}):${mood}${r.reflection ? ` · "${clip(r.reflection, 40)}"` : ''}.`,
    });
  });
  const challenges = challengesOf(db, id).reverse(); // 오래된 것부터
  const tried = challenges.filter((c) => c.status === '완료' && c.predicted !== undefined && c.actual !== undefined);
  tried.forEach((c) =>
    perpetuating.push({
      id: `ch-${c.id}`,
      group: '도전 미션 예상 vs 실제',
      text: `도전 "${clip(c.title, 24)}"(${c.session}회기, ${c.step}단계): 마음 점수 예상 ${c.predicted} → 실제 ${c.actual}.`,
    }),
  );
  if (tried.length >= 2) {
    const gap = round1(mean(tried.map((c) => c.predicted! - c.actual!)));
    perpetuating.push({
      id: 'ch-gap',
      group: '도전 미션 예상 vs 실제',
      text: `도전 ${tried.length}번 평균: 실제 마음 점수가 예상보다 ${Math.abs(gap)}점 ${gap >= 0 ? '낮음' : '높음'}.`,
    });
  }
  challenges
    .filter((c) => c.status === '다음 주로')
    .forEach((c) => perpetuating.push({ id: `later-${c.id}`, group: '도전 미션 예상 vs 실제', text: `도전 "${clip(c.title, 24)}"(${c.session}회기): 다음 주로 넘김.` }));

  /* ---------- 보호 요인 ---------- */
  const protective: Evidence[] = [];
  strategyEffects(db, id, now)
    .filter((s) => s.count > 0 && s.avgDrop !== null)
    .sort((a, b) => (b.avgDrop ?? 0) - (a.avgDrop ?? 0))
    .slice(0, 2)
    .forEach((s, i) =>
      protective.push({
        id: `strategy-${i}`,
        group: '효과가 컸던 전략',
        text: `${range} ${s.strategy}: 사용 뒤 강도 평균 ${s.avgDrop}점 감소(${s.count}회).`,
      }),
    );
  const contacts = db.trustedContacts.filter((c) => c.studentId === id);
  protective.push({
    id: 'contacts',
    group: '연락할 사람',
    text: contacts.length ? `등록된 연락할 사람 ${contacts.length}명(${contacts.map((c) => c.relation).join(', ')}).` : '등록된 연락할 사람 없음.',
  });
  const stars = courageStars(db, id);
  const starTitles = challenges.filter((c) => c.status === '완료').map((c) => `"${clip(c.title, 20)}"`);
  protective.push({
    id: 'courage',
    group: '용기의 별',
    text: stars ? `용기의 별 ${stars}개: ${starTitles.join(', ')}.` : '용기의 별 아직 없음.',
  });

  /* ---------- 개입 계획 ---------- */
  const plan: Evidence[] = [];
  const station = stationOfSession(student.currentSession);
  const missionText =
    station.kind === 'planet' && station.planetId
      ? ` · 미션 ${completedCount(db, id, station.planetId)}/${requiredMissions(db, id, station.planetId).length}`
      : '';
  plan.push({ id: 'now', group: '지금 회기', text: `현재 ${student.currentSession}회기 · ${station.name}(${station.theme})${missionText} · ${student.mode}.` });
  const active = activeChallenge(db, id);
  if (active) {
    plan.push({
      id: 'active',
      group: '도전 미션 단계',
      text: `진행 중인 도전: ${active.step}단계 "${clip(active.title, 30)}" (기한 ${md(active.dueDate + 'T00:00:00')}${active.status === '실행 전 기록' ? `, 하기 전 마음 ${active.predicted}점` : ''}).`,
    });
  }
  const last = tried[tried.length - 1];
  if (last) {
    plan.push({
      id: 'last',
      group: '최근 도전 결과',
      text: `최근 도전 결과: ${last.step}단계 "${clip(last.title, 24)}" 예상 ${last.predicted} → 실제 ${last.actual}${last.reflection ? `, 소감 "${clip(last.reflection, 24)}"` : ''}.`,
    });
  }

  return { presenting, predisposing: [], precipitating, perpetuating, protective, plan };
}
