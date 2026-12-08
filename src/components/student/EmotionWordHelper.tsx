import { useState } from 'react';
import { LifeBuoy, Loader2, Phone, Sparkles } from 'lucide-react';
import type { QuadrantInfo } from '../../data/emotions';
import { findRiskKeyword } from '../../lib/signals';
import { suggestEmotionWords, type WordSuggestion } from '../../lib/ai';
import { HOTLINES } from './HelpDialog';

type Status = 'idle' | 'loading' | 'ai' | 'fallback' | 'crisis';

/**
 * 감정 단어 도우미 ("어떤 감정인지 잘 모르겠어").
 * - 상황 메모를 보고 AI가 세부 감정 단어 3개를 제안한다. 고르는 건 학생이고, 고른 단어만 기록된다
 * - 메모에 위기 키워드가 있으면 AI를 부르지 않고 바로 1388·109 안내
 * - 실패하거나 5초가 넘으면 오류 없이 아래 감정 단어 목록에서 고르라고만 안내한다
 * - 상황 메모가 8자 미만이면 부르지 않는다
 * 전체 감정 단어 목록은 화면의 ③ 단계에 하나만 있다 (여기서 다시 펼치지 않는다)
 */
const MIN_MEMO = 8;

export default function EmotionWordHelper({
  memo,
  info,
  selected,
  onPick,
}: {
  memo: string;
  /** 지금 찍은 좌표의 사분면 (없으면 버튼을 못 누른다) */
  info: QuadrantInfo | null;
  /** 지금 고른 세부 감정 */
  selected: string | null;
  onPick: (broad: string, fine: string) => void;
}) {
  const [status, setStatus] = useState<Status>('idle');
  const [words, setWords] = useState<WordSuggestion[]>([]);

  const memoOk = memo.trim().length >= MIN_MEMO;
  const ready = Boolean(info && memoOk);
  const choices = info ? info.broads.flatMap((b) => b.fine) : [];
  const broadOf = (fine: string) => info?.broads.find((b) => b.fine.includes(fine))?.name;
  const pick = (fine: string) => {
    const broad = broadOf(fine);
    if (broad) onPick(broad, fine);
  };

  const ask = async () => {
    if (!info || !memoOk) return;
    // 위기 키워드가 있으면 AI를 부르지 않는다
    if (findRiskKeyword(memo)) {
      setStatus('crisis');
      return;
    }
    setStatus('loading');
    const result = await suggestEmotionWords(memo, info.label, choices);
    if (result) {
      setWords(result);
      setStatus('ai');
    } else {
      setStatus('fallback');
    }
  };

  const chip = (fine: string, meaning?: string) => {
    const on = selected === fine;
    return (
      <button
        key={fine}
        type="button"
        aria-pressed={on}
        onClick={() => pick(fine)}
        className={`rounded-2xl border px-3.5 py-2 text-left transition ${
          on ? 'border-night-star bg-night-star/15' : 'border-night-line bg-night-bg hover:border-night-sub'
        }`}
        style={{ ['--focus-color' as string]: info?.color }}
      >
        <span className="block font-medium text-night-text">{fine}</span>
        {meaning && <span className="mt-0.5 block text-xs leading-relaxed text-night-sub">{meaning}</span>}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={ask}
        disabled={!ready || status === 'loading'}
        className="inline-flex items-center gap-2 rounded-xl border border-night-line px-4 py-2.5 text-sm text-night-text transition hover:bg-night-line/50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === 'loading' ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Sparkles aria-hidden="true" className="h-4 w-4 text-night-star" />}
        {status === 'loading' ? '단어를 찾는 중…' : '어떤 감정인지 잘 모르겠어'}
      </button>
      {!info && <p className="text-xs text-night-sub">감정 평면에 먼저 점을 찍어 줘.</p>}
      {info && !memoOk && <p className="text-xs text-night-sub">어떤 일이었는지 조금만 더 적어주면 같이 찾아볼게.</p>}

      <div aria-live="polite">
        {status === 'ai' && (
          <div className="rounded-2xl border border-night-line bg-night-card p-4">
            <p className="flex items-center gap-1.5 text-sm text-night-text">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-night-star" />
              AI가 제안한 단어야.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">{words.map((w) => chip(w.word, w.meaning))}</div>
            <p className="mt-3 text-xs text-night-sub">맞는 게 없으면 아래에서 직접 골라도 돼.</p>
          </div>
        )}

        {status === 'fallback' && (
          <div className="rounded-2xl border border-night-line bg-night-card p-4">
            <p className="text-sm text-night-text">아래 목록에서 지금 마음과 가장 가까운 걸 골라 봐.</p>
          </div>
        )}

        {status === 'crisis' && (
          <div className="rounded-2xl border border-emo-hot/60 bg-emo-hot/10 p-4">
            <p className="flex items-center gap-2 font-medium text-night-text">
              <LifeBuoy aria-hidden="true" className="h-5 w-5 text-emo-hot" />
              지금 많이 힘들지? 혼자 버티지 않아도 돼.
            </p>
            <p className="mt-1 text-sm leading-relaxed text-night-text">지금 바로 이야기할 사람이 필요하면 여기로 연락해 줘. 24시간 열려 있어.</p>
            <ul className="mt-3 space-y-2">
              {HOTLINES.map((h) => (
                <li key={h.tel}>
                  <a href={`tel:${h.tel}`} className="flex items-center gap-3 rounded-xl border border-emo-hot/50 bg-night-bg px-4 py-2.5 hover:bg-emo-hot/10">
                    <Phone aria-hidden="true" className="h-4 w-4 shrink-0 text-emo-hot" />
                    <span>
                      <span className="block font-medium text-night-text">{h.name}</span>
                      <span className="block text-xs text-night-sub">{h.desc}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-night-sub">감정 단어는 아래에서 직접 골라도 되고, 고르지 않아도 괜찮아.</p>
          </div>
        )}
      </div>
    </div>
  );
}
