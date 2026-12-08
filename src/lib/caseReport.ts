import type { CaseReport, CheckIn, DB, FormulationKey, FunctionalRow, GoalMetric, MissionProgress, Student } from '../types';
import { QUADRANTS } from '../data/emotions';
import { FORMULATION_LABELS } from '../data/records';
import { TOTAL_MAX, totalScore } from '../data/assessment';
import { STATIONS, TOTAL_SESSIONS, stationOfSession } from '../data/planets';
import { checkInsInWeek, checkInsOf } from './selectors';
import { DAY } from './dates';
import { granularityTrend, meteorHalfLife, quadrantDistribution, round1, topTimeBucket, topWords } from './metrics';
import { challengesOf, progressOf } from './voyage';
import type { Evidence } from './caseEvidence';

/**
 * 사례보고서 양식의 "앱 근거".
 * 모두 기록을 계산해 정해진 문장 틀에 넣은 사실이다. AI나 외부 API는 쓰지 않고, 해석 문장은 만들지 않는다.
 */

export const CLINICAL_DAYS = 28;

export const emptyReport = (): CaseReport => ({
  grade: '',
  referral: '',
  referralMemo: '',
  complaintWords: '',
  complaintSummary: '',
  currentProblem: '',
  observation: '',
  history: '',
  relations: '',
  tests: [],
  functional: [],
  corePattern: '',
  riskLevel: '',
  riskMemo: '',
  crisisPhone: '',
  guardianContacted: false,
  goals: [],
  modulePlan: {},
  hierarchy: [1, 2, 3].map((step) => ({ step: step as 1 | 2 | 3, situation: '', anxiety: null })),
  supervisionAsk: '',
  supervisionFeedback: '',
});

/** 예전 버전(보고서 칸 없음)이나 일부만 있는 보고서를 빈 칸으로 채워 읽는다 */
export const normalizeReport = (r?: Partial<CaseReport>): CaseReport => {
  const base = emptyReport();
  const merged = { ...base, ...(r ?? {}) };
  return { ...merged, hierarchy: base.hierarchy.map((h) => r?.hierarchy?.find((x) => x.step === h.step) ?? h) };
};

/* ---------- 날짜 도우미 ---------- */
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const md = (t: number | string) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const ymd = (t: number | string) => {
  const d = new Date(t);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};
const clip = (s: string, n: number) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t;
};
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const within = (db: DB, studentId: string, days: number, now: number): CheckIn[] =>
  checkInsOf(db, studentId).filter((c) => now - new Date(c.timestamp).getTime() <= days * DAY);

/* ---------- 1. 기본 정보 ---------- */

/** 상담 기간: 첫 회기(가입·동의 시각)부터 지금까지 */
export function counselingPeriod(db: DB, student: Student, now = Date.now()) {
  const consent = db.consents.find((c) => c.studentId === student.id)?.agreedAt;
  const start = consent ?? student.joinedAt;
  const weeks = Math.max(1, Math.round((now - new Date(start).getTime()) / (7 * DAY)));
  return `${ymd(start)} ~ ${ymd(now)} (약 ${weeks}주)`;
}

/* ---------- 2. 임상 자료 ---------- */

/** 현재 문제 앱 근거: 최근 4주 체크인 횟수 · 주별 평균 강도 · 사분면 분포 · 상위 감정 단어 5개 */
export function clinicalEvidence(db: DB, student: Student, now = Date.now()): Evidence[] {
  const list = within(db, student.id, CLINICAL_DAYS, now);
  const range = `${md(now - (CLINICAL_DAYS - 1) * DAY)}~${md(now)}`;
  const out: Evidence[] = [{ id: 'count', group: '체크인 횟수', text: `최근 4주(${range}) 감정 기록 ${list.length}개.` }];
  if (list.length === 0) return out;
  const weeks = [3, 2, 1, 0]
    .map((ago) => {
      const w = checkInsInWeek(db, student.id, ago, now);
      return w.length ? `${ago === 0 ? '이번 주' : `${ago}주 전`} ${round1(avg(w.map((c) => c.intensity)))}` : null;
    })
    .filter((x): x is string => Boolean(x));
  if (weeks.length) out.push({ id: 'trend', group: '평균 강도 추이', text: `주별 평균 강도(0~10): ${weeks.join(' → ')}.` });
  const dist = quadrantDistribution(list)
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((d) => `${QUADRANTS[d.quadrant].label} ${d.pct}%`);
  out.push({ id: 'quad', group: '감정 사분면 분포', text: `최근 4주 사분면 분포: ${dist.join(', ')}.` });
  out.push({ id: 'words', group: '상위 감정 단어', text: `최근 4주 상위 감정 단어: ${topWords(list, 5).map((w) => `${w.word} ${w.count}회`).join(', ')}.` });
  return out;
}

/** 사전·사후 정서조절 척도 (DERS) 총점 */
export function assessmentScores(db: DB, studentId: string) {
  const find = (t: '사전' | '사후') => db.assessments.filter((a) => a.studentId === studentId && a.timing === t).sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
  const pre = find('사전');
  const post = find('사후');
  return {
    pre: pre ? { score: totalScore(pre.scores), at: pre.takenAt } : null,
    post: post ? { score: totalScore(post.scores), at: post.takenAt } : null,
    max: TOTAL_MAX,
  };
}

/* ---------- 3. UP-A 기능분석 ---------- */

export type FunctionalCol = Exclude<keyof FunctionalRow, 'id'>;

export const FUNCTIONAL_COLS: { key: FunctionalCol; phase: 'Before' | 'During' | 'After'; label: string; placeholder: string }[] = [
  { key: 'before', phase: 'Before', label: '촉발 상황', placeholder: '예: 수업 중 또래 앞에서 지적받음' },
  { key: 'thought', phase: 'During', label: '생각', placeholder: '예: 나만 찍혔다' },
  { key: 'body', phase: 'During', label: '몸', placeholder: '예: 가슴 답답' },
  { key: 'behavior', phase: 'During', label: '행동', placeholder: '예: 고개 숙이고 침묵' },
  { key: 'shortTerm', phase: 'After', label: '단기 결과', placeholder: '예: 그 순간 안도' },
  { key: 'longTerm', phase: 'After', label: '장기 결과', placeholder: '예: 다음 수업 불안' },
];

function records(p: MissionProgress | undefined) {
  if (!p || p.status !== '완료') return [];
  return [{ at: p.completedAt ?? '', reflection: p.reflection, moodBefore: p.moodBefore, moodAfter: p.moodAfter }, ...(p.repeats ?? [])];
}

/** 같은 감정 단어가 한 주에 2번 이상 = 그 주의 별자리. 최근 6주 중 반복된 주 수 */
function repeatedConstellations(db: DB, studentId: string, now: number) {
  const weeks = 6;
  const counts = new Map<string, number>();
  let active = 0;
  for (let ago = 0; ago < weeks; ago++) {
    const list = checkInsInWeek(db, studentId, ago, now);
    if (list.length) active++;
    const per = new Map<string, number>();
    list.forEach((c) => per.set(c.emotionWord, (per.get(c.emotionWord) ?? 0) + 1));
    per.forEach((n, w) => n >= 2 && counts.set(w, (counts.get(w) ?? 0) + 1));
  }
  return { active, list: [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]) };
}

/** 기능분석 칸마다 "앱 기록에서 가져오기" 후보 */
export function functionalEvidence(db: DB, student: Student, now = Date.now()): Record<FunctionalCol, Evidence[]> {
  const id = student.id;
  const recent = within(db, id, CLINICAL_DAYS, now);
  const highs = recent.filter((c) => c.intensity >= 7).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const before: Evidence[] = [];
  const peak = topTimeBucket(highs);
  if (peak) before.push({ id: 'time', group: '시간대 패턴', text: `최근 4주 강도 7 이상 ${highs.length}회 중 ${peak.count}회가 ${peak.name}.` });
  highs
    .filter((c) => c.situation.trim())
    .slice(0, 6)
    .forEach((c) =>
      before.push({ id: `h-${c.id}`, group: '강도 7 이상 상황 메모', text: `${md(c.timestamp)}(${WEEKDAY[new Date(c.timestamp).getDay()]}) "${clip(c.situation, 30)}" → ${c.emotionWord} ${c.intensity}점` }),
    );

  // 생각: 생각 함정 찾기(내 생각에서 찾은 함정) · 해석 검증 기록
  const thought: Evidence[] = [];
  records(progressOf(db, id, 'p4-practice')).forEach((r, i) =>
    (r.reflection ?? '')
      .split('\n')
      .filter((l) => l.startsWith('내 생각에서'))
      .forEach((l, j) => thought.push({ id: `trap-${i}-${j}`, group: '생각 함정 찾기', text: `${md(r.at)} ${l.replace(/^내 생각에서:\s*/, '')}` })),
  );
  records(progressOf(db, id, 'p4-real')).forEach((r, i) => {
    if (r.reflection) thought.push({ id: `verify-${i}`, group: '해석 검증', text: `해석 검증(${md(r.at)}): "${clip(r.reflection, 50)}"` });
  });

  // 몸: 체크인 몸 위치 상위 2개
  const body: Evidence[] = [];
  const withBody = recent.filter((c) => c.bodyLocation);
  if (withBody.length) {
    const m = new Map<string, number>();
    withBody.forEach((c) => m.set(c.bodyLocation!, (m.get(c.bodyLocation!) ?? 0) + 1));
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    body.push({ id: 'body', group: '몸 위치 상위 2개', text: `최근 4주 몸 위치: ${top.map(([p, n]) => `${p} ${n}회`).join(', ')} (몸을 고른 기록 ${withBody.length}개 중).` });
    const highBody = highs.filter((c) => c.bodyLocation);
    if (highBody.length) {
      const hm = new Map<string, number>();
      highBody.forEach((c) => hm.set(c.bodyLocation!, (hm.get(c.bodyLocation!) ?? 0) + 1));
      const [p, n] = [...hm.entries()].sort((a, b) => b[1] - a[1])[0];
      body.push({ id: 'body-high', group: '몸 위치 상위 2개', text: `강도 7 이상일 때 가장 많이 고른 곳: ${p} ${n}회.` });
    }
  }

  // 행동 · 단기 결과: 도망 포착 / 반대로 한 걸음
  const behavior: Evidence[] = [];
  const shortTerm: Evidence[] = [];
  records(progressOf(db, id, 'p2-real')).forEach((r, i) => {
    if (!r.reflection) return;
    behavior.push({ id: `esc-${i}`, group: '도망 포착 (무엇을 피했는지)', text: `도망 포착(${md(r.at)}): "${clip(r.reflection, 60)}"` });
    shortTerm.push({ id: `esc-after-${i}`, group: '도망 포착 (그 뒤 어땠는지)', text: `도망 포착(${md(r.at)}): "${clip(r.reflection, 60)}"` });
  });
  records(progressOf(db, id, 'p2-opposite')).forEach((r, i) => {
    const mood = r.moodBefore !== undefined && r.moodAfter !== undefined ? ` 기분 ${r.moodBefore} → ${r.moodAfter}` : '';
    shortTerm.push({ id: `opp-${i}`, group: '반대로 한 걸음 전후 기분', text: `반대로 한 걸음(${md(r.at)}):${mood}${r.reflection ? ` · "${clip(r.reflection, 36)}"` : ''}` });
  });

  // 장기 결과: 같은 감정 별자리가 반복된 주 수
  const longTerm: Evidence[] = [];
  const rep = repeatedConstellations(db, id, now);
  rep.list.slice(0, 3).forEach(([w, n]) => longTerm.push({ id: `rep-${w}`, group: '반복된 감정 별자리', text: `"${w}" 별자리가 기록한 ${rep.active}주 중 ${n}주 반복.` }));

  return { before, thought, body, behavior, shortTerm, longTerm };
}

/* ---------- 4. 위기 평가 ---------- */

export function crisisHistory(db: DB, studentId: string) {
  return db.crisisAlerts
    .filter((a) => a.studentId === studentId)
    .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt))
    .map((a) => ({
      id: a.id,
      date: ymd(a.detectedAt),
      summary: `${a.kind} · ${clip(a.detail, 40)}`,
      action: a.status === '새 신호' ? '아직 조치 안 함' : `${a.status}${a.memo ? ` (${clip(a.memo, 30)})` : ''}`,
    }));
}

/* ---------- 5. 상담 목표 측정 지표 ---------- */

export function metricValue(db: DB, student: Student, metric: GoalMetric, now = Date.now()): string {
  switch (metric) {
    case '사전-사후 척도': {
      const s = assessmentScores(db, student.id);
      if (!s.pre) return '사전 검사 없음';
      return `DERS 사전 ${s.pre.score}점${s.post ? ` → 사후 ${s.post.score}점` : ' (사후 검사 전)'} / ${s.max}점 · 낮을수록 좋음`;
    }
    case '도전 미션 단계': {
      const list = challengesOf(db, student.id);
      const doneSteps = list.filter((c) => c.status === '완료').map((c) => c.step);
      return list.length ? `완료한 가장 높은 단계 ${doneSteps.length ? Math.max(...doneSteps) : 0}단계 · 완료 ${doneSteps.length}개 / 보낸 도전 ${list.length}개` : '보낸 도전 없음';
    }
    case '별똥별 반감 시간': {
      const h = meteorHalfLife(db, student.id, now);
      return h.avgMinutes === null ? '최근 2주 기록 없음' : `최근 2주 평균 ${round1(h.avgMinutes)}분 (반으로 줄어든 별똥별 ${h.reached}/${h.total}개)`;
    }
    case '정서 세분화 비율': {
      const t = granularityTrend(db, student.id, now).filter((w) => w.ratio !== null);
      if (!t.length) return '기록 없음';
      const first = t[0];
      const last = t[t.length - 1];
      const fine = (r: number) => 100 - r;
      return `세부 감정 단어를 고른 비율 ${first.label} ${fine(first.ratio!)}% → ${last.label} ${fine(last.ratio!)}%`;
    }
  }
}

/* ---------- 6. 상담 전략 ---------- */

/** 8회기 정거장 표 */
export function moduleRows(db: DB, student: Student) {
  return Array.from({ length: TOTAL_SESSIONS }, (_, i) => {
    const session = i + 1;
    const st = stationOfSession(session);
    const note = db.sessionNotes.some((n) => n.studentId === student.id && n.session === session);
    return { session, station: st.name, module: st.upaModule, theme: st.theme, hasNote: note, current: session === student.currentSession };
  });
}
export const STATION_COUNT = STATIONS.length;

/** 다가가기 위계 단계별 실제 결과 (도전 미션 기록 자동 연결) */
export function hierarchyResults(db: DB, studentId: string, step: 1 | 2 | 3) {
  return challengesOf(db, studentId)
    .filter((c) => c.step === step)
    .reverse()
    .map((c) => ({
      id: c.id,
      text:
        c.status === '완료'
          ? `"${clip(c.title, 22)}" 완료 · 마음 점수 예상 ${c.predicted ?? '-'} → 실제 ${c.actual ?? '-'}`
          : `"${clip(c.title, 22)}" ${c.status}`,
    }));
}

/* ---------- 버전 비교 · 인쇄용 평평한 목록 ---------- */

export interface ReportEntry {
  key: string;
  section: string;
  label: string;
  text: string;
}

export const SECTIONS = [
  { id: 'basic', title: '1. 기본 정보' },
  { id: 'clinical', title: '2. 임상 자료' },
  { id: 'understanding', title: '3. 사례에 대한 이해 (UP-A 기능분석)' },
  { id: 'risk', title: '4. 위기 평가' },
  { id: 'goals', title: '5. 상담 목표' },
  { id: 'strategy', title: '6. 상담 전략' },
  { id: 'supervision', title: '7. 수퍼비전' },
] as const;

/** 상담사가 쓴 칸을 순서대로 펼친다 (자동 근거는 빼고, 쓴 내용만) */
export function reportEntries(fields: Record<FormulationKey, string>, r: CaseReport): ReportEntry[] {
  const s = SECTIONS.map((x) => x.title);
  const e: ReportEntry[] = [
    { key: 'grade', section: s[0], label: '학년', text: r.grade },
    { key: 'referral', section: s[0], label: '상담 경위', text: [r.referral, r.referralMemo].filter(Boolean).join(' · ') },
    { key: 'complaintWords', section: s[0], label: '주호소 (학생의 말 그대로)', text: r.complaintWords },
    { key: 'complaintSummary', section: s[0], label: '주호소 (상담자 정리)', text: r.complaintSummary },
    { key: 'currentProblem', section: s[1], label: '현재 문제', text: r.currentProblem },
    { key: 'observation', section: s[1], label: '회기 중 관찰', text: r.observation },
    { key: 'history', section: s[1], label: '문제 발달사', text: r.history },
    { key: 'relations', section: s[1], label: '가족·학교·또래 관계', text: r.relations },
    { key: 'tests', section: s[1], label: '기타 심리검사', text: r.tests.map((t) => `${t.name}: ${t.result}`).join('\n') },
    ...r.functional.map((row, i) => ({
      key: `fn-${i}`,
      section: s[2],
      label: `기능분석 ${i + 1}`,
      text: FUNCTIONAL_COLS.map((c) => `${c.phase}·${c.label}: ${row[c.key] || '-'}`).join('\n'),
    })),
    { key: 'corePattern', section: s[2], label: '핵심 패턴', text: r.corePattern },
    ...(Object.keys(FORMULATION_LABELS) as FormulationKey[]).map((k) => ({ key: `p-${k}`, section: s[2], label: `5P · ${FORMULATION_LABELS[k].label}`, text: fields[k] })),
    { key: 'riskLevel', section: s[3], label: '상담사 판단 위기 수준', text: r.riskLevel },
    { key: 'riskMemo', section: s[3], label: '판단 근거', text: r.riskMemo },
    { key: 'safety', section: s[3], label: '안전 계획', text: [r.crisisPhone && `위기 시 연락처: ${r.crisisPhone}`, `보호자 연락: ${r.guardianContacted ? '함' : '안 함'}`].filter(Boolean).join(' · ') },
    ...r.goals.map((g, i) => ({
      key: `goal-${i}`,
      section: s[4],
      label: `${g.kind} 목표`,
      text: `${g.text}${g.agreed ? ' (학생과 합의함)' : ''}${g.metric ? ` · 지표: ${g.metric}` : ''}`,
    })),
    {
      key: 'modulePlan',
      section: s[5],
      label: 'UP-A 모듈 계획',
      text: Object.entries(r.modulePlan)
        .filter(([, v]) => v.plan.trim() || v.done)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([n, v]) => `${n}회기 ${stationOfSession(Number(n)).name}${v.done ? ' [진행함]' : ''}: ${v.plan || '-'}`)
        .join('\n'),
    },
    {
      key: 'hierarchy',
      section: s[5],
      label: '다가가기 위계',
      text: r.hierarchy
        .filter((h) => h.situation.trim())
        .map((h) => `${h.step}단계: ${h.situation}${h.anxiety !== null ? ` (예상 불안 ${h.anxiety})` : ''}`)
        .join('\n'),
    },
    { key: 'supervisionAsk', section: s[6], label: '도움받고 싶은 점', text: r.supervisionAsk },
    { key: 'supervisionFeedback', section: s[6], label: '수퍼비전 피드백', text: r.supervisionFeedback },
  ];
  return e;
}
