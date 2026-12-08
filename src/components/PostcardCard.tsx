import { useId, useMemo } from 'react';
import { colorOf } from '../data/emotions';
import { stationOfSession } from '../data/planets';
import { spreadPoints, starOpacity, starRadius } from '../lib/sky';
import { SparkleStar } from './Sparkle';
import { SKY_W, skyX, skyY } from './MiniSky';
import { josa } from '../lib/engagement';
import type { Postcard } from '../types';

const HAND = { fontFamily: "'Gaegu', 'Gowun Batang', cursive" };

const md = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * 엽서에 들어갈 별 영역: 별들이 있는 범위 + 여백 15%, 엽서 비율(3:2)에 맞춰 넓힌다.
 * 별이 한쪽에 몰려 있어도 엽서를 채우게 확대한다.
 */
function useCrop(card: Postcard) {
  return useMemo(() => {
    const spread = spreadPoints(card.stars.map((s) => ({ x: skyX(s.valence), y: skyY(s.arousal) })));
    const pts = card.stars.map((s, i) => ({ ...s, x: spread[i].x, y: spread[i].y, color: colorOf({ valence: s.valence, arousal: s.arousal }) }));
    if (pts.length === 0) return { pts, box: { x: 0, y: 0, w: SKY_W, h: SKY_W / 1.5 }, k: 1 };
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    let w = Math.max(Math.max(...xs) - Math.min(...xs), 140);
    let h = Math.max(Math.max(...ys) - Math.min(...ys), 90);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    w *= 1.3; // 양옆 여백 15%씩
    h *= 1.3;
    if (w / h > 1.5) h = w / 1.5;
    else w = h * 1.5;
    return { pts, box: { x: cx - w / 2, y: cy - h / 2, w, h }, k: Math.max(0.42, Math.min(1, w / SKY_W)) };
  }, [card]);
}

/** 우표 속 행성 (그 회기의 정거장 색) */
function StampPlanet({ session }: { session: number }) {
  const st = stationOfSession(session);
  const id = useId().replace(/:/g, '');
  if (st.kind === 'courage') {
    return (
      <g>
        {[
          [-6, 2, 11, '#A98BFF'],
          [6, -4, 10, '#FF9AC8'],
          [2, 6, 9, '#D9B8FF'],
        ].map(([dx, dy, r, c], i) => (
          <circle key={i} cx={30 + (dx as number)} cy={26 + (dy as number)} r={r as number} fill={c as string} opacity={0.75} />
        ))}
        <circle cx={30} cy={26} r={2.2} fill="#FFF3DC" />
      </g>
    );
  }
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-p`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="0.35" stopColor={st.color} />
          <stop offset="1" stopColor="#1A1F45" />
        </radialGradient>
      </defs>
      {st.planetId === 4 && <ellipse cx={30} cy={26} rx={20} ry={5} fill="none" stroke={st.color} strokeWidth={1.6} transform="rotate(-14 30 26)" opacity={0.9} />}
      <circle cx={30} cy={26} r={13} fill={`url(#${id}-p)`} />
    </g>
  );
}

/** 톱니 테두리 우표 + 살짝 겹친 둥근 소인 */
function Stamp({ card, className, ink = '#E8E2D2', fullDate = false }: { card: Postcard; className: string; ink?: string; fullDate?: boolean }) {
  const id = useId().replace(/:/g, '');
  const st = stationOfSession(card.session);
  const holes = [];
  for (let x = 3; x <= 57; x += 6) holes.push([x, 0], [x, 72]);
  for (let y = 3; y <= 69; y += 6) holes.push([0, y], [60, y]);
  return (
    <div className={`pointer-events-none absolute ${className}`}>
      <svg viewBox="0 0 60 72" className="block w-full drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)]" aria-hidden="true">
        <defs>
          <mask id={`${id}-m`}>
            <rect width="60" height="72" fill="white" />
            {holes.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={2.1} fill="black" />
            ))}
          </mask>
        </defs>
        <g mask={`url(#${id}-m)`}>
          <rect width="60" height="72" fill="#F7F1E3" />
          <rect x="5" y="5" width="50" height="62" fill="#141A3D" />
          <StampPlanet session={card.session} />
          <text x="30" y="53" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#F4C979">
            {card.session}회기
          </text>
          <text x="30" y="62" textAnchor="middle" fontSize="5.6" fill="#D8DCF5">
            {st.name}
          </text>
        </g>
      </svg>
      {/* 소인: 날짜가 적힌 점선 원, 우표 왼쪽 아래에 살짝 겹침 */}
      <svg viewBox="0 0 60 60" className="absolute -bottom-[34%] -left-[48%] w-[88%] -rotate-12 opacity-80" aria-hidden="true">
        <circle cx="30" cy="30" r="26" fill="none" stroke={ink} strokeWidth="1.4" strokeDasharray="3 2.4" />
        <circle cx="30" cy="30" r="20" fill="none" stroke={ink} strokeWidth="0.8" />
        <text x="30" y="27" textAnchor="middle" fontSize="6.5" fill={ink} letterSpacing="0.5">
          BYEOLSUM
        </text>
        <text x="30" y="37" textAnchor="middle" fontSize={fullDate ? 6.6 : 8.5} fontWeight="700" fill={ink}>
          {fullDate ? card.date.replace(/-/g, '.') : md(card.date + 'T00:00:00')}
        </text>
      </svg>
    </div>
  );
}

/** 엽서 앞면: 그 주 별 영역을 확대한 밤하늘 + 우표·소인. 좌표 점선·축 이름 없음 */
export function PostcardFront({ card, small = false }: { card: Postcard; small?: boolean }) {
  const { pts, box, k } = useCrop(card);
  const names = Object.fromEntries(card.constellations.map((c) => [c.word, c.name]));
  const groups = useMemo(() => {
    const m = new Map<string, typeof pts>();
    for (const p of pts) m.set(p.word, [...(m.get(p.word) ?? []), p]);
    return [...m.entries()].filter(([, l]) => l.length >= 2);
  }, [pts]);
  const dust = useMemo(() => {
    let s = card.session * 97 + 13;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 70 }, () => ({ x: box.x + rand() * box.w, y: box.y + rand() * box.h, r: (0.5 + rand()) * k, o: 0.12 + rand() * 0.35 }));
  }, [box, k, card.session]);

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[radial-gradient(ellipse_at_30%_20%,#22306A_0%,#121A45_45%,#080C24_100%)] ${small ? 'rounded-[2px]' : 'rounded-[3px]'}`}>
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" role="img" aria-label={`${card.session}회기 그 주의 밤하늘`}>
        {dust.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#EEF0FF" opacity={d.o} />
        ))}
        {groups.map(([word, list]) => (
          <polyline key={word} points={list.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={list[list.length - 1].color} strokeWidth={1.3 * k} strokeOpacity={0.5} />
        ))}
        {pts.map((p, i) => (
          <SparkleStar key={i} cx={p.x} cy={p.y} r={starRadius(p.intensity) * 3.4 * k} color={p.color} opacity={starOpacity(p.intensity)} glow={p.intensity >= 5 ? 1 : 0.6} />
        ))}
      </svg>
      {/* 이름 지은 별자리: 은은하게 (배경 없이 작은 글씨) */}
      {!small &&
        groups.map(([word, list]) => {
          const name = names[word];
          if (!name) return null;
          const last = list[list.length - 1];
          return (
            <span
              key={word}
              aria-hidden="true"
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-[11px] tracking-wide opacity-70 sm:text-xs"
              style={{ left: `${((last.x - box.x) / box.w) * 100}%`, top: `calc(${((last.y - box.y) / box.h) * 100}% + 12px)`, color: last.color, ...HAND, fontSize: undefined }}
            >
              {name}
            </span>
          );
        })}
      <Stamp card={card} className={small ? 'right-[4%] top-[5%] w-[16%]' : 'right-[4%] top-[5%] w-[13%] min-w-[64px]'} />
    </div>
  );
}

/** 이름 지은 별자리의 작은 손그림: 그 감정 별들을 점과 선으로 (갈색 잉크) */
function MiniShape({ card, word }: { card: Postcard; word: string }) {
  const pts = card.stars.filter((st) => st.word === word).map((st) => ({ x: skyX(st.valence), y: skyY(st.arousal) }));
  if (pts.length === 0) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
  const W = 40;
  const H = 24;
  const k = Math.min((W - 8) / span, (H - 8) / span) * (pts.length > 1 ? 1 : 0);
  const w = (Math.max(...xs) - minX) * k;
  const h = (Math.max(...ys) - minY) * k;
  const p = pts.map((q) => ({ x: (W - w) / 2 + (q.x - minX) * k, y: (H - h) / 2 + (q.y - minY) * k }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="inline-block h-[1.3em] w-[2.2em] shrink-0 align-middle" aria-hidden="true">
      {p.length > 1 && <polyline points={p.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#7A5A33" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />}
      {p.map((q, i) => (
        <circle key={i} cx={q.x} cy={q.y} r={i === p.length - 1 ? 2.3 : 1.8} fill="#7A5A33" />
      ))}
    </svg>
  );
}

const LABEL = 'text-[max(11px,1.75cqw)] leading-tight text-[#8A7650]';
const BODY = 'text-[max(11.5px,2.25cqw)] leading-snug';

/**
 * 엽서 뒷면: "이번 주의 내가 다음 주의 나에게 보내는 엽서".
 * 왼쪽 글면 (기억나는 별 · 통한 기술 · 이름 지은 별자리 · 다음 주의 나에게 · 용기 도장),
 * 오른쪽 주소면 (우표 + 날짜 소인 · 받는 사람/보낸 곳 · 관측소 신호 쪽지).
 * 글씨 크기는 엽서 폭(cqw)을 따라가고 휴대폰에서도 11px 아래로 내려가지 않는다.
 */
export function PostcardBack({ card }: { card: Postcard }) {
  const named = card.constellations.filter((c) => c.name);
  const station = stationOfSession(card.session);
  return (
    <div
      className="relative grid h-full w-full grid-cols-[1.12fr_1fr] overflow-hidden break-keep rounded-[3px] text-left text-[#3B3326]"
      style={{
        containerType: 'inline-size',
        backgroundColor: '#F6EFDF',
        backgroundImage: 'radial-gradient(rgba(120,100,60,0.06) 1px, transparent 1px), radial-gradient(rgba(120,100,60,0.05) 1px, transparent 1px)',
        backgroundSize: '7px 7px, 11px 11px',
        backgroundPosition: '0 0, 3px 5px',
      }}
    >
      {/* 왼쪽: 글면 */}
      <div className="flex min-h-0 flex-col gap-[max(4px,1.6cqw)] overflow-hidden border-r border-[#D9CDB2] px-[5%] py-[4%]" style={HAND}>
        <p className="text-[max(13px,3cqw)] font-bold leading-tight text-[#5A4A2E]">{card.session}회기 밤하늘에서</p>
        {card.memorable ? (
          <div>
            <p className={LABEL}>제일 기억나는 별 · {md(card.memorable.date)}</p>
            <p className={BODY}>
              <span className="font-bold">{card.memorable.word}</span>
              {card.memorable.situation && <span> — {card.memorable.situation}</span>}
            </p>
          </div>
        ) : (
          <p className={`${BODY} text-[#8A7650]`}>이번 주 별들을 같이 봤어.</p>
        )}
        {card.skill && (
          <div>
            <p className={LABEL}>이번 주 통한 기술</p>
            <p className={BODY}>
              <span className="font-bold">{josa(card.skill, '이', '가')}</span> 제일 도움 됐어
            </p>
          </div>
        )}
        {named.length > 0 && (
          <div>
            <p className={LABEL}>이름 지은 별자리</p>
            <ul className={`${BODY} flex flex-wrap gap-x-[1.2em]`}>
              {named.map((c) => (
                <li key={c.word} className="inline-flex items-center gap-[0.25em]">
                  <MiniShape card={card} word={c.word} />
                  {c.name}
                </li>
              ))}
            </ul>
          </div>
        )}
        {card.toNextMe && (
          <div>
            <p className={LABEL}>다음 주의 나에게</p>
            <p className="text-[max(13px,3.1cqw)] font-bold leading-tight text-[#4A3A20]">“{card.toNextMe}”</p>
          </div>
        )}
        {/* 용기의 별: 1개 이상일 때만 왼쪽 아래 작은 별 도장 */}
        {card.courage > 0 && (
          <div className="mt-auto flex flex-wrap gap-1.5" role="img" aria-label={`용기의 별 ${card.courage}개`}>
            {Array.from({ length: card.courage }, (_, i) => (
              <svg key={i} viewBox="0 0 30 30" className="h-[max(15px,3.2cqw)] w-[max(15px,3.2cqw)]" style={{ transform: `rotate(${i % 2 ? 8 : -10}deg)` }} aria-hidden="true">
                <circle cx="15" cy="15" r="13" fill="none" stroke="#C0392B" strokeWidth="1.4" opacity="0.75" />
                <path d="M15 5.5 L17.6 11.9 L24.5 12.3 L19.2 16.7 L20.9 23.4 L15 19.7 L9.1 23.4 L10.8 16.7 L5.5 12.3 L12.4 11.9 Z" fill="#C0392B" opacity="0.75" />
              </svg>
            ))}
          </div>
        )}
      </div>

      {/* 오른쪽: 주소면 — 우표·소인은 위, 주소 4줄은 아래, 쪽지는 빈 3~4번째 줄 위에 얹힌다 */}
      <div className="relative flex min-h-0 flex-col justify-end overflow-hidden px-[7%] pb-[5%]" style={HAND}>
        <Stamp card={card} className="right-[7%] top-[6%] w-[24%]" ink="#7D6B4C" fullDate />
        <div>
          {[`받는 사람 · 다음 주의 나에게`, `보낸 곳 · ${card.session}회기, ${station.name}에서`, '', ''].map((t, i) => (
            <div key={i} className="flex h-[max(22px,4.6cqw)] items-end border-b border-[#CDBF9F] pb-[2px]">
              <span className="truncate text-[max(11px,2.2cqw)] leading-none text-[#3B3326]">{t}</span>
            </div>
          ))}
        </div>
        {/* 관측소 신호 쪽지: 이 기간 가장 최근 반응 (없으면 숨김) */}
        {card.observatoryNote && (
          <div className="relative -mt-[max(34px,7cqw)] ml-auto w-[80%] rotate-[-4deg] rounded-[2px] bg-[#FFF8D6] px-[6%] py-[4%] shadow-[0_3px_8px_rgba(80,60,20,0.25)]">
            <span aria-hidden="true" className="absolute -top-[6px] left-1/2 h-[11px] w-[38%] -translate-x-1/2 rotate-2 bg-[#E9DFC2]/80" />
            <p className="text-[max(11px,2.2cqw)] leading-snug text-[#1F2D6B]">
              <span className="text-[#5566A8]">관측소에서 · </span>
              {card.observatoryNote.text}
            </p>
            <p className="mt-0.5 text-right text-[max(11px,1.7cqw)] text-[#5566A8]">— {card.observatoryNote.from}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 엽서 한 장 (뒤집기). 누르면 3D로 뒤집혀 뒷면, 다시 누르면 앞면.
 * 인화 사진처럼 얇은 흰 테두리와 약한 그림자. 움직임 줄이기 설정이면 뒤집는 동작 없이 바로 바뀐다.
 */
export default function PostcardCard({ card, flipped, onFlip }: { card: Postcard; flipped: boolean; onFlip: () => void }) {
  return (
    <button
      type="button"
      onClick={onFlip}
      aria-pressed={flipped}
      aria-label={`${card.session}회기 엽서 ${flipped ? '뒷면' : '앞면'}. 눌러서 뒤집기`}
      className="postcard-flip block w-full [perspective:1600px]"
    >
      <div className={`postcard-inner relative aspect-[3/2] w-full ${flipped ? 'is-flipped' : ''}`}>
        <div className="postcard-face absolute inset-0 rounded-md bg-[#FBFAF6] p-[1.6%] shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
          <PostcardFront card={card} />
        </div>
        <div className="postcard-face postcard-back absolute inset-0 rounded-md bg-[#FBFAF6] p-[1.6%] shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
          <PostcardBack card={card} />
        </div>
      </div>
    </button>
  );
}
