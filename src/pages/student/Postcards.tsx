import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useApp, useCurrentStudent } from '../../context/AppContext';
import MiniSky from '../../components/MiniSky';
import { formatDate } from '../../lib/dates';
import { stationOfSession, TOTAL_SESSIONS } from '../../data/planets';
import type { Postcard } from '../../types';

/** 엽서 한 장 */
function PostcardView({ card, big = false }: { card: Postcard; big?: boolean }) {
  const named = card.constellations.filter((c) => c.name);
  return (
    <article aria-label={`${card.session}회기 엽서`} className={`rounded-3xl border border-night-star/30 bg-[linear-gradient(160deg,#1E2550_0%,#151B3A_65%)] shadow-xl ${big ? 'p-6' : 'p-5'}`}>
      <header className="flex items-baseline justify-between gap-3">
        <p className={`font-display text-night-star ${big ? 'text-3xl' : 'text-2xl'}`}>{card.session}회기</p>
        <p className="text-sm text-night-sub">
          {formatDate(card.date + 'T00:00:00')} · {stationOfSession(card.session).name}
        </p>
      </header>
      <div className="mt-4">
        <MiniSky stars={card.stars} names={Object.fromEntries(card.constellations.map((c) => [c.word, c.name]))} label={`${card.session}회기 그 주의 밤하늘, 별 ${card.stars.length}개`} />
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-xl bg-night-bg/50 px-3 py-2">
          <dt className="text-xs text-night-sub">띄운 별</dt>
          <dd className="mt-0.5 text-night-text">{card.stars.length}개</dd>
        </div>
        <div className="rounded-xl bg-night-bg/50 px-3 py-2">
          <dt className="text-xs text-night-sub">이름 지은 별자리</dt>
          <dd className="mt-0.5 text-night-text">{named.length ? named.map((c) => c.name).join(', ') : '-'}</dd>
        </div>
        <div className="rounded-xl bg-night-bg/50 px-3 py-2">
          <dt className="text-xs text-night-sub">용기의 별</dt>
          <dd className="mt-0.5 text-night-text">{card.courage}개</dd>
        </div>
      </dl>
      {card.memorable && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-night-bg/50 px-4 py-3 text-night-text">
          <Sparkles aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-night-star" />
          <span>
            <span className="block text-xs text-night-sub">제일 기억나는 별 · {formatDate(card.memorable.date)}</span>
            {card.memorable.word}
            {card.memorable.situation && ` — ${card.memorable.situation}`}
          </span>
        </p>
      )}
    </article>
  );
}

/**
 * 엽서함: 회기마다 한 장씩 쌓이는 "이번 주 밤하늘 엽서". 앱 안에서만 보관 (이미지 내려받기 없음).
 * ?replay=1 (별빛 행성): 지금까지의 엽서를 처음부터 차례로 넘겨 본다.
 */
export default function PostcardsPage() {
  const { db } = useApp();
  const student = useCurrentStudent()!;
  const [params] = useSearchParams();
  const replay = params.get('replay') === '1';
  const cards = db.postcards.filter((p) => p.studentId === student.id).sort((a, b) => a.session - b.session);
  // 보통은 가장 최근 엽서부터, 다시 보기는 첫 엽서부터
  const [i, setI] = useState(() => (replay ? 0 : Math.max(0, cards.length - 1)));
  const card = cards[Math.min(i, cards.length - 1)];
  const lastSession = student.currentSession >= TOTAL_SESSIONS;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl text-night-text">{replay ? '지금까지의 엽서 다시 보기' : '엽서함'}</h1>
        <p className="mt-2 text-night-sub">
          {replay ? '첫 회기부터 지금까지, 회기마다 남긴 밤하늘을 차례로 넘겨 봐.' : '회기를 마칠 때마다 그 주의 밤하늘이 엽서 한 장으로 쌓여. 엽서는 별숨 안에만 보관돼.'}
        </p>
      </header>

      {cards.length === 0 ? (
        <p className="rounded-2xl border border-night-line bg-night-card p-6 text-night-sub">아직 엽서가 없어. 회기에서 선생님과 밤하늘을 같이 보고 나면 첫 엽서가 생겨.</p>
      ) : (
        <>
          <div key={card.id} className="motion-safe:animate-[fadein_0.4s_ease-out]">
            <PostcardView card={card} big={replay} />
          </div>
          <nav aria-label="엽서 넘기기" className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setI((v) => Math.max(0, v - 1))}
              disabled={i <= 0}
              className="inline-flex items-center gap-1 rounded-xl border border-night-line px-4 py-2.5 text-night-text hover:bg-night-line/50 disabled:opacity-40"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              이전 엽서
            </button>
            <p className="text-sm tabular-nums text-night-sub" aria-live="polite">
              {Math.min(i, cards.length - 1) + 1} / {cards.length}
            </p>
            <button
              type="button"
              onClick={() => setI((v) => Math.min(cards.length - 1, v + 1))}
              disabled={i >= cards.length - 1}
              className="inline-flex items-center gap-1 rounded-xl border border-night-line px-4 py-2.5 text-night-text hover:bg-night-line/50 disabled:opacity-40"
            >
              다음 엽서
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </nav>
          {!replay && cards.length > 1 && (
            <ol className="flex flex-wrap gap-2" aria-label="회기별 엽서">
              {cards.map((c, k) => (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-current={k === i ? 'true' : undefined}
                    onClick={() => setI(k)}
                    className={`rounded-full px-3 py-1 text-sm ${k === i ? 'bg-night-star text-night-bg' : 'border border-night-line text-night-sub hover:text-night-text'}`}
                  >
                    {c.session}회기
                  </button>
                </li>
              ))}
            </ol>
          )}
          {lastSession && !replay && (
            <Link to="/student/postcards?replay=1" className="inline-flex items-center gap-1.5 text-sm text-night-star underline-offset-4 hover:underline">
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              지금까지의 엽서 처음부터 다시 보기
            </Link>
          )}
        </>
      )}
    </div>
  );
}
