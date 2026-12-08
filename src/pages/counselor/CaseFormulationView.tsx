import { Fragment, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Columns2, CornerDownLeft, Pencil, Plus, Printer, Save, Trash2, X } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { FORMULATION_LABELS } from '../../data/records';
import { caseEvidence, type Evidence } from '../../lib/caseEvidence';
import {
  FUNCTIONAL_COLS,
  SECTIONS,
  assessmentScores,
  clinicalEvidence,
  counselingPeriod,
  crisisHistory,
  functionalEvidence,
  hierarchyResults,
  metricValue,
  moduleRows,
  normalizeReport,
  reportEntries,
  type FunctionalCol,
} from '../../lib/caseReport';
import { newId } from '../../lib/auth';
import { formatDate } from '../../lib/dates';
import {
  FORMULATION_KEYS,
  GOAL_METRICS,
  REFERRAL_ROUTES,
  RISK_LEVELS,
  type CaseFormulation,
  type CaseGoal,
  type CaseReport,
  type FormulationKey,
  type GoalMetric,
  type Student,
} from '../../types';
import PrintSheet, { PrintSection } from './PrintSheet';

type Fields = Record<FormulationKey, string>;
const EMPTY: Fields = { presenting: '', predisposing: '', precipitating: '', perpetuating: '', protective: '', plan: '' };

const INPUT = 'w-full rounded-lg border border-obs-line bg-white px-3 py-2 text-sm text-obs-text outline-none focus:border-obs-accent';
const append = (cur: string, text: string) => (cur.trim() ? `${cur.replace(/\s+$/, '')}\n· ${text}` : `· ${text}`);

/* ---------------- 작은 부품 ---------------- */

/** 앱이 자동으로 채운 사실 (상담사가 고치지 않는 칸) */
function Auto({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-obs-bg px-3 py-2 text-sm">
      <p className="text-[11px] font-medium text-obs-sub">
        {label} <span className="ml-1 rounded bg-white px-1 py-px text-[10px] text-obs-sub">자동</span>
      </p>
      <div className="mt-0.5 text-obs-text">{children}</div>
    </div>
  );
}

function Field({ id, label, hint, value, onChange, rows = 3, placeholder }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
        {hint && <span className="ml-1.5 text-xs font-normal text-obs-sub">{hint}</span>}
      </label>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`mt-1 ${INPUT} leading-relaxed`} />
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section id={`cf-${id}`} aria-labelledby={`cf-${id}-title`} className="scroll-mt-6 rounded-2xl border border-obs-line bg-obs-card p-6">
      <h2 id={`cf-${id}-title`} className="font-sans text-lg font-semibold">
        {title}
      </h2>
      {hint && <p className="mt-0.5 text-sm text-obs-sub">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** "앱 기록 근거" 목록 + 가져오기 */
function EvidencePanel({ items, current, onTake, empty = '아직 관련 기록이 없어요.' }: { items: Evidence[]; current: string; onTake: (text: string) => void; empty?: string }) {
  const groups = items.reduce<Record<string, Evidence[]>>((acc, e) => {
    (acc[e.group] ??= []).push(e);
    return acc;
  }, {});
  return (
    <div className="rounded-xl border border-obs-line bg-obs-bg p-3">
      <p className="text-xs font-semibold text-obs-sub">앱 기록 근거</p>
      {items.length === 0 ? (
        <p className="mt-1.5 text-xs text-obs-sub">{empty}</p>
      ) : (
        <div className="mt-1.5 space-y-2.5">
          {Object.entries(groups).map(([group, list]) => (
            <div key={group}>
              <p className="text-[11px] font-medium text-obs-sub">{group}</p>
              <ul className="mt-1 space-y-1">
                {list.map((e) => {
                  const taken = current.includes(e.text);
                  return (
                    <li key={e.id} className="flex items-start gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs leading-relaxed text-obs-text">
                      <span className="min-w-0 flex-1">{e.text}</span>
                      <button
                        type="button"
                        onClick={() => onTake(e.text)}
                        disabled={taken}
                        aria-label={`가져오기: ${e.text}`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-obs-accent/40 px-1.5 py-0.5 text-[11px] font-medium text-obs-accent hover:bg-[#EEF0FA] disabled:border-obs-line disabled:text-obs-sub"
                      >
                        {taken ? (
                          '가져옴'
                        ) : (
                          <>
                            <CornerDownLeft aria-hidden="true" className="h-3 w-3" />
                            가져오기
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- 버전 비교 ---------------- */

function CompareView({ versions }: { versions: CaseFormulation[] }) {
  const [leftId, setLeftId] = useState(versions[versions.length - 2]?.id ?? '');
  const [rightId, setRightId] = useState(versions[versions.length - 1]?.id ?? '');
  const left = versions.find((v) => v.id === leftId);
  const right = versions.find((v) => v.id === rightId);
  const label = (v: CaseFormulation) => `${v.session}회기 버전 · ${formatDate(v.savedAt)}`;

  if (versions.length < 2) return <p className="rounded-2xl border border-obs-line bg-obs-card p-6 text-obs-sub">비교하려면 저장된 버전이 2개 이상 있어야 해요.</p>;

  const entries = (v?: CaseFormulation) => (v ? reportEntries(v.fields, normalizeReport(v.report)) : []);
  const a = entries(left);
  const b = entries(right);
  const keys = [...new Map([...a, ...b].map((e) => [e.key, e])).values()].sort(
    (x, y) => SECTIONS.findIndex((s) => s.title === x.section) - SECTIONS.findIndex((s) => s.title === y.section),
  );
  const shown = keys.filter((k) => (a.find((e) => e.key === k.key)?.text ?? '').trim() || (b.find((e) => e.key === k.key)?.text ?? '').trim());
  const changedCount = shown.filter((k) => (a.find((e) => e.key === k.key)?.text ?? '').trim() !== (b.find((e) => e.key === k.key)?.text ?? '').trim()).length;

  const picker = (value: string, onChange: (v: string) => void, name: string) => (
    <label className="text-sm">
      <span className="sr-only">{name}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-obs-line bg-white px-2 py-1.5 font-medium">
        {versions.map((v) => (
          <option key={v.id} value={v.id}>
            {label(v)}
          </option>
        ))}
      </select>
    </label>
  );

  let lastSection = '';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <p className="pt-2 text-sm text-obs-sub">바뀐 칸 {changedCount}개</p>
        {picker(leftId, setLeftId, '왼쪽 버전')}
        {picker(rightId, setRightId, '오른쪽 버전')}
      </div>
      {shown.map((k) => {
        const ta = a.find((e) => e.key === k.key)?.text ?? '';
        const tb = b.find((e) => e.key === k.key)?.text ?? '';
        const changed = ta.trim() !== tb.trim();
        const head = k.section !== lastSection;
        lastSection = k.section;
        return (
          <Fragment key={k.key}>
            {head && <h3 className="pt-3 font-sans text-sm font-semibold text-obs-accent">{k.section}</h3>}
            <div className="grid grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <p className="pt-3 text-sm font-semibold">
                {k.label}
                {changed && <span className="mt-1 block w-fit rounded-full bg-[#FEF0C7] px-2 py-0.5 text-[11px] font-medium text-[#7A2E0E]">바뀜</span>}
              </p>
              {[ta, tb].map((t, i) => (
                <p key={i} className={`whitespace-pre-wrap rounded-xl border p-3 text-sm leading-relaxed ${changed && i === 1 ? 'border-[#F5C26B] bg-[#FFFBEB]' : 'border-obs-line bg-obs-card'}`}>
                  {t.trim() || <span className="text-obs-sub">(비어 있음)</span>}
                </p>
              ))}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/* ---------------- 본문 ---------------- */

/**
 * 사례개념화 (사례보고서 양식): 국내 사례회의 일지·사례보고서 공통 구조 + UP-A 기능분석.
 * 앱은 기록에서 계산한 사실만 보여주고(자동·가져오기), 해석은 상담사가 쓴다. AI로 문장을 만들지 않는다.
 * 학생마다 회기 번호 기준으로 버전이 쌓인다.
 */
export default function CaseFormulationView({ student }: { student: Student }) {
  const { db, updateDb } = useApp();
  const account = useCurrentAccount()!;
  const uid = useId();
  const versions = db.caseFormulations.filter((f) => f.studentId === student.id).sort((a, b) => a.session - b.session);
  const latest = versions[versions.length - 1];

  const evidence5p = useMemo(() => caseEvidence(db, student), [db, student]);
  const clinical = useMemo(() => clinicalEvidence(db, student), [db, student]);
  const fnEvidence = useMemo(() => functionalEvidence(db, student), [db, student]);
  const scores = useMemo(() => assessmentScores(db, student.id), [db, student.id]);
  const crises = useMemo(() => crisisHistory(db, student.id), [db, student.id]);
  const modules = useMemo(() => moduleRows(db, student), [db, student]);
  const contacts = db.trustedContacts.filter((c) => c.studentId === student.id);

  const [fields, setFields] = useState<Fields>(latest?.fields ?? EMPTY);
  const [report, setReport] = useState<CaseReport>(normalizeReport(latest?.report));
  const [mode, setMode] = useState<'edit' | 'compare'>('edit');
  const [message, setMessage] = useState('');
  const [pick, setPick] = useState<{ row: number; col: FunctionalCol } | null>(null);
  const [open5p, setOpen5p] = useState(false);
  useEffect(() => {
    setFields(latest?.fields ?? EMPTY);
    setReport(normalizeReport(latest?.report));
    setMode('edit');
    setMessage('');
    // 학생을 바꿀 때만 다시 불러온다 (저장할 때마다 덮어쓰지 않게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);

  const set = <K extends keyof CaseReport>(k: K, v: CaseReport[K]) => setReport((r) => ({ ...r, [k]: v }));
  const dirty = JSON.stringify({ fields, report }) !== JSON.stringify({ fields: latest?.fields ?? EMPTY, report: normalizeReport(latest?.report) });
  const target = student.currentSession;
  const overwrite = versions.some((v) => v.session === target);

  const save = () => {
    const now = new Date().toISOString();
    updateDb((d) => {
      const prev = d.caseFormulations.find((v) => v.studentId === student.id && v.session === target);
      const next: CaseFormulation = { id: prev?.id ?? newId('cf'), studentId: student.id, counselorId: account.id, session: target, savedAt: now, fields, report };
      return { ...d, caseFormulations: prev ? d.caseFormulations.map((v) => (v.id === prev.id ? next : v)) : [...d.caseFormulations, next] };
    });
    setMessage(overwrite ? `${target}회기 버전을 고쳐 저장했어요.` : `${target}회기 버전으로 새로 저장했어요.`);
  };

  /* 기능분석 */
  const setCell = (row: number, col: FunctionalCol, v: string) => set('functional', report.functional.map((r, i) => (i === row ? { ...r, [col]: v } : r)));
  const addRow = () => set('functional', [...report.functional, { id: newId('fn'), before: '', thought: '', body: '', behavior: '', shortTerm: '', longTerm: '' }]);

  /* 목표 */
  const goalsOf = (kind: CaseGoal['kind']) => report.goals.filter((g) => g.kind === kind);
  const setGoal = (id: string, patch: Partial<CaseGoal>) => set('goals', report.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const GOAL_LIMIT = { 최종: 2, 과정: 4 } as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-obs-line bg-obs-card px-5 py-3.5">
        <p className="text-sm">
          <span className="font-semibold">저장된 버전</span>{' '}
          {versions.length === 0 ? (
            <span className="text-obs-sub">아직 없음</span>
          ) : (
            versions.map((v) => (
              <span key={v.id} className="ml-1.5 inline-block rounded-full bg-obs-bg px-2.5 py-0.5 text-xs text-obs-text">
                {v.session}회기 · {formatDate(v.savedAt)}
              </span>
            ))
          )}
        </p>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            aria-pressed={mode === 'compare'}
            onClick={() => setMode(mode === 'edit' ? 'compare' : 'edit')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-obs-line px-3.5 py-2 text-sm hover:bg-obs-bg"
          >
            {mode === 'edit' ? <Columns2 aria-hidden="true" className="h-4 w-4" /> : <Pencil aria-hidden="true" className="h-4 w-4" />}
            {mode === 'edit' ? '이전 버전과 비교' : '작성으로 돌아가기'}
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-obs-line px-3.5 py-2 text-sm hover:bg-obs-bg">
            <Printer aria-hidden="true" className="h-4 w-4" />
            사례보고서 형식으로 인쇄
          </button>
        </div>
      </div>

      {mode === 'compare' ? (
        <CompareView versions={versions} />
      ) : (
        <div className="grid grid-cols-[11rem_minmax(0,1fr)] items-start gap-5">
          {/* 왼쪽 목차 */}
          <nav aria-label="사례개념화 목차" className="sticky top-6 rounded-2xl border border-obs-line bg-obs-card p-2">
            <ol className="space-y-0.5">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#cf-${s.id}`} className="block rounded-lg px-3 py-2 text-sm text-obs-sub hover:bg-obs-bg hover:text-obs-text">
                    {s.title.replace(' (UP-A 기능분석)', '')}
                  </a>
                </li>
              ))}
            </ol>
            <p className="mt-2 border-t border-obs-line px-3 pt-2 text-[11px] leading-relaxed text-obs-sub">"자동"과 "앱 기록 근거"는 기록에서 계산한 사실이에요. 해석은 선생님이 써요.</p>
          </nav>

          <div className="min-w-0 space-y-5">
            {/* 1. 기본 정보 */}
            <Section id="basic" title={SECTIONS[0].title}>
              <div className="grid grid-cols-4 gap-3">
                <Auto label="내담자 (별명)">{student.name}</Auto>
                <div>
                  <label htmlFor={`${uid}-grade`} className="block text-[11px] font-medium text-obs-sub">
                    학년 (선택)
                  </label>
                  <input id={`${uid}-grade`} value={report.grade} onChange={(e) => set('grade', e.target.value)} placeholder="예: 중2" className={`mt-0.5 ${INPUT}`} />
                </div>
                <Auto label="상담 기간">{counselingPeriod(db, student)}</Auto>
                <Auto label="현재 회기">{student.currentSession}회기 / 8회기</Auto>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">상담 경위</legend>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {REFERRAL_ROUTES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={report.referral === r}
                      onClick={() => set('referral', report.referral === r ? '' : r)}
                      className={`rounded-full border px-3 py-1 text-sm ${report.referral === r ? 'border-obs-accent bg-obs-accent text-white' : 'border-obs-line bg-white hover:bg-obs-bg'}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <label htmlFor={`${uid}-ref`} className="sr-only">
                  상담 경위 메모
                </label>
                <input id={`${uid}-ref`} value={report.referralMemo} onChange={(e) => set('referralMemo', e.target.value)} placeholder="메모: 누가, 어떤 이유로 연결했는지" className={`mt-2 ${INPUT}`} />
              </fieldset>
              <div className="grid grid-cols-2 gap-4">
                <Field id={`${uid}-cw`} label="주호소 · 학생의 말 그대로" value={report.complaintWords} onChange={(v) => set('complaintWords', v)} placeholder={'예: "애들이 저만 무시해요. 말해 봤자 소용없어요."'} />
                <Field id={`${uid}-cs`} label="주호소 · 상담자 정리" value={report.complaintSummary} onChange={(v) => set('complaintSummary', v)} />
              </div>
            </Section>

            {/* 2. 임상 자료 */}
            <Section id="clinical" title={SECTIONS[1].title}>
              <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4">
                <Field id={`${uid}-cur`} label="현재 문제" rows={7} value={report.currentProblem} onChange={(v) => set('currentProblem', v)} />
                <EvidencePanel items={clinical} current={report.currentProblem} onTake={(t) => set('currentProblem', append(report.currentProblem, t))} />
              </div>
              <Field id={`${uid}-obs`} label="회기 중 관찰" hint="태도 · 정서 표현 · 상담 관계 (상담사만 작성)" value={report.observation} onChange={(v) => set('observation', v)} />
              <div className="grid grid-cols-2 gap-4">
                <Field id={`${uid}-his`} label="문제 발달사" hint="상담사만 작성" value={report.history} onChange={(v) => set('history', v)} />
                <Field id={`${uid}-rel`} label="가족·학교·또래 관계" hint="상담사만 작성" value={report.relations} onChange={(v) => set('relations', v)} />
              </div>
              <div>
                <p className="text-sm font-semibold">심리검사</p>
                <table className="mt-1.5 w-full text-sm">
                  <thead>
                    <tr className="border-b border-obs-line text-left text-xs text-obs-sub">
                      <th className="w-[40%] py-1.5 font-medium">검사명</th>
                      <th className="py-1.5 font-medium">결과</th>
                      <th className="w-10" aria-label="지우기" />
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-obs-line">
                      <td className="py-2">
                        정서조절곤란 척도(DERS) <span className="ml-1 rounded bg-obs-bg px-1 py-px text-[10px] text-obs-sub">자동</span>
                      </td>
                      <td className="py-2">
                        {scores.pre ? `사전 ${scores.pre.score}점 (${formatDate(scores.pre.at)})` : '사전 검사 없음'}
                        {scores.post ? ` → 사후 ${scores.post.score}점 (${formatDate(scores.post.at)})` : ' · 사후 검사 전'} / {scores.max}점, 높을수록 어려움이 큼
                      </td>
                      <td />
                    </tr>
                    {report.tests.map((t, i) => (
                      <tr key={t.id} className="border-b border-obs-line">
                        <td className="py-1.5 pr-2">
                          <input aria-label={`검사 ${i + 1} 이름`} value={t.name} onChange={(e) => set('tests', report.tests.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)))} className={INPUT} placeholder="예: K-CDI" />
                        </td>
                        <td className="py-1.5">
                          <input aria-label={`검사 ${i + 1} 결과`} value={t.result} onChange={(e) => set('tests', report.tests.map((x) => (x.id === t.id ? { ...x, result: e.target.value } : x)))} className={INPUT} placeholder="점수와 해석" />
                        </td>
                        <td className="text-center">
                          <button type="button" aria-label={`검사 ${i + 1} 지우기`} onClick={() => set('tests', report.tests.filter((x) => x.id !== t.id))} className="rounded p-1.5 text-obs-sub hover:text-[#B42318]">
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" onClick={() => set('tests', [...report.tests, { id: newId('ts'), name: '', result: '' }])} className="mt-2 inline-flex items-center gap-1 text-sm text-obs-accent hover:underline">
                  <Plus aria-hidden="true" className="h-4 w-4" /> 검사 추가
                </button>
              </div>
            </Section>

            {/* 3. 사례에 대한 이해: UP-A 기능분석 */}
            <Section id="understanding" title={SECTIONS[2].title} hint="행 하나 = 반복되는 회피 장면 하나. 칸마다 앱 기록에서 사실을 가져올 수 있어요.">
              {report.functional.length === 0 ? (
                <p className="rounded-xl border border-dashed border-obs-line p-4 text-sm text-obs-sub">아직 장면이 없어요. 아래 "장면 추가"로 반복되는 회피 장면을 한 줄씩 적어 주세요.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-sm">
                    <thead>
                      <tr className="text-xs">
                        <th className="w-8" />
                        <th className="rounded-tl-lg bg-[#EEF0FA] py-1.5 font-semibold text-obs-accent">Before</th>
                        <th colSpan={3} className="bg-[#F4EEFB] py-1.5 font-semibold text-[#6941C6]">
                          During
                        </th>
                        <th colSpan={2} className="rounded-tr-lg bg-[#EAF6EF] py-1.5 font-semibold text-[#067647]">
                          After
                        </th>
                        <th className="w-8" />
                      </tr>
                      <tr className="text-[11px] text-obs-sub">
                        <th />
                        {FUNCTIONAL_COLS.map((c) => (
                          <th key={c.key} className="px-1 py-1 font-medium">
                            {c.label}
                          </th>
                        ))}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {report.functional.map((row, ri) => (
                        <Fragment key={row.id}>
                          <tr className="align-top">
                            <td className="pt-2 text-center text-xs font-semibold text-obs-sub">{['①', '②', '③', '④', '⑤', '⑥'][ri] ?? ri + 1}</td>
                            {FUNCTIONAL_COLS.map((c) => {
                              const active = pick?.row === ri && pick.col === c.key;
                              return (
                                <td key={c.key} className="p-1">
                                  <textarea
                                    aria-label={`장면 ${ri + 1} ${c.phase} ${c.label}`}
                                    rows={3}
                                    value={row[c.key]}
                                    placeholder={ri === 0 ? c.placeholder : ''}
                                    onChange={(e) => setCell(ri, c.key, e.target.value)}
                                    className={`${INPUT} min-h-[84px] px-2 py-1.5 text-[13px] leading-snug ${active ? 'border-obs-accent' : ''}`}
                                  />
                                  <button
                                    type="button"
                                    aria-expanded={active}
                                    onClick={() => setPick(active ? null : { row: ri, col: c.key })}
                                    className={`mt-0.5 inline-flex items-center gap-0.5 rounded px-1 text-[11px] ${active ? 'font-semibold text-obs-accent' : 'text-obs-sub hover:text-obs-accent'}`}
                                  >
                                    <CornerDownLeft aria-hidden="true" className="h-3 w-3" />
                                    앱 기록에서 ({fnEvidence[c.key].length})
                                  </button>
                                </td>
                              );
                            })}
                            <td className="pt-2 text-center">
                              <button
                                type="button"
                                aria-label={`장면 ${ri + 1} 지우기`}
                                onClick={() => {
                                  set('functional', report.functional.filter((r) => r.id !== row.id));
                                  setPick(null);
                                }}
                                className="rounded p-1 text-obs-sub hover:text-[#B42318]"
                              >
                                <Trash2 aria-hidden="true" className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                          {pick?.row === ri && (
                            <tr>
                              <td />
                              <td colSpan={6} className="px-1 pb-3">
                                <div className="relative">
                                  <p className="mb-1 text-xs font-semibold text-obs-accent">
                                    장면 {ri + 1} · {FUNCTIONAL_COLS.find((c) => c.key === pick.col)!.phase}-{FUNCTIONAL_COLS.find((c) => c.key === pick.col)!.label}에 가져올 기록
                                  </p>
                                  <button type="button" aria-label="닫기" onClick={() => setPick(null)} className="absolute right-1 top-0 rounded p-0.5 text-obs-sub hover:text-obs-text">
                                    <X aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                  <EvidencePanel items={fnEvidence[pick.col]} current={row[pick.col]} onTake={(t) => setCell(ri, pick.col, append(row[pick.col], t))} />
                                </div>
                              </td>
                              <td />
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <button type="button" onClick={addRow} className="inline-flex items-center gap-1 rounded-xl border border-obs-line px-3 py-1.5 text-sm hover:bg-obs-bg">
                <Plus aria-hidden="true" className="h-4 w-4" /> 장면 추가
              </button>
              <div>
                <label htmlFor={`${uid}-core`} className="block text-sm font-semibold">
                  핵심 패턴 <span className="text-xs font-normal text-obs-sub">한 문장</span>
                </label>
                <input
                  id={`${uid}-core`}
                  value={report.corePattern}
                  onChange={(e) => set('corePattern', e.target.value)}
                  placeholder="또래 앞 지적 상황에서 억울함 → 침묵·회피 → 단기 안도 → 등교 불안 증가"
                  className={`mt-1 ${INPUT}`}
                />
              </div>

              {/* 5P 요약 (접어 둠) */}
              <div className="rounded-xl border border-obs-line">
                <button type="button" aria-expanded={open5p} onClick={() => setOpen5p((o) => !o)} className="flex w-full items-center justify-between px-4 py-3 text-left">
                  <span className="text-sm font-semibold">
                    5P 요약 <span className="font-normal text-obs-sub">호소 · 소인 · 촉발 · 유지 · 보호 요인 + 개입 계획</span>
                  </span>
                  <ChevronDown aria-hidden="true" className={`h-4 w-4 text-obs-sub transition-transform ${open5p ? 'rotate-180' : ''}`} />
                </button>
                {open5p && (
                  <div className="space-y-4 border-t border-obs-line p-4">
                    {FORMULATION_KEYS.map((k) => (
                      <div key={k} className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4">
                        <Field id={`${uid}-${k}`} label={FORMULATION_LABELS[k].label} hint={FORMULATION_LABELS[k].hint} rows={6} value={fields[k]} onChange={(v) => setFields((f) => ({ ...f, [k]: v }))} />
                        {k === 'predisposing' ? (
                          <div className="rounded-xl border border-dashed border-obs-line p-3 text-xs leading-relaxed text-obs-sub">이 칸은 앱 기록 근거가 없어요. 면담에서 알게 된 배경으로 선생님이 작성해요.</div>
                        ) : (
                          <EvidencePanel items={evidence5p[k]} current={fields[k]} onTake={(t) => setFields((f) => ({ ...f, [k]: append(f[k], t) }))} />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Section>

            {/* 4. 위기 평가 */}
            <Section id="risk" title={SECTIONS[3].title}>
              <div>
                <p className="text-sm font-semibold">
                  앱 위기 신호 이력 <span className="ml-1 rounded bg-obs-bg px-1 py-px text-[10px] font-normal text-obs-sub">자동</span>
                </p>
                {crises.length === 0 ? (
                  <p className="mt-1 rounded-lg bg-obs-bg px-3 py-2 text-sm text-obs-sub">기록된 위기 신호 없음.</p>
                ) : (
                  <table className="mt-1.5 w-full text-sm">
                    <thead>
                      <tr className="border-b border-obs-line text-left text-xs text-obs-sub">
                        <th className="w-28 py-1.5 font-medium">날짜</th>
                        <th className="py-1.5 font-medium">내용 요약</th>
                        <th className="w-48 py-1.5 font-medium">상담사 조치</th>
                      </tr>
                    </thead>
                    <tbody>
                      {crises.map((c) => (
                        <tr key={c.id} className="border-b border-obs-line">
                          <td className="py-1.5 tabular-nums">{c.date}</td>
                          <td className="py-1.5">{c.summary}</td>
                          <td className={`py-1.5 ${c.action === '아직 조치 안 함' ? 'font-medium text-[#B42318]' : ''}`}>{c.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">상담사 판단 · 위기 수준</legend>
                <div className="mt-1.5 flex gap-1.5">
                  {RISK_LEVELS.map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={report.riskLevel === l}
                      onClick={() => set('riskLevel', report.riskLevel === l ? '' : l)}
                      className={`rounded-full border px-4 py-1 text-sm ${
                        report.riskLevel === l ? (l === '높음' ? 'border-[#B42318] bg-[#B42318] text-white' : l === '중간' ? 'border-[#B54708] bg-[#B54708] text-white' : 'border-obs-accent bg-obs-accent text-white') : 'border-obs-line bg-white hover:bg-obs-bg'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Field id={`${uid}-riskmemo`} label="판단 근거" value={report.riskMemo} onChange={(v) => set('riskMemo', v)} rows={2} />
              <div>
                <p className="text-sm font-semibold">안전 계획</p>
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  <Auto label="등록된 연락할 사람">{contacts.length ? contacts.map((c) => `${c.name}(${c.relation})`).join(', ') : '없음'}</Auto>
                  <div>
                    <label htmlFor={`${uid}-phone`} className="block text-[11px] font-medium text-obs-sub">
                      위기 시 연락처
                    </label>
                    <input id={`${uid}-phone`} value={report.crisisPhone} onChange={(e) => set('crisisPhone', e.target.value)} placeholder="예: 1388 · 109 · 학교 상담실 내선" className={`mt-0.5 ${INPUT}`} />
                  </div>
                </div>
                <label className="mt-2 inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={report.guardianContacted} onChange={(e) => set('guardianContacted', e.target.checked)} className="h-4 w-4 accent-[#3E4BA8]" />
                  보호자에게 연락함
                </label>
              </div>
            </Section>

            {/* 5. 상담 목표 */}
            <Section id="goals" title={SECTIONS[4].title} hint="최종 목표 1~2개, 과정 목표 2~4개. 측정 지표를 고르면 지금 값이 자동으로 보여요.">
              {(['최종', '과정'] as const).map((kind) => {
                const list = goalsOf(kind);
                return (
                  <div key={kind}>
                    <p className="text-sm font-semibold">
                      {kind} 목표 <span className="font-normal text-obs-sub">({list.length}/{GOAL_LIMIT[kind]})</span>
                    </p>
                    <ul className="mt-1.5 space-y-2">
                      {list.map((g, i) => (
                        <li key={g.id} className="rounded-xl border border-obs-line bg-white p-3">
                          <div className="flex gap-2">
                            <input aria-label={`${kind} 목표 ${i + 1}`} value={g.text} onChange={(e) => setGoal(g.id, { text: e.target.value })} className={INPUT} placeholder={kind === '최종' ? '예: 화가 날 때 피하지 않고 말로 표현한다' : '예: 강도 7 이상일 때 친구별 시점 렌즈를 써 본다'} />
                            <button type="button" aria-label={`${kind} 목표 ${i + 1} 지우기`} onClick={() => set('goals', report.goals.filter((x) => x.id !== g.id))} className="rounded p-1.5 text-obs-sub hover:text-[#B42318]">
                              <Trash2 aria-hidden="true" className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                            <label className="inline-flex items-center gap-1.5">
                              <input type="checkbox" checked={g.agreed} onChange={(e) => setGoal(g.id, { agreed: e.target.checked })} className="h-4 w-4 accent-[#3E4BA8]" />
                              학생과 합의함
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-obs-sub">
                              측정 지표
                              <select value={g.metric ?? ''} onChange={(e) => setGoal(g.id, { metric: (e.target.value || undefined) as GoalMetric | undefined })} className="rounded-lg border border-obs-line bg-white px-2 py-1 text-sm text-obs-text">
                                <option value="">선택 안 함</option>
                                {GOAL_METRICS.map((m) => (
                                  <option key={m} value={m}>
                                    {m}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {g.metric && (
                              <span className="rounded-lg bg-obs-bg px-2 py-1 text-xs text-obs-text">
                                <span className="text-obs-sub">지금: </span>
                                {metricValue(db, student, g.metric)}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                    {list.length < GOAL_LIMIT[kind] && (
                      <button type="button" onClick={() => set('goals', [...report.goals, { id: newId('gl'), kind, text: '', agreed: false }])} className="mt-2 inline-flex items-center gap-1 text-sm text-obs-accent hover:underline">
                        <Plus aria-hidden="true" className="h-4 w-4" /> {kind} 목표 추가
                      </button>
                    )}
                  </div>
                );
              })}
            </Section>

            {/* 6. 상담 전략 */}
            <Section id="strategy" title={SECTIONS[5].title}>
              <div>
                <p className="text-sm font-semibold">UP-A 모듈 계획</p>
                <table className="mt-1.5 w-full text-sm">
                  <thead>
                    <tr className="border-b border-obs-line text-left text-xs text-obs-sub">
                      <th className="w-14 py-1.5 font-medium">회기</th>
                      <th className="w-52 py-1.5 font-medium">정거장 · 모듈</th>
                      <th className="py-1.5 font-medium">계획 메모</th>
                      <th className="w-20 py-1.5 text-center font-medium">실제 진행</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modules.map((m) => {
                      const v = report.modulePlan[m.session] ?? { plan: '', done: false };
                      const put = (patch: Partial<typeof v>) => set('modulePlan', { ...report.modulePlan, [m.session]: { ...v, ...patch } });
                      return (
                        <tr key={m.session} className={`border-b border-obs-line align-top ${m.current ? 'bg-[#EEF0FA]/60' : ''}`}>
                          <td className="py-2 pl-1 font-semibold">
                            {m.session}
                            {m.current && <span className="block text-[10px] font-medium text-obs-accent">지금</span>}
                          </td>
                          <td className="py-2 pr-2">
                            <p className="font-medium">
                              {m.station} <span className="text-xs font-normal text-obs-sub">{m.module}</span>
                            </p>
                            <p className="text-xs text-obs-sub">{m.theme}</p>
                            {m.hasNote && <p className="mt-0.5 text-[11px] text-[#067647]">회기노트 있음</p>}
                          </td>
                          <td className="py-1.5 pr-2">
                            <input aria-label={`${m.session}회기 계획 메모`} value={v.plan} onChange={(e) => put({ plan: e.target.value })} className={INPUT} />
                          </td>
                          <td className="py-2 text-center">
                            <input type="checkbox" aria-label={`${m.session}회기 실제 진행함`} checked={v.done} onChange={(e) => put({ done: e.target.checked })} className="h-4 w-4 accent-[#3E4BA8]" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="text-sm font-semibold">
                  다가가기 위계 <span className="font-normal text-obs-sub">도전 미션 1~3단계 계획 · 실제 결과는 도전 미션 기록에서 자동</span>
                </p>
                <table className="mt-1.5 w-full text-sm">
                  <thead>
                    <tr className="border-b border-obs-line text-left text-xs text-obs-sub">
                      <th className="w-14 py-1.5 font-medium">단계</th>
                      <th className="py-1.5 font-medium">상황</th>
                      <th className="w-24 py-1.5 font-medium">예상 불안 (0~10)</th>
                      <th className="w-[34%] py-1.5 font-medium">실제 결과</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.hierarchy.map((h) => {
                      const results = hierarchyResults(db, student.id, h.step);
                      const put = (patch: Partial<typeof h>) => set('hierarchy', report.hierarchy.map((x) => (x.step === h.step ? { ...x, ...patch } : x)));
                      return (
                        <tr key={h.step} className="border-b border-obs-line align-top">
                          <td className="py-2 pl-1 font-semibold">{h.step}단계</td>
                          <td className="py-1.5 pr-2">
                            <input aria-label={`${h.step}단계 상황`} value={h.situation} onChange={(e) => put({ situation: e.target.value })} className={INPUT} />
                          </td>
                          <td className="py-1.5 pr-2">
                            <input
                              type="number"
                              min={0}
                              max={10}
                              aria-label={`${h.step}단계 예상 불안`}
                              value={h.anxiety ?? ''}
                              onChange={(e) => put({ anxiety: e.target.value === '' ? null : Math.max(0, Math.min(10, Number(e.target.value))) })}
                              className={INPUT}
                            />
                          </td>
                          <td className="py-2 text-xs leading-relaxed">{results.length ? results.map((r) => <p key={r.id}>{r.text}</p>) : <span className="text-obs-sub">아직 이 단계 도전 없음</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Section>

            {/* 7. 수퍼비전 */}
            <Section id="supervision" title={SECTIONS[6].title}>
              <Field id={`${uid}-sa`} label="수퍼바이저에게 도움받고 싶은 점" value={report.supervisionAsk} onChange={(v) => set('supervisionAsk', v)} />
              <Field id={`${uid}-sf`} label="수퍼비전 피드백 기록" value={report.supervisionFeedback} onChange={(v) => set('supervisionFeedback', v)} />
            </Section>

            <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-obs-line bg-obs-card/95 px-5 py-3 backdrop-blur">
              <button type="button" onClick={save} disabled={!dirty} className="inline-flex items-center gap-1.5 rounded-xl bg-obs-accent px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40">
                <Save aria-hidden="true" className="h-4 w-4" />
                {overwrite ? `${target}회기 버전 고쳐 저장` : `${target}회기 버전으로 저장`}
              </button>
              <p aria-live="polite" className="text-sm text-obs-sub">
                {message || (dirty ? '저장하지 않은 내용이 있어요.' : '저장할 때마다 지금 회기 번호로 버전이 남아요.')}
              </p>
            </div>
          </div>
        </div>
      )}

      <PrintSheet
        title={`사례보고서${latest || dirty ? ` · ${dirty ? target : latest!.session}회기 기준` : ''}`}
        meta={`내담자: ${student.name}(별명) · 담당: ${account.displayName} · 현재 ${student.currentSession}회기${dirty ? ' · 저장 전 내용 포함' : latest ? ` · ${formatDate(latest.savedAt)} 저장` : ''}`}
      >
        <PrintBody
          fields={fields}
          report={report}
          auto={{
            period: counselingPeriod(db, student),
            ders: `${scores.pre ? `사전 ${scores.pre.score}점` : '사전 검사 없음'}${scores.post ? ` → 사후 ${scores.post.score}점` : ''} / ${scores.max}점`,
            crises: crises.length ? crises.map((c) => `${c.date} ${c.summary} — ${c.action}`).join('\n') : '기록된 위기 신호 없음',
            contacts: contacts.length ? contacts.map((c) => `${c.name}(${c.relation})`).join(', ') : '없음',
            goalMetric: (m: GoalMetric) => metricValue(db, student, m),
          }}
        />
      </PrintSheet>
    </div>
  );
}

/** 인쇄용 본문: 1~7 순서, 기능분석은 표로 */
function PrintBody({
  fields,
  report,
  auto,
}: {
  fields: Fields;
  report: CaseReport;
  auto: { period: string; ders: string; crises: string; contacts: string; goalMetric: (m: GoalMetric) => string };
}) {
  const entries = reportEntries(fields, report);
  const bySection = (title: string) => entries.filter((e) => e.section === title && !e.key.startsWith('fn-'));
  const extra: Record<string, { label: string; text: string }[]> = {
    [SECTIONS[0].title]: [{ label: '상담 기간', text: auto.period }],
    [SECTIONS[1].title]: [{ label: '정서조절곤란 척도(DERS)', text: auto.ders }],
    [SECTIONS[3].title]: [
      { label: '앱 위기 신호 이력', text: auto.crises },
      { label: '등록된 연락할 사람', text: auto.contacts },
    ],
  };
  return (
    <>
      {SECTIONS.map((s) => (
        <div key={s.id} className="print-block">
          <h2 className="print-h">{s.title}</h2>
          {(extra[s.title] ?? []).map((x) => (
            <PrintSection key={x.label} label={x.label} text={x.text} />
          ))}
          {s.id === 'understanding' && report.functional.length > 0 && (
            <table className="print-table">
              <thead>
                <tr>
                  <th />
                  {FUNCTIONAL_COLS.map((c) => (
                    <th key={c.key}>
                      {c.phase}
                      <br />
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.functional.map((r, i) => (
                  <tr key={r.id}>
                    <td>{i + 1}</td>
                    {FUNCTIONAL_COLS.map((c) => (
                      <td key={c.key}>{r[c.key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {bySection(s.title)
            .filter((e) => e.text.trim() || !e.key.startsWith('p-'))
            .map((e) => (
              <PrintSection
                key={e.key}
                label={e.label}
                text={e.key.startsWith('goal-') ? `${e.text}${report.goals[Number(e.key.slice(5))]?.metric ? ` (지금: ${auto.goalMetric(report.goals[Number(e.key.slice(5))].metric!)})` : ''}` : e.text}
              />
            ))}
        </div>
      ))}
    </>
  );
}
