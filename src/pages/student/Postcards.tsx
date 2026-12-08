import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { useApp, useCurrentStudent } from '../../context/AppContext';
import PostcardCard, { PostcardFront } from '../../components/PostcardCard';
import { TOTAL_SESSIONS } from '../../data/planets';
import type { Postcard } from '../../types';

/** 크게 열어 보기: 좌우 화살표·스와이프·키보드로 넘기고, 누르면 뒤집힌다 */
function Viewer({ cards, start, title, onClose }: { cards: Postcard[]; start: number; title: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [flipped, setFlipped] = useState(false);
  const downX = useRef<number | null>(null);
  const swiped = useRef(false);
  const go = (d: number) => {
    setI((v) => Math.min(cards.length - 1, Math.max(0, v + d)));
    setFlipped(false);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  const card = cards[i];
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05081A]/90 px-4 py-6 backdrop-blur-sm">
      <div className="flex w-full max-w-[900px] items-center justify-between pb-3">
        <p className="font-display text-xl text-night-text">{title}</p>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-2 text-night-sub hover:text-night-text">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <div
        className="w-full max-w-[900px] touch-pan-y"
        onPointerDown={(e) => {
          downX.current = e.clientX;
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          if (downX.current === null) return;
          const dx = e.clientX - downX.current;
          downX.current = null;
          if (Math.abs(dx) > 50) {
            swiped.current = true;
            go(dx < 0 ? 1 : -1);
          }
        }}
      >
        <div key={card.id} className="motion-safe:animate-[fadein_0.35s_ease-out]">
          <PostcardCard
            card={card}
            flipped={flipped}
            onFlip={() => {
              // 스와이프로 넘긴 직후의 클릭은 뒤집지 않는다
              if (swiped.current) {
                swiped.current = false;
                return;
              }
              setFlipped((f) => !f);
            }}
          />
        </div>
      </div>
      <div className="mt-4 flex w-full max-w-[900px] items-center justify-between">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="이전 엽서" className="rounded-full border border-night-line p-3 text-night-text hover:bg-night-line/50 disabled:opacity-30">
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <p className="text-sm text-night-sub" aria-live="polite">
          {card.session}회기 · {i + 1} / {cards.length} · 엽서를 누르면 뒤집혀
        </p>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={i === cards.length - 1}
          aria-label="다음 엽서"
          className="rounded-full border border-night-line p-3 text-night-text hover:bg-night-line/50 disabled:opacity-30"
        >
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

/** 기울어진 각도 (엽서마다 조금씩 다르게) */
const tilt = (k: number) => [-7, 5, -3, 8, -5, 3, -8, 6][k % 8];

/**
 * 엽서함: 회기마다 한 장씩 받은 "이번 주 밤하늘 엽서"가 기울어진 채 겹쳐 쌓인다 (최신 엽서가 맨 위).
 * 앱 안에서만 보관 (이미지 내려받기 없음).
 * ?replay=1 (별빛 행성): 지금까지의 엽서를 처음부터 차례로 넘겨 본다.
 */
export default function PostcardsPage() {
  const { db } = useApp();
  const student = useCurrentStudent()!;
  const [params, setParams] = useSearchParams();
  const replay = params.get('replay') === '1';
  const cards = db.postcards.filter((p) => p.studentId === student.id).sort((a, b) => a.session - b.session);
  const [open, setOpen] = useState<number | null>(() => (replay && cards.length ? 0 : null));
  const received = new Set(cards.map((c) => c.session));
  const missing = Array.from({ length: TOTAL_SESSIONS }, (_, k) => k + 1).filter((n) => !received.has(n));
  const nextSession = missing.find((n) => n >= student.currentSession);
  const n = cards.length;
  const step = n > 1 ? Math.min(14, 54 / (n - 1)) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <h1 className="text-3xl text-night-text">엽서함</h1>
        <p className="mt-2 text-night-sub">회기를 마칠 때마다 그 주의 밤하늘이 엽서 한 장으로 도착해. 엽서를 누르면 크게 볼 수 있어.</p>
      </header>

      {n === 0 ? (
        <p className="rounded-2xl border border-dashed border-night-line p-6 text-night-sub">아직 받은 엽서가 없어. 회기에서 선생님과 밤하늘을 같이 보고 나면 첫 엽서가 도착해.</p>
      ) : (
        // 겹쳐 쌓인 엽서 (오래된 것부터 깔고, 최신 엽서가 맨 위)
        <ol aria-label={`받은 엽서 ${n}장`} className="relative mx-auto aspect-[2/1] w-full max-w-[680px]">
          {cards.map((c, k) => (
            <li
              key={c.id}
              className="absolute top-[8%] w-[46%] transition-transform duration-200 hover:z-50 motion-safe:hover:-translate-y-3"
              style={{ left: `${k * step}%`, zIndex: k + 1 }}
            >
              <button
                type="button"
                onClick={() => setOpen(k)}
                aria-label={`${c.session}회기 엽서 크게 보기`}
                className="block w-full rounded-md bg-[#FBFAF6] p-[2.5%] shadow-[0_8px_22px_rgba(0,0,0,0.5)]"
                style={{ transform: `rotate(${tilt(k)}deg)` }}
              >
                <div className="aspect-[3/2]">
                  <PostcardFront card={c} small />
                </div>
              </button>
            </li>
          ))}
        </ol>
      )}

      {/* 아직 받지 않은 엽서 자리 */}
      {missing.length > 0 && (
        <section aria-labelledby="empty-title" className="mx-auto max-w-[680px]">
          <h2 id="empty-title" className="font-sans text-sm font-medium text-night-sub">
            아직 받지 않은 엽서
          </h2>
          <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {missing.map((s) => (
              <li key={s} className="flex aspect-[3/2] items-center justify-center rounded-md border-2 border-dashed border-night-line px-2 text-center text-[11px] leading-snug text-night-sub">
                {s === nextSession ? `${s}회기 엽서는 다음 회기에` : `${s}회기`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {student.currentSession >= TOTAL_SESSIONS && n > 0 && (
        <button type="button" onClick={() => setOpen(0)} className="inline-flex items-center gap-1.5 text-sm text-night-star underline-offset-4 hover:underline">
          <Sparkles aria-hidden="true" className="h-4 w-4" />
          지금까지의 엽서 처음부터 다시 보기
        </button>
      )}

      {open !== null && cards[open] && (
        <Viewer
          cards={cards}
          start={open}
          title={replay ? '지금까지의 엽서 다시 보기' : '엽서'}
          onClose={() => {
            setOpen(null);
            if (replay) setParams({}, { replace: true });
          }}
        />
      )}
    </div>
  );
}
