import { useMemo } from 'react';
import { colorOf } from '../data/emotions';
import { spreadPoints, starOpacity, starRadius } from '../lib/sky';
import { SparkleStar } from './Sparkle';
import type { PostcardStar } from '../types';

/** 밤하늘과 같은 그리기 단위 (화면 크기와 무관하게 늘고 준다) */
export const SKY_W = 760;
export const SKY_H = 540;
const PAD = 40;
export const skyX = (v: number) => PAD + ((v + 1) / 2) * (SKY_W - 2 * PAD);
export const skyY = (a: number) => PAD + ((1 - a) / 2) * (SKY_H - 2 * PAD);

const DUST = (() => {
  let s = 77;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 70 }, () => ({ x: rand() * SKY_W, y: rand() * SKY_H, r: 0.4 + rand() * 0.9, o: 0.1 + rand() * 0.3 }));
})();

/**
 * 엽서 속 작은 밤하늘 (읽기 전용). 같은 감정 단어끼리 선으로 잇고, 이름 지은 별자리는 이름을 적는다.
 */
export default function MiniSky({ stars, names = {}, label }: { stars: PostcardStar[]; names?: Record<string, string | undefined>; label: string }) {
  const pts = useMemo(() => {
    const spread = spreadPoints(stars.map((s) => ({ x: skyX(s.valence), y: skyY(s.arousal) })));
    return stars.map((s, i) => ({ ...s, x: spread[i].x, y: spread[i].y, color: colorOf({ valence: s.valence, arousal: s.arousal }) }));
  }, [stars]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof pts>();
    for (const p of pts) m.set(p.word, [...(m.get(p.word) ?? []), p]);
    return [...m.entries()].filter(([, l]) => l.length >= 2);
  }, [pts]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-night-line bg-[radial-gradient(ellipse_at_top,#18204A_0%,#0B1026_70%)]">
      <svg viewBox={`0 0 ${SKY_W} ${SKY_H}`} className="block w-full" role="img" aria-label={label}>
        {DUST.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#EEF0FF" opacity={d.o} />
        ))}
        <g stroke="#222A55" strokeDasharray="2 6">
          <line x1={SKY_W / 2} y1={PAD / 2} x2={SKY_W / 2} y2={SKY_H - PAD / 2} />
          <line x1={PAD / 2} y1={SKY_H / 2} x2={SKY_W - PAD / 2} y2={SKY_H / 2} />
        </g>
        {groups.map(([word, list]) => (
          <polyline key={word} points={list.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={list[list.length - 1].color} strokeWidth={1.4} strokeOpacity={0.55} />
        ))}
        {pts.map((p, i) => (
          <SparkleStar key={i} cx={p.x} cy={p.y} r={starRadius(p.intensity) * 3.4} color={p.color} opacity={starOpacity(p.intensity)} glow={p.intensity >= 5 ? 1 : 0.6} />
        ))}
      </svg>
      {/* 이름 지은 별자리: 마지막 별 옆에 이름 (글자는 HTML로, 작아지지 않게) */}
      {groups.map(([word, list]) => {
        const name = names[word];
        if (!name) return null;
        const last = list[list.length - 1];
        return (
          <span
            key={word}
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-night-bg/80 px-2 py-0.5 text-[11px] font-medium"
            style={{ left: `${(last.x / SKY_W) * 100}%`, top: `calc(${(last.y / SKY_H) * 100}% + 10px)`, color: last.color }}
          >
            {name}
          </span>
        );
      })}
    </div>
  );
}
