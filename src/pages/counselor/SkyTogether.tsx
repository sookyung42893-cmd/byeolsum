import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Pause, Pencil, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import StarField from '../../components/StarField';
import { SKY_H, SKY_W, skyX, skyY } from '../../components/MiniSky';
import { PostcardFront } from '../../components/PostcardCard';
import { SparkleStar } from '../../components/Sparkle';
import { colorOf, emotionLabel } from '../../data/emotions';
import { spreadPoints, starOpacity, starRadius } from '../../lib/sky';
import { formatDate, formatDateTime } from '../../lib/dates';
import { NAME_MAX, TO_NEXT_ME_MAX, buildTimeline, constellationWords, makePostcard, nameOf, setConstellationName, stepMs, timeLabel } from '../../lib/planetarium';
import type { CheckIn, Student } from '../../types';
import { josa } from '../../lib/engagement';

const DUST = (() => {
  let s = 42;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => ({ x: rand() * SKY_W, y: rand() * SKY_H, r: 0.4 + rand() * 0.9, o: 0.1 + rand() * 0.3 }));
})();

function usePrefersReducedMotion() {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return reduced;
}

/** 다섯 갈래 별 (용기의 별) */
function courageStarPath(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  });
  return `M ${pts.join(' L ')} Z`;
}

/** 재생 중 누른 별의 기록 (크게) */
function StarDetail({ c, onClose, onResume, finished }: { c: CheckIn; onClose: () => void; onResume: () => void; finished: boolean }) {
  const { db } = useApp();
  const uses = db.strategyUses.filter((u) => u.checkInId === c.id);
  return (
    <div role="dialog" aria-label={`${emotionLabel(c)} 별의 기록`} className="absolute inset-x-[8%] top-[12%] z-20 rounded-3xl border border-night-line bg-night-card/95 p-6 shadow-2xl backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-3xl font-medium" style={{ color: colorOf(c) }}>
            {emotionLabel(c)}
          </p>
          <p className="mt-1 text-lg text-night-sub">
            {timeLabel(c.timestamp)} · {formatDateTime(c.timestamp)} · 강도 {c.intensity}
            {c.bodyLocation && ` · ${c.bodyLocation}`}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-1 text-night-sub hover:text-night-text">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-4 text-xl leading-relaxed text-night-text">{c.situation || '(상황 메모 없음)'}</p>
      {uses.length > 0 && (
        <div className="mt-4 space-y-1.5 border-t border-night-line pt-4">
          <p className="text-sm text-night-sub">썼던 기술</p>
          {uses.map((u) => (
            <p key={u.id} className="flex items-center justify-between text-lg text-night-text">
              {u.strategy}
              <span className="tabular-nums text-night-sub">
                강도 {c.intensity} → {u.actualAfter}
              </span>
            </p>
          ))}
        </div>
      )}
      {!finished && (
        <button type="button" onClick={onResume} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-night-star px-5 py-2.5 font-medium text-night-bg hover:brightness-105">
          <Play aria-hidden="true" className="h-4 w-4" />
          이어서 재생
        </button>
      )}
    </div>
  );
}

/**
 * 회기에서 같이 보기: 플라네타리움 → 별자리 이름 짓기 → 엽서.
 * 학생과 함께 보는 화면이라 위기 기록·상담사 반응·사례개념화 같은 상담사 전용 정보는 보여주지 않는다.
 */
export default function SkyTogether() {
  const { db, session, updateDb } = useApp();
  const account = useCurrentAccount();
  const { studentId } = useParams();
  const student = db.students.find((s) => s.id === studentId && s.counselorId === account?.id);
  if (session?.role !== 'counselor' || !account) return <Navigate to="/" replace />;
  if (!student) return <Navigate to="/observatory" replace />;
  return <Planetarium key={student.id} student={student} db={db} updateDb={updateDb} />;
}

function Planetarium({ student, db, updateDb }: { student: Student; db: ReturnType<typeof useApp>['db']; updateDb: ReturnType<typeof useApp>['updateDb'] }) {
  const reduced = usePrefersReducedMotion();
  // 재생할 사건은 화면을 연 순간 기준으로 고정
  const [events] = useState(() => buildTimeline(db, student));
  const starEvents = useMemo(() => events.filter((e): e is Extract<typeof e, { kind: 'star' }> => e.kind === 'star'), [events]);
  // 별 자리는 처음부터 전부 정해 둔다 (떠오를 때 자리가 흔들리지 않게)
  const pos = useMemo(() => {
    const spread = spreadPoints(starEvents.map((e) => ({ x: skyX(e.checkIn.valence), y: skyY(e.checkIn.arousal) })));
    return new Map(starEvents.map((e, i) => [e.checkIn.id, spread[i]]));
  }, [starEvents]);

  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<CheckIn | null>(null);
  const total = events.length;
  const finished = idx >= total;

  // 이번 회기에 "같이 보기"를 열었다고 남긴다 (회기노트 "밤하늘 같이 봄" 자동 체크)
  useEffect(() => {
    const n = student.currentSession;
    updateDb((d) => ({
      ...d,
      students: d.students.map((s) => (s.id === student.id && !(s.skyTogetherSessions ?? []).includes(n) ? { ...s, skyTogetherSessions: [...(s.skyTogetherSessions ?? []), n] } : s)),
      sessionNotes: d.sessionNotes.map((x) => (x.studentId === student.id && x.session === n ? { ...x, viewedSkyTogether: true } : x)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 재생: 사건 하나씩 (0.8초, 전체 20초 안), 속도 1x/2x
  const timer = useRef<number>();
  useEffect(() => {
    if (!playing || finished) return;
    timer.current = window.setTimeout(() => setIdx((i) => i + 1), stepMs(total) / speed);
    return () => window.clearTimeout(timer.current);
  }, [playing, finished, idx, speed, total]);
  useEffect(() => {
    if (finished) setPlaying(false);
  }, [finished]);

  const shown = events.slice(0, idx);
  const latest = shown[shown.length - 1];
  const stars = shown.filter((e): e is Extract<typeof e, { kind: 'star' }> => e.kind === 'star').map((e) => e.checkIn);
  const courage = shown.filter((e) => e.kind === 'courage').length;

  // 별자리: 같은 감정 단어끼리 떠오른 순서대로
  const groups = useMemo(() => {
    const m = new Map<string, CheckIn[]>();
    for (const c of stars) m.set(c.emotionWord, [...(m.get(c.emotionWord) ?? []), c]);
    return [...m.entries()].filter(([, l]) => l.length >= 2);
  }, [stars]);

  const restart = () => {
    setSelected(null);
    setIdx(0);
    setPlaying(true);
  };

  /* ---------- 별자리 이름 짓기 ---------- */
  const [naming, setNaming] = useState<string | null>(null);
  const [nameText, setNameText] = useState('');
  const words = finished ? constellationWords(stars) : [];
  const recurring = finished
    ? (student.constellationNames ?? []).filter((n) => n.session < student.currentSession && words.includes(n.word))
    : [];
  const openNaming = (word: string) => {
    setNaming(word);
    setNameText(nameOf(student, word) ?? '');
  };
  const saveName = () => {
    if (!naming) return;
    const word = naming;
    updateDb((d) => setConstellationName(d, student.id, word, nameText, student.currentSession));
    setNaming(null);
  };

  /* ---------- 엽서 ---------- */
  const [postcardStep, setPostcardStep] = useState<'none' | 'pick' | 'saved'>('none');
  const [memorable, setMemorable] = useState<CheckIn | null>(null);
  const [toNextMe, setToNextMe] = useState('');
  const savePostcard = () => {
    const card = makePostcard(db, student, stars, memorable, toNextMe);
    updateDb((d) => ({ ...d, postcards: [...d.postcards.filter((p) => !(p.studentId === student.id && p.session === card.session)), card] }));
    setPostcardStep('saved');
  };
  const savedCard = db.postcards.find((p) => p.studentId === student.id && p.session === student.currentSession);
  const hadCard = Boolean(savedCard) && postcardStep === 'none';

  const pct = total ? Math.round((Math.min(idx, total) / total) * 100) : 100;

  return (
    <div className="theme-night relative min-h-screen bg-night-bg text-night-text">
      <StarField meteors={false} />
      <div className="relative mx-auto max-w-7xl px-[3%] py-6">
        <div className="mb-5 flex items-center justify-between">
          <Link to={`/observatory/${student.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-night-line px-3.5 py-2 text-sm text-night-sub hover:text-night-text">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            관측소로 돌아가기
          </Link>
          <p className="text-sm text-night-sub">회기에서 같이 보기 · {student.currentSession}회기</p>
        </div>

        <h1 className="text-3xl text-night-text">{student.name}의 지난 한 주 밤하늘</h1>
        <p className="mt-1 text-night-sub">
          {finished ? '다 떠올랐어. 새로 생긴 별자리에 이름을 지어 줄래?' : '지난 회기 뒤에 띄운 별이 시간 순서대로 떠올라. 별을 누르면 멈추고 그 별의 기록을 볼 수 있어.'}
        </p>

        <div className="mt-5 flex flex-col gap-6 lg:flex-row">
          <div className="min-w-0 flex-1">
            {/* 용기의 별 띠 */}
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-night-star/30 bg-[linear-gradient(90deg,#2A2440_0%,#161B3C_60%)] px-5 py-2.5">
              <span className="text-sm font-medium text-night-star">용기의 별 {courage}개</span>
              <span className="flex gap-1">
                {Array.from({ length: courage }, (_, i) => (
                  <svg key={i} viewBox="0 0 24 24" className={`h-6 w-6 ${i === courage - 1 && latest?.kind === 'courage' ? 'pl-courage-pop' : ''}`} aria-hidden="true">
                    <path d={courageStarPath(12, 12, 10)} fill="#F4C979" stroke="#FFE7B0" strokeWidth={1} />
                  </svg>
                ))}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-3xl border border-night-line bg-[radial-gradient(ellipse_at_top,#18204A_0%,#0B1026_70%)]">
              <svg viewBox={`0 0 ${SKY_W} ${SKY_H}`} className="block w-full" role="group" aria-label={`지난 한 주 밤하늘, 별 ${stars.length}개`}>
                {DUST.map((d, i) => (
                  <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#EEF0FF" opacity={d.o} aria-hidden="true" />
                ))}
                <g aria-hidden="true" stroke="#222A55" strokeDasharray="2 6">
                  <line x1={SKY_W / 2} y1={20} x2={SKY_W / 2} y2={SKY_H - 20} />
                  <line x1={20} y1={SKY_H / 2} x2={SKY_W - 20} y2={SKY_H / 2} />
                </g>

                {/* 별자리 선: 같은 감정 별이 두 번째로 뜨는 순간 이어진다 */}
                {groups.map(([word, list]) => {
                  const pts = list.map((c) => pos.get(c.id)!);
                  const unnamed = finished && !nameOf(student, word);
                  return (
                    <g key={`${word}-${list.length}`}>
                      <polyline
                        points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke={colorOf(list[list.length - 1])}
                        strokeWidth={unnamed ? 2.2 : 1.6}
                        strokeOpacity={0.7}
                        className={`${reduced ? '' : 'pl-line-draw'} ${unnamed ? 'pl-name-me' : ''}`}
                        aria-hidden="true"
                      />
                      {finished && (
                        // 누르기 쉬운 넓은 선 (별자리 이름 짓기)
                        <polyline
                          points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={18}
                          className="cursor-pointer"
                          role="button"
                          tabIndex={0}
                          aria-label={`${nameOf(student, word) ?? `${word} 별자리`} 이름 ${nameOf(student, word) ? '바꾸기' : '짓기'}`}
                          onClick={() => openNaming(word)}
                          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openNaming(word)}
                        />
                      )}
                    </g>
                  );
                })}

                {stars.map((c) => {
                  const p = pos.get(c.id)!;
                  const r = starRadius(c.intensity);
                  const color = colorOf(c);
                  return (
                    <g
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${emotionLabel(c)}, 강도 ${c.intensity}, ${timeLabel(c.timestamp)}`}
                      className={`sky-star cursor-pointer ${reduced ? '' : 'pl-star-in'}`}
                      style={{ '--focus-color': color } as CSSProperties}
                      onClick={() => {
                        setPlaying(false);
                        setSelected(c);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPlaying(false);
                          setSelected(c);
                        }
                      }}
                    >
                      <circle cx={p.x} cy={p.y} r={Math.max(r * 1.4, 12)} fill="transparent" />
                      <SparkleStar cx={p.x} cy={p.y} r={r * 3.4} color={color} opacity={starOpacity(c.intensity)} glow={c.intensity >= 5 ? 1 : 0.6} />
                    </g>
                  );
                })}
              </svg>

              {/* 별똥별을 쓴 시점: 하늘을 한 번 가로지른다 */}
              {latest?.kind === 'meteor' && !reduced && <span key={latest.id} aria-hidden="true" className="pl-meteor" />}

              {/* 이름 지은 별자리 이름 (HTML이라 작아지지 않음) */}
              {groups.map(([word, list]) => {
                const name = nameOf(student, word);
                const last = pos.get(list[list.length - 1].id)!;
                const label = name ?? (finished ? '이름을 지어줘' : null);
                if (!label) return null;
                return (
                  <button
                    key={word}
                    type="button"
                    onClick={() => openNaming(word)}
                    className={`absolute -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${name ? 'bg-night-bg/80' : 'border border-dashed border-night-star/70 bg-night-bg/80 text-night-star'} ${!name && !reduced ? 'pl-name-tag' : ''}`}
                    style={{ left: `${(last.x / SKY_W) * 100}%`, top: `calc(${(last.y / SKY_H) * 100}% + 12px)`, color: name ? colorOf(list[list.length - 1]) : undefined }}
                  >
                    {label}
                  </button>
                );
              })}

              {selected && <StarDetail c={selected} finished={finished} onClose={() => setSelected(null)} onResume={() => {
                setSelected(null);
                setPlaying(true);
              }} />}

              {total === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-center">
                  <p className="text-xl text-night-text">지난 회기 뒤로 띄운 별이 아직 없어.</p>
                </div>
              )}
            </div>

            {/* 시간 표시줄 + 재생 버튼 */}
            <div className="mt-4 rounded-2xl border border-night-line bg-night-card px-5 py-4">
              <div className="flex items-center gap-4">
                <p aria-live="polite" className="min-w-[11rem] font-display text-xl text-night-text">
                  {latest ? timeLabel(latest.at) : '시작'}
                  {latest?.kind === 'meteor' && <span className="ml-2 text-sm text-emo-hot">별똥별</span>}
                  {latest?.kind === 'courage' && <span className="ml-2 text-sm text-night-star">용기의 별</span>}
                </p>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-night-line" aria-hidden="true">
                  <div className="h-full bg-night-star transition-[width] duration-300" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-sm tabular-nums text-night-sub">
                  {Math.min(idx, total)} / {total}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (finished ? restart() : setPlaying((p) => !p))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-night-star px-4 py-2 text-sm font-medium text-night-bg hover:brightness-105"
                >
                  {playing ? <Pause aria-hidden="true" className="h-4 w-4" /> : <Play aria-hidden="true" className="h-4 w-4" />}
                  {playing ? '일시정지' : finished ? '다시 재생' : '재생'}
                </button>
                <button type="button" onClick={restart} className="inline-flex items-center gap-1.5 rounded-xl border border-night-line px-4 py-2 text-sm text-night-text hover:bg-night-line/50">
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  처음부터
                </button>
                <div role="group" aria-label="재생 속도" className="ml-auto flex rounded-xl border border-night-line p-0.5">
                  {([1, 2] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={speed === s}
                      onClick={() => setSpeed(s)}
                      className={`rounded-lg px-3 py-1.5 text-sm ${speed === s ? 'bg-night-line text-night-text' : 'text-night-sub'}`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 오른쪽: 별자리 이름 · 회기 마치기 */}
          <aside className="w-full shrink-0 space-y-4 lg:w-80">
            <section className="rounded-2xl border border-night-line bg-night-card p-5">
              <h2 className="font-sans text-base font-medium text-night-text">이번에 생긴 별자리</h2>
              {!finished ? (
                <p className="mt-1 text-sm text-night-sub">재생이 끝나면 여기서 이름을 지을 수 있어.</p>
              ) : words.length === 0 ? (
                <p className="mt-1 text-sm text-night-sub">이번엔 같은 마음이 두 번 뜬 별자리가 없어.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {words.map((w) => {
                    const name = nameOf(student, w);
                    return (
                      <li key={w}>
                        {naming === w ? (
                          <div className="rounded-xl bg-night-bg/60 p-3">
                            <label htmlFor="constellation-name" className="text-xs text-night-sub">
                              {w} 별자리 이름 ({NAME_MAX}자까지)
                            </label>
                            <input
                              id="constellation-name"
                              autoFocus
                              maxLength={NAME_MAX}
                              value={nameText}
                              placeholder="예: 단톡방 자리, 월요병 자리"
                              onChange={(e) => setNameText(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && saveName()}
                              className="mt-1 w-full rounded-lg border border-night-line bg-night-bg px-3 py-2 text-night-text outline-none placeholder:text-night-sub/70 focus:border-night-star"
                            />
                            <div className="mt-2 flex gap-2">
                              <button type="button" onClick={saveName} disabled={!nameText.trim()} className="inline-flex items-center gap-1 rounded-lg bg-night-star px-3 py-1.5 text-xs font-medium text-night-bg disabled:opacity-40">
                                <Check aria-hidden="true" className="h-3.5 w-3.5" />
                                이름 붙이기
                              </button>
                              <button type="button" onClick={() => setNaming(null)} className="rounded-lg px-2 py-1.5 text-xs text-night-sub">
                                취소
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" onClick={() => openNaming(w)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-night-line/50">
                            <span className="min-w-0 flex-1">
                              <span className={`block ${name ? 'text-night-text' : 'text-night-star'}`}>{name ?? '이름을 지어줘'}</span>
                              <span className="block text-xs text-night-sub">{josa(w, '이', '가')} 두 번 넘게 뜬 별자리</span>
                            </span>
                            <Pencil aria-hidden="true" className="h-4 w-4 shrink-0 text-night-sub" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {recurring.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-night-line pt-3">
                  {recurring.map((n) => (
                    <li key={n.word} className="flex items-center gap-1.5 text-sm text-night-text">
                      <Sparkles aria-hidden="true" className="h-4 w-4 text-night-star" />
                      {josa(n.name, '이', '가')} 이번 주에도 떴어
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {finished && (
              <section className="rounded-2xl border border-night-star/40 bg-night-card p-5">
                <h2 className="font-sans text-base font-medium text-night-text">이번 주 밤하늘 엽서</h2>
                {postcardStep === 'none' && (
                  <>
                    <p className="mt-1 text-sm text-night-sub">
                      {hadCard ? `${student.currentSession}회기 엽서가 이미 있어. 다시 만들면 새 엽서로 바뀌어.` : '회기를 마치면 이번 주 밤하늘이 엽서 한 장으로 엽서함에 저장돼.'}
                    </p>
                    <button type="button" onClick={() => setPostcardStep('pick')} className="mt-3 w-full rounded-xl bg-night-star px-4 py-2.5 font-medium text-night-bg hover:brightness-105">
                      회기 마치기
                    </button>
                  </>
                )}
                {postcardStep === 'pick' && (
                  <div className="mt-2">
                    <p className="text-sm text-night-text">이번 주에 제일 기억나는 별을 하나 골라줘</p>
                    <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                      {stars.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            aria-pressed={memorable?.id === c.id}
                            onClick={() => setMemorable(c)}
                            className={`w-full rounded-lg px-2.5 py-1.5 text-left text-sm ${memorable?.id === c.id ? 'bg-night-star/20 text-night-text' : 'text-night-text hover:bg-night-line/50'}`}
                          >
                            <span className="text-night-sub">{formatDate(c.timestamp)}</span> {emotionLabel(c)}
                            {c.situation && <span className="block truncate text-xs text-night-sub">{c.situation}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <label htmlFor="to-next-me" className="mt-4 block text-sm text-night-text">
                      다음 주의 나에게 <span className="text-night-sub">(한 줄, 안 써도 돼)</span>
                    </label>
                    <input
                      id="to-next-me"
                      value={toNextMe}
                      maxLength={TO_NEXT_ME_MAX}
                      onChange={(e) => setToNextMe(e.target.value)}
                      placeholder="예: 단톡방에 먼저 말 걸어보기"
                      className="mt-1.5 w-full rounded-lg border border-night-line bg-night-bg/60 px-3 py-2 text-sm text-night-text placeholder:text-night-sub/70"
                    />
                    <p className="mt-1 text-right text-xs text-night-sub" aria-live="polite">
                      {toNextMe.length} / {TO_NEXT_ME_MAX}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={savePostcard} className="flex-1 rounded-xl bg-night-star px-3 py-2 text-sm font-medium text-night-bg hover:brightness-105">
                        {memorable ? '이 별로 엽서 만들기' : '고르지 않고 엽서 만들기'}
                      </button>
                      <button type="button" onClick={() => setPostcardStep('none')} className="rounded-xl px-3 py-2 text-sm text-night-sub">
                        취소
                      </button>
                    </div>
                  </div>
                )}
                {postcardStep === 'saved' && savedCard && (
                  <div className="mt-2 space-y-2">
                    <div className="rounded-md bg-[#FBFAF6] p-[2%] shadow-lg">
                      <div className="aspect-[3/2]">
                        <PostcardFront card={savedCard} small />
                      </div>
                    </div>
                    <p className="text-sm text-night-text">엽서함에 저장했어. 학생 화면 "엽서함"에서 언제든 다시 볼 수 있어.</p>
                  </div>
                )}
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
