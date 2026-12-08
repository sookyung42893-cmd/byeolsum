import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Heart, Pause, Pencil, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import StarField from '../../components/StarField';
import { SKY_H, SKY_W, skyX, skyY } from '../../components/MiniSky';
import { PostcardFront } from '../../components/PostcardCard';
import { SparkleStar } from '../../components/Sparkle';
import { colorOf, emotionLabel } from '../../data/emotions';
import { spreadPoints, starOpacity, starRadius } from '../../lib/sky';
import { formatDate, formatDateTime } from '../../lib/dates';
import { NAME_MAX, TO_NEXT_ME_MAX, buildTimeline, constellationWords, makePostcard, nameOf, setConstellationName, stepMs, timeLabel, type PlanetEvent } from '../../lib/planetarium';
import { LENSES, type CheckIn, type DB, type Student } from '../../types';
import { josa, pickedStarOf } from '../../lib/engagement';

const DUST = (() => {
  let s = 42;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => ({ x: rand() * SKY_W, y: rand() * SKY_H, r: 0.4 + rand() * 0.9, o: 0.1 + rand() * 0.3 }));
})();

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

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

/* ---------------- 사건 정보 (카드 · 크게 보기 · 목록이 같이 쓴다) ---------------- */

/** 망원경 관측 메모(Q/A)에서 마지막으로 쓴 답 = 새로 쓴 생각 */
function newThought(note?: string) {
  const answers = (note ?? '')
    .split('\n')
    .filter((l) => l.startsWith('A. '))
    .map((l) => l.slice(3).trim())
    .filter(Boolean);
  return answers[answers.length - 1];
}

/** 별 하나의 기록: 망원경 관측(렌즈)과 다른 기술을 나눠서 */
function starFacts(db: DB, c: CheckIn) {
  const uses = db.strategyUses.filter((u) => u.checkInId === c.id);
  const lenses = uses.filter((u) => (LENSES as readonly string[]).includes(u.strategy));
  const others = uses.filter((u) => !(LENSES as readonly string[]).includes(u.strategy));
  return { lenses: lenses.map((u) => ({ id: u.id, lens: u.strategy, thought: newThought(u.note), after: u.actualAfter })), others: others.map((u) => ({ id: u.id, name: u.strategy, after: u.actualAfter })) };
}

function meteorFacts(db: DB, id: string) {
  const m = db.meteorSessions.find((x) => x.id === id);
  const r = m?.readings ?? [];
  if (r.length < 2) return null;
  return { start: r[0].intensity, end: r[r.length - 1].intensity, minutes: r[r.length - 1].minute - r[0].minute };
}

/** 목록 한 줄: 시간 · 감정 단어 · 상황 앞부분 */
function eventLine(db: DB, e: PlanetEvent) {
  if (e.kind === 'star') return { word: emotionLabel(e.checkIn), rest: e.checkIn.situation.trim(), color: colorOf(e.checkIn) };
  if (e.kind === 'meteor') {
    const f = meteorFacts(db, e.id);
    return { word: '별똥별', rest: f ? `강도 ${f.start} → ${f.end}` : '', color: '#FF9A8B' };
  }
  return { word: '용기의 별', rest: e.challenge.title, color: '#F4C979' };
}

/** 별의 기록 본문 (카드와 크게 보기가 같이 쓴다). big이면 글씨를 크게 */
function StarBody({ db, c, big = false }: { db: DB; c: CheckIn; big?: boolean }) {
  const { lenses, others } = starFacts(db, c);
  const sub = big ? 'text-sm' : 'text-xs';
  const main = big ? 'text-xl' : 'text-base';
  return (
    <>
      <p className={`${big ? 'mt-4' : 'mt-2'} ${main} leading-relaxed ${c.situation.trim() ? 'text-night-text' : 'text-night-sub'}`}>{c.situation.trim() || '(상황 메모 없음)'}</p>
      {lenses.map((l) => (
        <div key={l.id} className={`${big ? 'mt-4 pt-4' : 'mt-3 pt-3'} border-t border-night-line`}>
          <p className={`${sub} text-night-sub`}>
            망원경 관측 · <span className="text-night-text">{l.lens}</span> 렌즈
          </p>
          {l.thought && <p className={`mt-1 ${main} leading-relaxed text-night-text`}>“{l.thought}”</p>}
          <p className={`mt-1 ${sub} tabular-nums text-night-sub`}>
            관측 전후 강도 {c.intensity} → <span className="text-night-text">{l.after}</span>
          </p>
        </div>
      ))}
      {others.length > 0 && (
        <div className={`${big ? 'mt-4 pt-4' : 'mt-3 pt-3'} space-y-1 border-t border-night-line`}>
          <p className={`${sub} text-night-sub`}>썼던 기술</p>
          {others.map((u) => (
            <p key={u.id} className={`flex items-center justify-between ${big ? 'text-lg' : 'text-sm'} text-night-text`}>
              {u.name}
              <span className="tabular-nums text-night-sub">
                강도 {c.intensity} → {u.after}
              </span>
            </p>
          ))}
        </div>
      )}
    </>
  );
}

/** 학생이 주간 리포트에서 "같이 보고 싶은 별"로 고른 별 표시 */
function PickedBadge({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-night-star/20 font-medium text-night-star ${small ? 'px-1.5 py-px text-[11px]' : 'px-2.5 py-0.5 text-xs'}`}>
      <Heart aria-hidden="true" className={small ? 'h-2.5 w-2.5' : 'h-3 w-3'} fill="currentColor" />
      네가 고른 별
    </span>
  );
}

/** "지금 이 장면" 카드: 지금 idx의 사건을 크게. 사건이 바뀌면 부드럽게 바뀐다 */
function SceneCard({ db, latest, idx, events, onSeek, pickedId }: { db: DB; latest: PlanetEvent | undefined; idx: number; events: PlanetEvent[]; onSeek: (n: number) => void; pickedId?: string }) {
  const list = useRef<HTMLOListElement>(null);
  const titleId = useId();
  // 지금 장면이 목록 안에서 보이게 (페이지는 움직이지 않고 목록만 스크롤)
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (box && item) box.scrollTop = item.offsetTop - box.clientHeight / 2 + item.clientHeight / 2;
  }, [idx]);

  return (
    <section aria-labelledby={titleId} className="rounded-2xl border border-night-line bg-night-card p-5">
      <h2 id={titleId} className="font-sans text-base font-medium text-night-text">
        지금 이 장면
      </h2>
      <div aria-live="polite" className="min-h-[7.5rem]">
        <div key={idx} className="motion-safe:animate-[fadein_0.35s_ease-out]">
          {!latest ? (
            <p className="mt-2 text-sm text-night-sub">재생하거나 막대를 움직이면 그 시점에 뜬 별의 이야기가 여기 나와.</p>
          ) : latest.kind === 'star' ? (
            <>
              <p className="mt-2 flex items-center gap-2 text-sm text-night-sub">
                {timeLabel(latest.at)}
                {latest.checkIn.id === pickedId && <PickedBadge />}
              </p>
              <p className="mt-0.5 text-2xl font-medium" style={{ color: colorOf(latest.checkIn) }}>
                {emotionLabel(latest.checkIn)} <span className="text-base font-normal tabular-nums text-night-sub">강도 {latest.checkIn.intensity}</span>
              </p>
              <StarBody db={db} c={latest.checkIn} />
            </>
          ) : latest.kind === 'meteor' ? (
            (() => {
              const f = meteorFacts(db, latest.id);
              return (
                <>
                  <p className="mt-2 text-sm text-night-sub">{timeLabel(latest.at)}</p>
                  <p className="mt-0.5 text-2xl font-medium text-emo-hot">별똥별</p>
                  {f ? (
                    <p className="mt-2 text-base text-night-text">
                      강도 <span className="tabular-nums">{f.start}</span> → <span className="tabular-nums">{f.end}</span> · {f.minutes}분 동안 지켜봄
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-night-sub">(기록이 짧아서 강도 변화가 없어)</p>
                  )}
                </>
              );
            })()
          ) : (
            <>
              <p className="mt-2 text-sm text-night-sub">{timeLabel(latest.at)}</p>
              <p className="mt-0.5 text-2xl font-medium text-night-star">용기의 별</p>
              <p className="mt-2 text-base leading-relaxed text-night-text">{latest.challenge.title}</p>
              <p className="mt-1 text-sm tabular-nums text-night-sub">
                마음 점수 예상 {latest.challenge.predicted ?? '-'} → 실제 <span className="text-night-text">{latest.challenge.actual ?? '-'}</span>
              </p>
            </>
          )}
        </div>
      </div>

      {events.length > 0 && (
        <div className="mt-4 border-t border-night-line pt-3">
          <p className="text-xs text-night-sub">이번 주 사건 {events.length}개 · 누르면 그 장면으로</p>
          <ol ref={list} aria-label="이번 주 사건" className="relative mt-1.5 max-h-48 space-y-0.5 overflow-y-auto pr-1 [color-scheme:dark]">
            {events.map((e, i) => {
              const l = eventLine(db, e);
              const current = i === idx - 1;
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => onSeek(i + 1)}
                    className={`flex w-full items-baseline gap-1.5 rounded-lg px-2 py-1 text-left text-xs ${current ? 'bg-night-star/15 text-night-text ring-1 ring-night-star/50' : i < idx ? 'text-night-text hover:bg-night-line/50' : 'text-night-sub hover:bg-night-line/50'}`}
                  >
                    <span className="shrink-0 tabular-nums text-night-sub">{timeLabel(e.at).replace('요일', '')}</span>
                    <span className="shrink-0 font-medium" style={{ color: l.color }}>
                      {l.word}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{l.rest}</span>
                    {e.kind === 'star' && e.checkIn.id === pickedId && <PickedBadge small />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** 별을 눌렀을 때 크게 보기 (카드와 같은 정보) */
function StarDetail({ c, onClose, onResume, finished }: { c: CheckIn; onClose: () => void; onResume: () => void; finished: boolean }) {
  const { db } = useApp();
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
      <StarBody db={db} c={c} big />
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

function Planetarium({ student, db, updateDb }: { student: Student; db: DB; updateDb: ReturnType<typeof useApp>['updateDb'] }) {
  const reduced = usePrefersReducedMotion();
  // 재생할 사건은 화면을 연 순간 기준으로 고정
  const [events] = useState(() => buildTimeline(db, student));
  const starEvents = useMemo(() => events.filter((e): e is Extract<typeof e, { kind: 'star' }> => e.kind === 'star'), [events]);
  const allStars = useMemo(() => starEvents.map((e) => e.checkIn), [starEvents]);
  // 별 자리는 처음부터 전부 정해 둔다 (떠오를 때 자리가 흔들리지 않게)
  const pos = useMemo(() => {
    const spread = spreadPoints(starEvents.map((e) => ({ x: skyX(e.checkIn.valence), y: skyY(e.checkIn.arousal) })));
    return new Map(starEvents.map((e, i) => [e.checkIn.id, spread[i]]));
  }, [starEvents]);

  // 학생이 "같이 보고 싶은 별"로 고른 별 (이번 재생 안에 있을 때만)
  const [pickedId] = useState(() => pickedStarOf(db, student)?.id);
  const pickedIdx = pickedId ? events.findIndex((e) => e.kind === 'star' && e.checkIn.id === pickedId) + 1 : 0;

  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<CheckIn | null>(null);
  // 재생으로 넘어온 장면에서만 떠오르는 움직임(별똥별·용기의 별·별 등장)을 보여준다. 탐색으로 옮기면 생략
  const [animate, setAnimate] = useState(true);
  // 끝까지 한 번 본 뒤에는 뒤로 옮겨도 이름 짓기·회기 마치기를 계속 쓸 수 있다
  const [hasFinished, setHasFinished] = useState(false);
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
    timer.current = window.setTimeout(() => {
      setAnimate(true);
      setIdx((i) => i + 1);
    }, stepMs(total) / speed);
    return () => window.clearTimeout(timer.current);
  }, [playing, finished, idx, speed, total]);
  useEffect(() => {
    if (finished) {
      setPlaying(false);
      setHasFinished(true);
    }
  }, [finished]);

  /** 원하는 장면으로 옮기기: 자동으로 멈추고, 움직임은 생략 */
  const seek = (n: number) => {
    setPlaying(false);
    setAnimate(false);
    setSelected(null);
    setIdx(Math.max(0, Math.min(total, n)));
  };

  // 키보드 ← → 로 한 칸씩 (입력칸·막대에 초점이 있을 때는 그쪽이 처리)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(idx - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seek(idx + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, total]);

  // idx 기준으로 하늘을 다시 계산 (뒤로 가면 그 뒤 별은 사라지고, 앞으로 가면 다시 뜬다)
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
    setAnimate(true);
    setIdx(0);
    setPlaying(true);
  };

  /* ---------- 별자리 이름 짓기 (한 번 끝까지 본 뒤, 이번 주 전체 별 기준) ---------- */
  const [naming, setNaming] = useState<string | null>(null);
  const [nameText, setNameText] = useState('');
  const words = hasFinished ? constellationWords(allStars) : [];
  const recurring = hasFinished ? (student.constellationNames ?? []).filter((n) => n.session < student.currentSession && words.includes(n.word)) : [];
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
    const card = makePostcard(db, student, allStars, memorable, toNextMe);
    updateDb((d) => ({ ...d, postcards: [...d.postcards.filter((p) => !(p.studentId === student.id && p.session === card.session)), card] }));
    setPostcardStep('saved');
  };
  const savedCard = db.postcards.find((p) => p.studentId === student.id && p.session === student.currentSession);
  const hadCard = Boolean(savedCard) && postcardStep === 'none';

  // 탐색 막대 눈금: 사건마다, 요일이 바뀌는 곳에 요일 이름
  const ticks = events.map((e, i) => {
    const dayChange = i === 0 || new Date(e.at).toDateString() !== new Date(events[i - 1].at).toDateString();
    return { at: ((i + 1) / total) * 100, label: dayChange ? WEEKDAY[new Date(e.at).getDay()] : null, kind: e.kind };
  });

  const scene = <SceneCard db={db} latest={latest} idx={idx} events={events} onSeek={seek} pickedId={pickedIdx ? pickedId : undefined} />;
  const pickedShown = pickedIdx > 0 && pickedIdx <= idx ? pos.get(pickedId!) : undefined;
  const latestStar = latest?.kind === 'star' ? latest.checkIn : null;
  const latestPos = latestStar ? pos.get(latestStar.id) : undefined;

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
          {hasFinished
            ? '다 떠올랐어. 막대나 ← → 로 원하는 장면에 다시 가 볼 수 있고, 새로 생긴 별자리에 이름을 지어 줄 수 있어.'
            : '지난 회기 뒤에 띄운 별이 시간 순서대로 떠올라. 별을 누르면 멈추고 그 별의 기록을 볼 수 있어.'}
        </p>

        <div className="mt-5 flex flex-col gap-6 lg:flex-row">
          <div className="min-w-0 flex-1">
            {/* 용기의 별 띠 */}
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-night-star/30 bg-[linear-gradient(90deg,#2A2440_0%,#161B3C_60%)] px-5 py-2.5">
              <span className="text-sm font-medium text-night-star">용기의 별 {courage}개</span>
              <span className="flex gap-1">
                {Array.from({ length: courage }, (_, i) => (
                  <svg key={i} viewBox="0 0 24 24" className={`h-6 w-6 ${animate && i === courage - 1 && latest?.kind === 'courage' ? 'pl-courage-pop' : ''}`} aria-hidden="true">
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
                        className={`${!reduced && animate ? 'pl-line-draw' : ''} ${unnamed ? 'pl-name-me' : ''}`}
                        aria-hidden="true"
                      />
                      {hasFinished && (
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

                {/* 학생이 고른 별: 금빛 점선 고리 */}
                {pickedShown && (
                  <circle cx={pickedShown.x} cy={pickedShown.y} r={22} fill="none" stroke="#F4C979" strokeWidth={1.5} strokeDasharray="3 4" opacity={0.85} aria-hidden="true" />
                )}

                {stars.map((c) => {
                  const p = pos.get(c.id)!;
                  const r = starRadius(c.intensity);
                  const color = colorOf(c);
                  // 등장 움직임은 재생으로 방금 뜬 별에만
                  const popIn = !reduced && animate && c.id === latestStar?.id;
                  return (
                    <g
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${emotionLabel(c)}, 강도 ${c.intensity}, ${timeLabel(c.timestamp)}`}
                      className={`sky-star cursor-pointer ${popIn ? 'pl-star-in' : ''}`}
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

              {/* 별똥별을 쓴 시점: 재생 중에만 하늘을 한 번 가로지른다 */}
              {latest?.kind === 'meteor' && animate && !reduced && <span key={latest.id} aria-hidden="true" className="pl-meteor" />}

              {/* 방금 뜬 별 옆에 감정 단어만 (상황 문장은 카드에서만) */}
              {latestStar && latestPos && (
                <span
                  key={latestStar.id}
                  aria-hidden="true"
                  className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap rounded-full bg-night-bg/70 px-2 py-0.5 text-xs font-medium motion-safe:animate-[fadein_0.35s_ease-out]"
                  style={{
                    ...(latestPos.x > SKY_W * 0.8 ? { right: `calc(${100 - (latestPos.x / SKY_W) * 100}% + 14px)` } : { left: `calc(${(latestPos.x / SKY_W) * 100}% + 14px)` }),
                    top: `${(latestPos.y / SKY_H) * 100}%`,
                    color: colorOf(latestStar),
                  }}
                >
                  {emotionLabel(latestStar)}
                </span>
              )}

              {/* 학생이 고른 별 표시 (별 위쪽) */}
              {pickedShown && (
                <span className="pointer-events-none absolute -translate-x-1/2 -translate-y-full" style={{ left: `${(pickedShown.x / SKY_W) * 100}%`, top: `calc(${(pickedShown.y / SKY_H) * 100}% - 26px)` }}>
                  <PickedBadge small />
                </span>
              )}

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

              {selected && (
                <StarDetail
                  c={selected}
                  finished={finished}
                  onClose={() => setSelected(null)}
                  onResume={() => {
                    setSelected(null);
                    setAnimate(true);
                    setPlaying(true);
                  }}
                />
              )}

              {total === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-center">
                  <p className="text-xl text-night-text">지난 회기 뒤로 띄운 별이 아직 없어.</p>
                </div>
              )}
            </div>

            {/* 좁은 화면: "지금 이 장면"은 하늘 바로 아래 */}
            <div className="mt-4 lg:hidden">{scene}</div>

            {/* 탐색 막대 + 재생 버튼 */}
            <div className="mt-4 rounded-2xl border border-night-line bg-night-card px-5 py-4">
              <div className="flex items-center gap-4">
                <p className="min-w-[11rem] font-display text-xl text-night-text">
                  {latest ? timeLabel(latest.at) : '시작'}
                  {latest?.kind === 'meteor' && <span className="ml-2 text-sm text-emo-hot">별똥별</span>}
                  {latest?.kind === 'courage' && <span className="ml-2 text-sm text-night-star">용기의 별</span>}
                </p>
                <div className="relative flex-1 pb-7 pt-1">
                  <input
                    type="range"
                    min={0}
                    max={total}
                    step={1}
                    value={Math.min(idx, total)}
                    disabled={total === 0}
                    onChange={(e) => seek(Number(e.target.value))}
                    aria-label="재생 위치"
                    aria-valuetext={latest ? `${Math.min(idx, total)}번째 장면, ${timeLabel(latest.at)}, ${eventLine(db, latest).word}` : '시작'}
                    className="pl-seek relative z-10 block w-full"
                  />
                  {/* 사건 눈금 · 요일 (막대 손잡이 반지름만큼 안쪽에) */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1 h-full">
                    {ticks.map((t, i) => (
                      <span key={i}>
                        <span
                          className={`absolute top-[17px] h-1.5 w-px -translate-x-1/2 ${t.kind === 'star' ? 'bg-night-sub/70' : t.kind === 'meteor' ? 'bg-emo-hot' : 'bg-night-star'} ${i < idx ? 'opacity-100' : 'opacity-50'}`}
                          style={{ left: `${t.at}%` }}
                        />
                        {t.label && (
                          <span className="absolute top-[24px] -translate-x-1/2 text-[11px] text-night-sub" style={{ left: `${t.at}%` }}>
                            {t.label}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="text-sm tabular-nums text-night-sub">
                  {Math.min(idx, total)} / {total}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (finished) return restart();
                    if (!playing) setAnimate(true);
                    setPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-night-star px-4 py-2 text-sm font-medium text-night-bg hover:brightness-105"
                >
                  {playing ? <Pause aria-hidden="true" className="h-4 w-4" /> : <Play aria-hidden="true" className="h-4 w-4" />}
                  {playing ? '일시정지' : finished ? '다시 재생' : '재생'}
                </button>
                <button type="button" onClick={() => seek(idx - 1)} disabled={idx <= 0} className="inline-flex items-center gap-1 rounded-xl border border-night-line px-3 py-2 text-sm text-night-text hover:bg-night-line/50 disabled:opacity-40">
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  이전 별
                </button>
                <button type="button" onClick={() => seek(idx + 1)} disabled={idx >= total} className="inline-flex items-center gap-1 rounded-xl border border-night-line px-3 py-2 text-sm text-night-text hover:bg-night-line/50 disabled:opacity-40">
                  다음 별
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
                {pickedIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => seek(pickedIdx)}
                    aria-pressed={idx === pickedIdx}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-night-star/60 px-3 py-2 text-sm text-night-star hover:bg-night-star/10"
                  >
                    <Heart aria-hidden="true" className="h-4 w-4" fill="currentColor" />
                    고른 별로 바로 가기
                  </button>
                )}
                <button type="button" onClick={restart} className="inline-flex items-center gap-1.5 rounded-xl border border-night-line px-4 py-2 text-sm text-night-text hover:bg-night-line/50">
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  처음부터
                </button>
                <span className="text-xs text-night-sub">키보드 ← → 로도 한 칸씩</span>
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

          {/* 오른쪽: 지금 이 장면 · 별자리 이름 · 회기 마치기 */}
          <aside className="w-full shrink-0 space-y-4 lg:w-80">
            <div className="hidden lg:block">{scene}</div>

            <section className="rounded-2xl border border-night-line bg-night-card p-5">
              <h2 className="font-sans text-base font-medium text-night-text">이번에 생긴 별자리</h2>
              {!hasFinished ? (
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

            {hasFinished && (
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
                      {allStars.map((c) => (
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
