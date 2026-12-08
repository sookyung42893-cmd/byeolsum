import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, MessageCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { QUADRANT_COLOR_ON_LIGHT, emotionLabel, quadrantOf } from '../../data/emotions';
import { checkInsOf } from '../../lib/selectors';
import { formatDateTime } from '../../lib/dates';
import { RECENT_DAYS } from '../../lib/metrics';
import { DAY } from '../../lib/dates';
import { REACTION_MAX } from '../../lib/engagement';
import type { CheckIn, Student } from '../../types';

/** 별 하나: 열면 "확인함"으로 남고(학생 밤하늘에 눈 표시), 짧은 반응을 남길 수 있다 */
function StarRow({ c }: { c: CheckIn }) {
  const { db, updateDb } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(c.reaction ?? '');
  const [saved, setSaved] = useState('');
  const uses = db.strategyUses.filter((u) => u.checkInId === c.id);

  const patch = (p: Partial<CheckIn>) => updateDb((d) => ({ ...d, checkIns: d.checkIns.map((x) => (x.id === c.id ? { ...x, ...p } : x)) }));

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // 처음 열어 보면 "확인함"으로 기록 → 학생 홈 "관측소에서 이번 주 별을 봤어" 카드
    if (next && !c.seenAt) patch({ seenAt: new Date().toISOString() });
  };

  const save = () => {
    const t = text.trim().slice(0, REACTION_MAX);
    if (!t) return;
    patch({ reaction: t, reactionAt: new Date().toISOString(), reactionReadAt: undefined });
    setSaved('반응을 남겼어요. 학생에게 "관측소 신호"로 보여요.');
  };
  const remove = () => {
    patch({ reaction: undefined, reactionAt: undefined, reactionReadAt: undefined });
    setText('');
    setSaved('반응을 지웠어요.');
  };

  return (
    <li className="py-2.5">
      <button type="button" aria-expanded={open} onClick={toggle} className="grid w-full grid-cols-[150px_150px_56px_1fr_auto] items-center gap-3 text-left text-sm">
        <span className="tabular-nums text-obs-sub">{formatDateTime(c.timestamp)}</span>
        <span className="flex items-center gap-2 text-obs-text">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: QUADRANT_COLOR_ON_LIGHT[quadrantOf(c.valence, c.arousal)] }} />
          {emotionLabel(c)}
        </span>
        <span className="font-semibold">강도 {c.intensity}</span>
        <span className="truncate text-obs-text">{c.situation || '(상황 메모 없음)'}</span>
        <span className="flex items-center gap-1.5">
          {c.reaction ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF1FF] px-2 py-0.5 text-xs text-[#2A3170]">
              <MessageCircle aria-hidden="true" className="h-3 w-3" />
              반응함{c.reactionReadAt ? ' · 학생 읽음' : ''}
            </span>
          ) : c.seenAt ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-obs-bg px-2 py-0.5 text-xs text-obs-sub">
              <Eye aria-hidden="true" className="h-3 w-3" />
              확인함
            </span>
          ) : (
            <span className="text-xs text-obs-sub">안 봄</span>
          )}
          {open ? <ChevronUp aria-hidden="true" className="h-4 w-4 text-obs-sub" /> : <ChevronDown aria-hidden="true" className="h-4 w-4 text-obs-sub" />}
        </span>
      </button>
      {open && (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 rounded-xl bg-obs-bg p-4">
          <div className="text-sm">
            <p className="text-obs-text">{c.situation || '(상황 메모 없음)'}</p>
            {c.bodyLocation && <p className="mt-1 text-xs text-obs-sub">몸에서 느낀 곳: {c.bodyLocation}</p>}
            {uses.map((u) => (
              <p key={u.id} className="mt-1 text-xs text-obs-sub">
                {u.strategy} · 예보 {u.predictedAfter} → 실제 {u.actualAfter}
              </p>
            ))}
          </div>
          <div>
            <label htmlFor={`reaction-${c.id}`} className="text-sm font-semibold">
              학생에게 짧은 반응 <span className="font-normal text-obs-sub">({REACTION_MAX}자까지)</span>
            </label>
            <textarea
              id={`reaction-${c.id}`}
              rows={2}
              maxLength={REACTION_MAX}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setSaved('');
              }}
              placeholder="예: 적어 줘서 고마워. 다음 시간에 같이 이야기해 보자."
              className="mt-1 w-full resize-none rounded-lg border border-obs-line bg-white px-3 py-2 text-sm outline-none focus:border-obs-accent"
            />
            <div className="flex items-center gap-2">
              <button type="button" onClick={save} disabled={!text.trim() || text.trim() === c.reaction} className="rounded-lg bg-obs-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40">
                {c.reaction ? '반응 고치기' : '반응 남기기'}
              </button>
              {c.reaction && (
                <button type="button" onClick={remove} className="rounded-lg px-2 py-1.5 text-xs text-[#B42318] hover:bg-[#FEE4E2]">
                  지우기
                </button>
              )}
              <span className="ml-auto text-xs tabular-nums text-obs-sub">
                {text.length} / {REACTION_MAX}
              </span>
            </div>
            <p aria-live="polite" className="mt-1 min-h-[1rem] text-xs text-obs-sub">
              {saved}
            </p>
            <p className="mt-1 text-xs font-medium text-[#B54708]">위기 상황은 위기 신호 절차로 대응해 주세요.</p>
          </div>
        </div>
      )}
    </li>
  );
}

/** 학생의 별 (최근 2주): 열어 보면 확인함, 짧은 반응 남기기 */
export default function StarReactions({ student }: { student: Student }) {
  const { db } = useApp();
  const now = Date.now();
  const list = checkInsOf(db, student.id)
    .filter((c) => now - new Date(c.timestamp).getTime() <= RECENT_DAYS * DAY)
    .reverse();
  const seen = list.filter((c) => c.seenAt).length;
  const reacted = list.filter((c) => c.reaction).length;

  return (
    <section aria-labelledby="stars-title" className="rounded-2xl border border-obs-line bg-obs-card p-6">
      <h2 id="stars-title" className="font-sans text-base font-semibold">
        학생의 별 · 관측소 신호
      </h2>
      <p className="mt-0.5 text-sm text-obs-sub">
        최근 {RECENT_DAYS}일 별 {list.length}개 · 확인함 {seen}개 · 반응 {reacted}개. 별을 열면 "확인함"으로 남고, 학생 홈에는 별마다가 아니라 "관측소에서 이번 주 별을 봤어" 카드 하나로만 보여요. 반응을 남긴 별은 학생 밤하늘에서 은은하게 반짝여요.
      </p>
      {list.length === 0 ? (
        <p className="mt-4 text-sm text-obs-sub">최근 기록이 없어요.</p>
      ) : (
        <ol className="mt-3 divide-y divide-obs-line">
          {list.map((c) => (
            <StarRow key={c.id} c={c} />
          ))}
        </ol>
      )}
    </section>
  );
}
