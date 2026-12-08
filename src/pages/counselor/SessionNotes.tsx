import { useEffect, useId, useState } from 'react';
import { ArrowDownUp, Loader2, Plus, Printer, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { stationOfSession, TOTAL_SESSIONS } from '../../data/planets';
import { NOTE_FIELDS } from '../../data/records';
import { sessionSummary } from '../../lib/sessionSummary';
import { newId } from '../../lib/auth';
import { askConfirm } from '../../lib/confirm';
import { formatDate, toDateKey } from '../../lib/dates';
import type { SessionNote, Student } from '../../types';
import PrintSheet, { PrintSection } from './PrintSheet';
import PolishPanel from './PolishPanel';
import { POLISH_MAX, polishNote } from '../../lib/notePolish';
import { aiSettingsOf } from '../../lib/ai';

type FieldKey = (typeof NOTE_FIELDS)[number]['key'];
interface PolishState {
  key: FieldKey;
  original: string;
  polished?: string;
  status: 'loading' | 'ready' | 'error';
}

type Draft = Omit<SessionNote, 'id' | 'studentId' | 'counselorId' | 'createdAt' | 'updatedAt'> & { id: string | null };

/** "회기 전 3분 요약"을 회기노트에 넣을 글로 (자동으로 채우고, 상담사가 고칠 수 있다) */
function summaryText(lines: ReturnType<typeof sessionSummary>) {
  return lines.map((l) => (l.key === 'note' ? l.text : `${l.label}: ${l.text}`)).join('\n');
}

const toDraft = (n: SessionNote): Draft => ({
  id: n.id,
  session: n.session,
  date: n.date,
  station: n.station,
  summary: n.summary,
  content: n.content,
  reaction: n.reaction,
  nextPlan: n.nextPlan,
  challengePlan: n.challengePlan,
  viewedSkyTogether: Boolean(n.viewedSkyTogether),
});

const same = (a: Draft | null, b: Draft | null) => JSON.stringify(a) === JSON.stringify(b);

/** 회기노트: 회기마다 1개. 왼쪽 목록(날짜순) + 오른쪽 작성칸 */
export default function SessionNotes({ student }: { student: Student }) {
  const { db, updateDb, session } = useApp();
  const account = useCurrentAccount()!;
  const [polish, setPolish] = useState<PolishState | null>(null);
  // 관측소 'AI 설정'에서 끄면 다듬기 버튼이 안 보인다
  const polishOn = aiSettingsOf(db, account.id).notePolish;
  const [newestFirst, setNewestFirst] = useState(true);
  const notes = db.sessionNotes
    .filter((n) => n.studentId === student.id)
    .sort((a, b) => (newestFirst ? -1 : 1) * (a.date.localeCompare(b.date) || a.session - b.session));

  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [message, setMessage] = useState('');
  const baseId = useId();

  // 처음 열면 가장 최근 회기노트를 보여준다 (학생을 바꾸면 다시)
  useEffect(() => {
    const latest = db.sessionNotes.filter((n) => n.studentId === student.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    const d = latest ? toDraft(latest) : null;
    setDraft(d);
    setSaved(d);
    setMessage('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);

  // 다른 노트로 바꾸면 다듬기 결과는 닫는다
  useEffect(() => setPolish(null), [draft?.id, draft?.session]);

  /**
   * 문장으로 다듬기: 지금 이 칸의 글만 보낸다 (학생 이름·아이디·날짜는 자리표시로 가려서).
   * 상담사 로그인일 때만 부른다.
   */
  const runPolish = async (key: FieldKey) => {
    if (session?.role !== 'counselor' || !draft || !polishOn) return;
    const original = draft[key].trim();
    if (!original || original.length > POLISH_MAX) return;
    setPolish({ key, original, status: 'loading' });
    const username = db.accounts.find((a) => a.studentId === student.id)?.username ?? '';
    const out = await polishNote(original, [student.name], [username]);
    setPolish((p) => (p && p.key === key && p.original === original ? (out ? { ...p, polished: out, status: 'ready' } : { ...p, status: 'error' }) : p));
  };

  const dirty = !same(draft, saved);
  const freshSummary = () => summaryText(sessionSummary(db, student));

  const leaveIfOk = async () => !dirty || (await askConfirm('저장하지 않은 내용이 있어요. 저장하지 않고 넘어갈까요?', '넘어가기'));

  const open = async (n: SessionNote) => {
    if (n.id === draft?.id || !(await leaveIfOk())) return;
    const d = toDraft(n);
    setDraft(d);
    setSaved(d);
    setMessage('');
  };

  const startNew = async () => {
    if (!(await leaveIfOk())) return;
    const existing = notes.find((n) => n.session === student.currentSession);
    if (existing) {
      const d = toDraft(existing);
      setDraft(d);
      setSaved(d);
      setMessage(`${student.currentSession}회기 노트가 이미 있어서 그 노트를 열었어요. 회기노트는 회기마다 1개예요.`);
      return;
    }
    const d: Draft = {
      id: null,
      session: student.currentSession,
      date: toDateKey(Date.now()),
      station: stationOfSession(student.currentSession).name,
      summary: freshSummary(),
      content: '',
      reaction: '',
      nextPlan: '',
      challengePlan: '',
      // 이번 회기에 "회기에서 같이 보기"를 열었으면 미리 체크
      viewedSkyTogether: (student.skyTogetherSessions ?? []).includes(student.currentSession),
    };
    setDraft(d);
    setSaved(null);
    setMessage('회기 전 3분 요약을 채워 넣었어요. 고쳐 써도 돼요.');
  };

  const save = () => {
    if (!draft) return;
    const clash = db.sessionNotes.find((n) => n.studentId === student.id && n.session === draft.session && n.id !== draft.id);
    if (clash) {
      setMessage(`${draft.session}회기 노트가 이미 있어요. 회기 번호를 확인해 주세요.`);
      return;
    }
    const now = new Date().toISOString();
    const id = draft.id ?? newId('sn');
    const { id: _ignored, ...body } = draft;
    updateDb((d) => {
      const prev = d.sessionNotes.find((n) => n.id === id);
      const note: SessionNote = { ...body, id, studentId: student.id, counselorId: account.id, createdAt: prev?.createdAt ?? now, updatedAt: now };
      return { ...d, sessionNotes: prev ? d.sessionNotes.map((n) => (n.id === id ? note : n)) : [...d.sessionNotes, note] };
    });
    const next = { ...draft, id };
    setDraft(next);
    setSaved(next);
    setMessage(`${draft.session}회기 노트를 저장했어요.`);
  };

  const remove = async () => {
    if (!draft?.id) {
      setDraft(saved);
      return;
    }
    if (!(await askConfirm(`${draft.session}회기 노트를 지울까요? 지우면 되돌릴 수 없어요.`, '지우기'))) return;
    const id = draft.id;
    updateDb((d) => ({ ...d, sessionNotes: d.sessionNotes.filter((n) => n.id !== id) }));
    setDraft(null);
    setSaved(null);
    setMessage('회기노트를 지웠어요.');
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  const field = 'w-full rounded-xl border border-obs-line bg-white px-3 py-2 text-sm leading-relaxed text-obs-text outline-none focus:border-obs-accent';

  return (
    <div className="grid grid-cols-[17rem_minmax(0,1fr)] gap-6">
      {/* 목록 */}
      <aside aria-labelledby={`${baseId}-list`} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id={`${baseId}-list`} className="font-sans text-sm font-semibold">
            회기노트 {notes.length}개
          </h2>
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-obs-sub hover:bg-obs-card hover:text-obs-text"
          >
            <ArrowDownUp aria-hidden="true" className="h-3.5 w-3.5" />
            {newestFirst ? '최신순' : '오래된순'}
          </button>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-obs-accent/60 bg-obs-card px-3 py-2.5 text-sm font-medium text-obs-accent hover:bg-[#EEF0FA]"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          {student.currentSession}회기 노트 쓰기
        </button>
        <ol className="space-y-1.5">
          {notes.map((n) => {
            const active = n.id === draft?.id;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => open(n)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                    active ? 'border-obs-accent bg-[#EEF0FA]' : 'border-obs-line bg-obs-card hover:border-obs-accent/50'
                  }`}
                >
                  <span className="block text-sm font-medium">
                    {n.session}회기 · {n.station}
                  </span>
                  <span className="block text-xs text-obs-sub">{formatDate(n.date + 'T00:00:00')}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {notes.length === 0 && <p className="text-sm text-obs-sub">아직 쓴 회기노트가 없어요.</p>}
      </aside>

      {/* 작성칸 */}
      {draft ? (
        <section aria-labelledby={`${baseId}-title`} className="space-y-5 rounded-2xl border border-obs-line bg-obs-card p-6">
          <div className="flex flex-wrap items-end gap-4">
            <h2 id={`${baseId}-title`} className="mr-auto font-sans text-lg font-semibold">
              {draft.session}회기 노트 {draft.id ? '' : '(새로 쓰는 중)'}
              {dirty && <span className="ml-2 align-middle text-xs font-medium text-[#B54708]">저장 안 됨</span>}
            </h2>
            <label className="text-sm">
              <span className="block text-xs text-obs-sub">회기</span>
              <select
                value={draft.session}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setDraft((d) => (d ? { ...d, session: n, station: stationOfSession(n).name } : d));
                }}
                className="mt-0.5 rounded-lg border border-obs-line bg-white px-2 py-1.5"
              >
                {Array.from({ length: TOTAL_SESSIONS }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}회기
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-xs text-obs-sub">날짜</span>
              <input type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} className="mt-0.5 rounded-lg border border-obs-line bg-white px-2 py-1" />
            </label>
            <p className="text-sm">
              <span className="block text-xs text-obs-sub">이번 회기 행성</span>
              <span className="mt-0.5 block py-1.5 font-medium">{draft.station}</span>
            </p>
            <label className="flex items-center gap-2 self-end pb-1.5 text-sm">
              <input
                type="checkbox"
                checked={Boolean(draft.viewedSkyTogether)}
                onChange={(e) => set('viewedSkyTogether', e.target.checked)}
                className="h-4 w-4 accent-[#3B45A8]"
              />
              밤하늘 같이 봄
            </label>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={`${baseId}-summary`} className="text-sm font-semibold">
                회기 전 3분 요약 <span className="font-normal text-obs-sub">(자동으로 채움 · 고쳐 써도 돼요)</span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  if (draft.summary.trim() && !(await askConfirm('지금 기록으로 요약을 다시 채울까요? 고쳐 쓴 내용은 바뀌어요.', '다시 채우기'))) return;
                  set('summary', freshSummary());
                }}
                className="inline-flex items-center gap-1 text-xs text-obs-sub hover:text-obs-text"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                지금 기록으로 다시 채우기
              </button>
            </div>
            <textarea id={`${baseId}-summary`} rows={5} value={draft.summary} onChange={(e) => set('summary', e.target.value)} className={`mt-1.5 bg-obs-bg ${field}`} />
          </div>

          {NOTE_FIELDS.map((f) => (
            <div key={f.key}>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={`${baseId}-${f.key}`} className="text-sm font-semibold">
                  {f.label}
                </label>
                {polishOn && (
                <button
                  type="button"
                  onClick={() => runPolish(f.key)}
                  disabled={!draft[f.key].trim() || draft[f.key].trim().length > POLISH_MAX || polish?.status === 'loading'}
                  title={draft[f.key].trim().length > POLISH_MAX ? `${POLISH_MAX}자까지만 다듬을 수 있어요` : undefined}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs text-obs-accent hover:bg-[#EEF0FA] disabled:text-obs-sub disabled:hover:bg-transparent"
                >
                  {polish?.key === f.key && polish.status === 'loading' ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />}
                  문장으로 다듬기
                </button>
                )}
              </div>
              <textarea
                id={`${baseId}-${f.key}`}
                rows={f.key === 'content' ? 5 : 3}
                value={draft[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => set(f.key, e.target.value)}
                className={`mt-1.5 ${field} placeholder:text-obs-sub/70`}
              />
              {polish?.key === f.key && (
                <div aria-live="polite">
                  {polish.status === 'loading' && <p className="mt-2 text-xs text-obs-sub">문장을 다듬는 중이에요…</p>}
                  {polish.status === 'error' && (
                    <p className="mt-2 text-xs text-[#B42318]">
                      지금은 다듬기를 할 수 없어요. 잠시 뒤 다시 해 보세요.{' '}
                      <button type="button" onClick={() => setPolish(null)} className="underline">
                        닫기
                      </button>
                    </p>
                  )}
                  {polish.status === 'ready' && polish.polished && (
                    <PolishPanel
                      key={polish.polished}
                      original={polish.original}
                      polished={polish.polished}
                      onApply={(text) => {
                        set(f.key, text);
                        setPolish(null);
                      }}
                      onCancel={() => setPolish(null)}
                    />
                  )}
                </div>
              )}
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-2 border-t border-obs-line pt-4">
            <button type="button" onClick={save} disabled={!dirty} className="inline-flex items-center gap-1.5 rounded-xl bg-obs-accent px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40">
              <Save aria-hidden="true" className="h-4 w-4" />
              저장
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-obs-line px-4 py-2.5 text-sm hover:bg-obs-bg">
              <Printer aria-hidden="true" className="h-4 w-4" />
              인쇄 / PDF로 저장
            </button>
            <button type="button" onClick={remove} className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm text-[#B42318] hover:bg-[#FEE4E2]">
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              {draft.id ? '지우기' : '쓰던 것 버리기'}
            </button>
          </div>
          <p aria-live="polite" className="min-h-[1.25rem] text-sm text-obs-sub">
            {message}
          </p>

          <PrintSheet title={`회기노트 · ${draft.session}회기`} meta={`학생: ${student.name} · 담당: ${account.displayName} · ${formatDate(draft.date + 'T00:00:00')} · ${draft.station} · 밤하늘 같이 봄: ${draft.viewedSkyTogether ? '예' : '아니요'}`}>
            <PrintSection label="회기 전 3분 요약 (앱 기록 자동 요약)" text={draft.summary} />
            {NOTE_FIELDS.map((f) => (
              <PrintSection key={f.key} label={f.label} text={draft[f.key]} />
            ))}
          </PrintSheet>
        </section>
      ) : (
        <section className="flex min-h-[20rem] flex-col items-center justify-center rounded-2xl border border-dashed border-obs-line bg-obs-card p-6 text-center">
          <p className="text-obs-sub">왼쪽에서 회기노트를 고르거나 새로 써 주세요.</p>
          <p className="mt-1 text-sm text-obs-sub">새로 쓰면 "회기 전 3분 요약"이 자동으로 채워져요.</p>
        </section>
      )}
    </div>
  );
}
