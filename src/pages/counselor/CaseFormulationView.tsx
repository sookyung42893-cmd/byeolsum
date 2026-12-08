import { useEffect, useId, useMemo, useState } from 'react';
import { Columns2, CornerDownLeft, Pencil, Printer, Save } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { FORMULATION_LABELS } from '../../data/records';
import { caseEvidence, type Evidence } from '../../lib/caseEvidence';
import { newId } from '../../lib/auth';
import { formatDate } from '../../lib/dates';
import { FORMULATION_KEYS, type CaseFormulation, type FormulationKey, type Student } from '../../types';
import PrintSheet, { PrintSection } from './PrintSheet';

type Fields = Record<FormulationKey, string>;
const EMPTY: Fields = { presenting: '', predisposing: '', precipitating: '', perpetuating: '', protective: '', plan: '' };

/** 오른쪽 "앱 기록 근거" 패널: 사실 문장 + 가져오기 */
function EvidencePanel({ items, current, onTake }: { items: Evidence[]; current: string; onTake: (text: string) => void }) {
  const groups = items.reduce<Record<string, Evidence[]>>((acc, e) => {
    (acc[e.group] ??= []).push(e);
    return acc;
  }, {});
  return (
    <div className="rounded-xl border border-obs-line bg-obs-bg p-3">
      <p className="text-xs font-semibold text-obs-sub">앱 기록 근거</p>
      {items.length === 0 ? (
        <p className="mt-1.5 text-xs text-obs-sub">아직 관련 기록이 없어요.</p>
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

/** 두 버전 나란히 보기 */
function CompareView({ versions }: { versions: CaseFormulation[] }) {
  const [leftId, setLeftId] = useState(versions[versions.length - 2]?.id ?? '');
  const [rightId, setRightId] = useState(versions[versions.length - 1]?.id ?? '');
  const left = versions.find((v) => v.id === leftId);
  const right = versions.find((v) => v.id === rightId);
  const label = (v: CaseFormulation) => `${v.session}회기 버전 · ${formatDate(v.savedAt)}`;

  if (versions.length < 2) return <p className="rounded-2xl border border-obs-line bg-obs-card p-6 text-obs-sub">비교하려면 저장된 버전이 2개 이상 있어야 해요.</p>;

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

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <span />
        {picker(leftId, setLeftId, '왼쪽 버전')}
        {picker(rightId, setRightId, '오른쪽 버전')}
      </div>
      {FORMULATION_KEYS.map((k) => {
        const a = left?.fields[k] ?? '';
        const b = right?.fields[k] ?? '';
        const changed = a.trim() !== b.trim();
        return (
          <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)] gap-3">
            <p className="pt-3 text-sm font-semibold">
              {FORMULATION_LABELS[k].label}
              {changed && <span className="mt-1 block w-fit rounded-full bg-[#FEF0C7] px-2 py-0.5 text-[11px] font-medium text-[#7A2E0E]">바뀜</span>}
            </p>
            {[a, b].map((t, i) => (
              <p key={i} className={`whitespace-pre-wrap rounded-xl border p-3 text-sm leading-relaxed ${changed && i === 1 ? 'border-[#F5C26B] bg-[#FFFBEB]' : 'border-obs-line bg-obs-card'}`}>
                {t.trim() || <span className="text-obs-sub">(비어 있음)</span>}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** 사례개념화: 학생마다 1개, 회기 번호 기준으로 버전이 쌓인다 */
export default function CaseFormulationView({ student }: { student: Student }) {
  const { db, updateDb } = useApp();
  const account = useCurrentAccount()!;
  const baseId = useId();
  const versions = db.caseFormulations.filter((f) => f.studentId === student.id).sort((a, b) => a.session - b.session);
  const latest = versions[versions.length - 1];
  const evidence = useMemo(() => caseEvidence(db, student), [db, student]);

  const [fields, setFields] = useState<Fields>(latest?.fields ?? EMPTY);
  const [mode, setMode] = useState<'edit' | 'compare'>('edit');
  const [message, setMessage] = useState('');
  useEffect(() => {
    setFields(latest?.fields ?? EMPTY);
    setMode('edit');
    setMessage('');
    // 학생을 바꿀 때만 다시 불러온다 (저장할 때마다 덮어쓰지 않게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);

  const dirty = JSON.stringify(fields) !== JSON.stringify(latest?.fields ?? EMPTY);
  const target = student.currentSession;
  const overwrite = versions.some((v) => v.session === target);

  const take = (k: FormulationKey, text: string) =>
    setFields((f) => ({ ...f, [k]: f[k].trim() ? `${f[k].replace(/\s+$/, '')}\n· ${text}` : `· ${text}` }));

  const save = () => {
    const now = new Date().toISOString();
    updateDb((d) => {
      const prev = d.caseFormulations.find((v) => v.studentId === student.id && v.session === target);
      const next: CaseFormulation = { id: prev?.id ?? newId('cf'), studentId: student.id, counselorId: account.id, session: target, savedAt: now, fields };
      return { ...d, caseFormulations: prev ? d.caseFormulations.map((v) => (v.id === prev.id ? next : v)) : [...d.caseFormulations, next] };
    });
    setMessage(overwrite ? `${target}회기 버전을 고쳐 저장했어요.` : `${target}회기 버전으로 새로 저장했어요.`);
  };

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
            인쇄 / PDF로 저장
          </button>
        </div>
      </div>

      {mode === 'compare' ? (
        <CompareView versions={versions} />
      ) : (
        <>
          <p className="text-sm text-obs-sub">
            오른쪽 근거는 앱 기록에서 계산한 사실이에요. "가져오기"를 누르면 그 문장이 입력칸에 붙어요. 해석은 선생님이 직접 써 주세요.
          </p>
          <div className="space-y-4">
            {FORMULATION_KEYS.map((k) => (
              <section key={k} aria-labelledby={`${baseId}-${k}`} className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4 rounded-2xl border border-obs-line bg-obs-card p-5">
                <div>
                  <label id={`${baseId}-${k}`} htmlFor={`${baseId}-${k}-input`} className="block font-sans text-base font-semibold">
                    {FORMULATION_LABELS[k].label}
                  </label>
                  <p className="text-xs text-obs-sub">{FORMULATION_LABELS[k].hint}</p>
                  <textarea
                    id={`${baseId}-${k}-input`}
                    rows={7}
                    value={fields[k]}
                    onChange={(e) => setFields((f) => ({ ...f, [k]: e.target.value }))}
                    className="mt-2 w-full rounded-xl border border-obs-line bg-white px-3 py-2 text-sm leading-relaxed text-obs-text outline-none focus:border-obs-accent"
                  />
                </div>
                {k === 'predisposing' ? (
                  <div className="rounded-xl border border-dashed border-obs-line p-3 text-xs leading-relaxed text-obs-sub">
                    이 칸은 앱 기록 근거가 없어요. 가족·학교 배경, 이전 경험처럼 면담에서 알게 된 내용으로 선생님이 작성해요.
                  </div>
                ) : (
                  <EvidencePanel items={evidence[k]} current={fields[k]} onTake={(t) => take(k, t)} />
                )}
              </section>
            ))}
          </div>
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-obs-line bg-obs-card/95 px-5 py-3 backdrop-blur">
            <button type="button" onClick={save} disabled={!dirty} className="inline-flex items-center gap-1.5 rounded-xl bg-obs-accent px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40">
              <Save aria-hidden="true" className="h-4 w-4" />
              {overwrite ? `${target}회기 버전 고쳐 저장` : `${target}회기 버전으로 저장`}
            </button>
            <p aria-live="polite" className="text-sm text-obs-sub">
              {message || (dirty ? '저장하지 않은 내용이 있어요.' : '저장할 때마다 지금 회기 번호로 버전이 남아요.')}
            </p>
          </div>
        </>
      )}

      <PrintSheet
        title={`사례개념화${latest || dirty ? ` · ${dirty ? target : latest!.session}회기 기준` : ''}`}
        meta={`학생: ${student.name} · 담당: ${account.displayName} · 현재 ${student.currentSession}회기${dirty ? ' · 저장 전 내용 포함' : latest ? ` · ${formatDate(latest.savedAt)} 저장` : ''}`}
      >
        {FORMULATION_KEYS.map((k) => (
          <PrintSection key={k} label={FORMULATION_LABELS[k].label} text={fields[k]} />
        ))}
      </PrintSheet>
    </div>
  );
}
