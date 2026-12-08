import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { ArrowRight, Pencil, Plus, Radio, Sparkles, Telescope, Trash2, X } from 'lucide-react';
import { deleteCheckInConfirm, removeCheckIn } from '../../lib/mutations';
import { askConfirm } from '../../lib/confirm';
import { useApp, useCurrentStudent } from '../../context/AppContext';
import { QUADRANTS, QUADRANT_ORDER, colorOf, emotionLabel } from '../../data/emotions';
import { planetById, stationOfSession } from '../../data/planets';
import { activeChallenge, courageStars, progressOf, requiredMissions } from '../../lib/voyage';
import { checkInsInWeek } from '../../lib/selectors';
import { formatDate, formatDateTime } from '../../lib/dates';
import {
  LENS_TINT,
  TINTABLE_ARMS,
  displayIntensity,
  isLens,
  lensUsesOf,
  noteAnswers,
  spreadPoints,
  starOpacity,
  starRadius,
} from '../../lib/sky';
import type { Challenge, CheckIn, Student, StrategyUse } from '../../types';
import { pickedStarOf, unreadReactions, weeklyLines, weeklyReport, weeklyReportOpen } from '../../lib/engagement';
import { nameOf } from '../../lib/planetarium';
import { SparkleStar, type ArmTint } from '../../components/Sparkle';

/** viewBox 크기 (그리기 단위. 실제 화면 크기와는 무관하게 늘고 줄어든다) */
const W = 760;
const H = 540;
const PAD = 40;
const toX = (v: number) => PAD + ((v + 1) / 2) * (W - 2 * PAD);
const toY = (a: number) => PAD + ((1 - a) / 2) * (H - 2 * PAD);

/** 캔버스 장식용 희미한 별 (고정 배치) */
const DUST = (() => {
  let s = 42;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => ({ x: rand() * W, y: rand() * H, r: 0.4 + rand() * 0.9, o: 0.1 + rand() * 0.3 }));
})();

/** 관측 직후 연출 시간 (ms): 잠깐 기다림 → 갈래에 렌즈 색이 중심에서 바깥으로 스며듦 */
const ANIM_WAIT = 400;
const ANIM_DRAW = 1000;
const ANIM_TOTAL = ANIM_WAIT + ANIM_DRAW;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface StarView {
  c: CheckIn;
  x: number;
  y: number;
  uses: StrategyUse[];
}

interface Constellation {
  word: string;
  list: StarView[];
  color: string;
}

function usePrefersReducedMotion() {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return reduced;
}

/**
 * 망원경 관측을 별빛 갈래 색으로: 관측 1번당 십자 갈래 하나(위 → 오른쪽 → 아래 → 왼쪽)에 렌즈 색이 스며든다.
 * 4번을 넘으면 더 바꾸지 않는다 (전체 기록은 별 카드에서).
 * animUseId: 지금 막 관측한 기록이면 그 갈래는 drawT만큼만 스며든 상태
 */
function armTints(uses: StrategyUse[], animUseId: string | null, drawT: number): (ArmTint | null)[] {
  return Array.from({ length: TINTABLE_ARMS }, (_, k) => {
    const u = uses[k];
    if (!u || !isLens(u.strategy)) return null;
    return { color: LENS_TINT[u.strategy], t: u.id === animUseId ? drawT : 1 };
  });
}

/**
 * 별을 누르면 뜨는 기록 카드. inline이면 (휴대폰) 밤하늘 아래에 펼쳐진다.
 * together(회기에서 같이 보기): 고치기·지우기 없이 기록만 크게, 상담사 반응 같은 상담사 정보는 숨김.
 */
function StarCard({ star, onClose, inline = false, together = false }: { star: StarView; onClose: () => void; inline?: boolean; together?: boolean }) {
  const { db, updateDb } = useApp();
  const { c, x, y } = star;
  // 같이 보기는 썼던 기술을 모두 (호흡·별똥별 포함), 학생 화면은 렌즈 관측 기록
  const uses = together ? db.strategyUses.filter((u) => u.checkInId === c.id) : star.uses;
  // 학생이 상담사 반응을 열어 보면 읽음으로
  const unread = !together && c.reaction && (!c.reactionReadAt || (c.reactionAt && c.reactionReadAt < c.reactionAt));
  useEffect(() => {
    if (!unread) return;
    const at = new Date().toISOString();
    updateDb((d) => ({ ...d, checkIns: d.checkIns.map((x) => (x.id === c.id ? { ...x, reactionReadAt: at } : x)) }));
  }, [unread, c.id, updateDb]);
  // 카드가 밤하늘 밖으로 잘리지 않게 (같이 보기 카드는 더 넓어서 더 안쪽으로)
  const edge = together ? 31 : 22;
  const left = Math.min(Math.max((x / W) * 100, edge), 100 - edge);
  const below = y / H < 0.42;

  return (
    <div
      role="dialog"
      aria-label={`${emotionLabel(c)} 별의 기록`}
      className={`rounded-2xl border border-night-line bg-night-card/95 shadow-xl backdrop-blur ${together ? 'p-6 text-lg' : 'p-4 text-sm'} ${inline ? 'w-full' : `absolute z-10 ${together ? 'w-[min(30rem,60%)]' : 'w-[min(20rem,44%)]'}`}`}
      style={
        inline
          ? undefined
          : {
              left: `${left}%`,
              top: `${(y / H) * 100}%`,
              transform: below ? 'translate(-50%, 26px)' : 'translate(-50%, calc(-100% - 26px))',
            }
      }
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`font-medium ${together ? 'text-2xl' : ''}`} style={{ color: colorOf(c) }}>
            {emotionLabel(c)}
          </p>
          <p className={`mt-0.5 text-night-sub ${together ? 'text-base' : 'text-xs'}`}>
            {formatDateTime(c.timestamp)} · 강도 {c.intensity}
            {c.bodyLocation && ` · ${c.bodyLocation}`}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="카드 닫기" className="-mr-1 -mt-1 rounded-lg p-1 text-night-sub hover:text-night-text">
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-night-text">{c.situation || '(상황 메모 없음)'}</p>

      {uses.length > 0 && (
        <div className="mt-3 max-h-40 space-y-2 overflow-y-auto border-t border-night-line pt-3">
          <p className="text-xs text-night-sub">
            {together ? `썼던 기술 ${uses.length}번` : `관측 기록 ${uses.length}번`}
            {!together && uses.length > TINTABLE_ARMS && ` · 별빛에는 처음 ${TINTABLE_ARMS}번까지 색이 스며들어`}
          </p>
          {uses.map((u) => (
            <div key={u.id}>
              <p className="flex items-center gap-2 text-night-text">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: isLens(u.strategy) ? LENS_TINT[u.strategy] : '#EEF0FF' }} />
                {u.strategy}
                <span className="ml-auto tabular-nums text-night-sub">
                  강도 {c.intensity} → {u.actualAfter}
                </span>
              </p>
              {noteAnswers(u.note).map((a, i) => (
                <p key={i} className="mt-0.5 line-clamp-2 pl-4 text-xs text-night-sub">
                  {a}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 관측소 신호 (학생 화면에서만, 상담사가 반응을 남긴 별만). 별마다 '봤다' 표시는 하지 않는다 */}
      {!together && c.reaction && (
        <div className="mt-3 rounded-xl bg-[#1E2550] px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-night-star">
            <Radio aria-hidden="true" className="h-3.5 w-3.5" />
            관측소 신호 · {teacherName(db, db.students.find((s) => s.id === c.studentId)?.counselorId ?? null)}
          </p>
          <p className="mt-1 text-night-text">“{c.reaction}”</p>
          <p className="mt-1 text-[11px] leading-relaxed text-night-sub">관측소 신호는 실시간이 아니야. 급할 땐 도움 받기를 눌러줘.</p>
        </div>
      )}

      {!together && (
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-night-line pt-3 text-xs">
        <Link to={`/student/telescope?checkIn=${c.id}`} className="inline-flex items-center gap-1 text-night-star underline-offset-4 hover:underline">
          <Telescope aria-hidden="true" className="h-3.5 w-3.5" />
          망원경으로 관측
        </Link>
        <Link to={`/student/checkin?edit=${c.id}`} className="inline-flex items-center gap-1 text-night-text underline-offset-4 hover:underline">
          <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
          고치기
        </Link>
        <button
          type="button"
          onClick={() => {
            void askConfirm(deleteCheckInConfirm(db, c.id), '지우기').then((ok) => {
              if (!ok) return;
              updateDb((d) => removeCheckIn(d, c.id));
              onClose();
            });
          }}
          className="inline-flex items-center gap-1 text-emo-hot underline-offset-4 hover:underline"
        >
          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          지우기
        </button>
      </div>
      )}
    </div>
  );
}

/** 다섯 갈래 별 path (용기의 별) */
function courageStarPath(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  });
  return `M ${pts.join(' L ')} Z`;
}

/**
 * 용기의 별 띠: 감정 좌표판(밤하늘) 위에 따로 있는 금빛 띠.
 * 감정 별과 달리 자리에 뜻이 없고, 도전 미션을 시도할 때마다 하나씩 왼쪽부터 쌓인다 (기간 제한 없이 모두).
 */
function CourageBand({ list, together = false }: { list: Challenge[]; together?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const sorted = [...list].sort((a, b) => (a.completedAt ?? a.createdAt).localeCompare(b.completedAt ?? b.createdAt));
  const open = sorted.find((c) => c.id === openId);

  return (
    <section
      aria-labelledby="courage-band-title"
      className="mb-3 rounded-3xl border border-night-star/30 bg-[linear-gradient(90deg,#2A2440_0%,#161B3C_60%,#12173A_100%)] px-5 py-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="shrink-0">
          <h2 id="courage-band-title" className="flex items-center gap-1.5 font-sans text-sm font-medium text-night-star">
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
              <path d={courageStarPath(10, 10, 8)} fill="#F4C979" />
            </svg>
            용기의 별 {sorted.length}개
          </h2>
          <p className="text-xs text-night-sub">도전 미션을 해 볼 때마다 하나씩 떠</p>
        </div>
        {sorted.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="용기의 별 목록">
            {sorted.map((c) => {
              const selected = openId === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`용기의 별: ${c.title}, ${formatDate(c.completedAt ?? c.createdAt)}에 시도함`}
                    onClick={() => setOpenId(selected ? null : c.id)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition motion-safe:hover:scale-110 ${selected ? 'bg-night-star/25' : ''}`}
                    style={{ ['--focus-color' as string]: '#F4C979' }}
                  >
                    <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow-[0_0_6px_rgba(244,201,121,0.6)]" aria-hidden="true">
                      <path d={courageStarPath(12, 12, 10)} fill="#F4C979" stroke="#FFE7B0" strokeWidth={1} strokeLinejoin="round" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-night-sub">
            아직 없어.{' '}
            {together ? (
              '도전 미션'
            ) : (
              <Link to="/student/challenge" className="text-night-star underline-offset-4 hover:underline">
                도전 미션
              </Link>
            )}
            을 해 보면 여기에 금빛 별이 떠.
          </p>
        )}
      </div>

      {open && (
        <div
          role="region"
          aria-label={`용기의 별: ${open.title}`}
          className="mt-3 rounded-2xl border border-night-star/50 bg-night-card/95 p-4 text-sm motion-safe:animate-[fadein_0.3s_ease-out]"
          onKeyDown={(e) => e.key === 'Escape' && setOpenId(null)}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-night-text">{open.title}</p>
              <p className="mt-0.5 text-xs text-night-sub">
                {open.session}회기 · {open.step}단계 · {formatDate(open.completedAt ?? open.createdAt)}에 시도
                {open.predicted !== undefined && open.actual !== undefined && ` · 마음 점수 예상 ${open.predicted} → 실제 ${open.actual}`}
              </p>
            </div>
            <button type="button" onClick={() => setOpenId(null)} aria-label="카드 닫기" className="-mr-1 -mt-1 rounded-lg p-1 text-night-sub hover:text-night-text">
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          {open.reflection && <p className="mt-2 rounded-xl bg-night-bg/70 px-3 py-2 text-night-text">{open.reflection}</p>}
        </div>
      )}
    </section>
  );
}

/** 오른쪽 칸: 이번 주 별자리 목록. 마우스를 올리거나 누르면 그 별자리만 밝아진다 */
function ConstellationList({
  items,
  focusWord,
  selectedWord,
  onHover,
  onSelect,
  names,
}: {
  /** 회기에서 지은 별자리 이름 (세부 감정 단어 → 이름) */
  names: Record<string, string | undefined>;
  items: Constellation[];
  focusWord: string | null;
  selectedWord: string | null;
  onHover: (word: string | null) => void;
  onSelect: (word: string) => void;
}) {
  return (
    <section aria-labelledby="constellations-title" className="rounded-2xl border border-night-line bg-night-card p-5">
      <h2 id="constellations-title" className="font-sans text-base font-medium text-night-text">
        이번 주 별자리
      </h2>
      {items.length > 0 ? (
        <>
          <p className="mt-1 text-xs text-night-sub">같은 마음이 두 번 이상 뜨면 별자리가 돼. 누르면 하늘에서 찾아줄게.</p>
          <ul className="mt-3 space-y-1" onMouseLeave={() => onHover(null)}>
            {items.map(({ word, list, color }) => {
              const lit = focusWord === word;
              return (
                <li key={word}>
                  <button
                    type="button"
                    aria-pressed={selectedWord === word}
                    onClick={() => onSelect(word)}
                    onMouseEnter={() => onHover(word)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition ${
                      lit ? 'bg-night-line text-night-text' : 'text-night-text hover:bg-night-line/50'
                    }`}
                  >
                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="min-w-0 flex-1 truncate">
                      {names[word] ?? `${word}자리`}
                      {names[word] && <span className="ml-1.5 text-xs text-night-sub">{word}</span>}
                    </span>
                    <span className="tabular-nums text-night-sub">· {list.length}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-sm text-night-sub">같은 마음이 두 번 이상 뜨면 여기에 별자리가 생겨.</p>
      )}
    </section>
  );
}

/** 오른쪽 칸 맨 위: 상담사가 보낸 도전 미션 (5단계에서 화면 완성) */
function ChallengeSignal() {
  const { db } = useApp();
  const student = useCurrentStudent()!;
  const ch = activeChallenge(db, student.id);
  if (!ch) return null;
  return (
    <section
      aria-labelledby="signal-title"
      className="rounded-2xl border border-night-star/60 bg-night-card p-5 shadow-[0_0_24px_rgba(244,201,121,0.12)]"
    >
      <h2 id="signal-title" className="flex items-center gap-2 font-sans text-base font-medium text-night-star">
        <Radio aria-hidden="true" className="h-4 w-4" />
        관측소에서 신호가 왔어
      </h2>
      <p className="mt-2 font-medium leading-snug text-night-text">{ch.title}</p>
      <p className="mt-1 text-xs text-night-sub">
        {ch.step}단계 · {formatDate(ch.dueDate + 'T00:00:00')}까지
      </p>
      <Link
        to="/student/challenge"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-night-star underline-offset-4 hover:underline"
      >
        도전 미션 보기
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Link>
    </section>
  );
}

/** 지금 회기 정거장의 진행: 행성이면 미션 진행률, 용기 구간이면 도전 미션과 용기의 별 */
function PlanetProgress() {
  const { db } = useApp();
  const student = useCurrentStudent()!;
  const station = stationOfSession(student.currentSession);
  if (station.kind === 'courage') {
    const tried = courageStars(db, student.id, true);
    return (
      <section aria-labelledby="progress-title" className="rounded-2xl border border-night-line bg-night-card p-5">
        <h2 id="progress-title" className="font-sans text-base font-medium text-night-text">
          용기 구간
        </h2>
        <p className="mt-1 text-sm text-night-sub">
          {student.currentSession}회기 · 회기에서 함께 정한 도전 미션에 다가가 보는 시기야.
        </p>
        <p className="mt-3 text-sm text-night-text">
          이 구간에서 띄운 용기의 별 <span className="font-medium text-night-star">{tried}개</span>
        </p>
        <Link
          to="/student/courage"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-night-star underline-offset-4 hover:underline"
        >
          용기 구간 보러 가기
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </section>
    );
  }
  const planet = planetById(station.planetId!);
  const list = requiredMissions(db, student.id, planet.id);
  const doneCount = list.filter((m) => progressOf(db, student.id, m.id)?.status === '완료').length;
  return (
    <section aria-labelledby="progress-title" className="rounded-2xl border border-night-line bg-night-card p-5">
      <h2 id="progress-title" className="font-sans text-base font-medium text-night-text">
        이번 항해 미션
      </h2>
      <p className="mt-1 text-sm text-night-sub">
        {planet.name} · {planet.theme}
      </p>
      <div className="mt-3 flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={list.length}
          aria-valuenow={doneCount}
          aria-label={`${planet.name} 미션 진행`}
          className="h-2 flex-1 overflow-hidden rounded-full bg-night-line"
        >
          <div className="h-full rounded-full bg-night-star" style={{ width: `${(doneCount / list.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums text-night-text">
          {doneCount} / {list.length}
        </span>
      </div>
      <Link
        to={`/student/planet/${planet.id}`}
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-night-star underline-offset-4 hover:underline"
      >
        행성 미션 보러 가기
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Link>
    </section>
  );
}

/** 상담사 이름을 학생에게 보여줄 때: "이윤슬 상담사" → "이윤슬 선생님" */
function teacherName(db: ReturnType<typeof useApp>['db'], counselorId: string | null) {
  const name = db.accounts.find((a) => a.id === counselorId)?.displayName ?? '';
  if (!name) return '선생님';
  return name.endsWith(' 상담사') ? `${name.slice(0, -4)} 선생님` : `${name} 선생님`;
}

/**
 * 관측소 신호 카드 (학생 홈 오른쪽).
 * 별마다 "봤다" 표시를 붙이지 않고 여기 하나로 모은다: "관측소에서 이번 주 별을 봤어" + 신호(반응) 개수.
 * 누르면 신호가 있는 별을 차례대로 보여준다.
 */
function ObservatoryCard({ student, weekStars, onShow }: { student: Student; weekStars: CheckIn[]; onShow: (checkInId: string) => boolean }) {
  const { db, updateDb } = useApp();
  const [step, setStep] = useState<number | null>(null);
  const [shown, setShown] = useState<CheckIn | null>(null);
  const unread = unreadReactions(db, student.id);
  const seenThisWeek = weekStars.some((c) => c.seenAt);
  // 신호가 있는 별: 이번 주 별 중 반응이 있는 것 + 아직 안 읽은 지난 신호 (시간순)
  const signals = [...new Map([...weekStars.filter((c) => c.reaction), ...unread].map((c) => [c.id, c])).values()].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp),
  );
  if (!seenThisWeek && signals.length === 0) return null;

  const show = (i: number) => {
    const c = signals[i];
    if (!c) return;
    setStep(i);
    if (onShow(c.id)) {
      setShown(null);
      return;
    }
    // 이번 주 밤하늘에 없는 별은 카드 안에서 바로 보여주고 읽음으로
    setShown(c);
    const at = new Date().toISOString();
    updateDb((d) => ({ ...d, checkIns: d.checkIns.map((x) => (x.id === c.id ? { ...x, reactionReadAt: at } : x)) }));
  };

  return (
    <section aria-labelledby="signal-title" className="rounded-2xl border border-night-star/40 bg-night-card p-5">
      <h2 id="signal-title" className="flex items-center gap-2 font-sans text-base font-medium text-night-text">
        <Radio aria-hidden="true" className="h-4 w-4 text-night-star" />
        {seenThisWeek ? '관측소에서 이번 주 별을 봤어' : '관측소에서 온 신호'}
      </h2>
      {signals.length > 0 && (
        <>
          <p className="mt-1 text-sm text-night-star">신호 {unread.length || signals.length}개 {unread.length ? '도착' : ''}</p>
          {step === null ? (
            <button type="button" onClick={() => show(0)} className="mt-3 w-full rounded-xl bg-night-star/15 px-3 py-2.5 text-sm font-medium text-night-text hover:bg-night-star/25">
              신호 보기
            </button>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs tabular-nums text-night-sub">
                {step + 1} / {signals.length}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-night-sub">
                {formatDate(signals[step].timestamp)} · {emotionLabel(signals[step])}
              </span>
              {step + 1 < signals.length ? (
                <button type="button" onClick={() => show(step + 1)} className="rounded-lg bg-night-star/15 px-3 py-1.5 text-xs font-medium text-night-text hover:bg-night-star/25">
                  다음 신호
                </button>
              ) : (
                <button type="button" onClick={() => show(0)} className="rounded-lg px-3 py-1.5 text-xs text-night-sub hover:text-night-text">
                  처음부터
                </button>
              )}
            </div>
          )}
          {shown && (
            <p className="mt-2 rounded-xl bg-[#1E2550] px-3 py-2 text-sm text-night-text">
              <span className="block text-xs text-night-star">
                관측소 신호 · {teacherName(db, student.counselorId)} · {formatDate(shown.timestamp)} {emotionLabel(shown)}
              </span>
              “{shown.reaction}”
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-night-sub">관측소 신호는 실시간이 아니야. 급할 땐 도움 받기를 눌러줘.</p>
    </section>
  );
}

/** 이번 주 나의 밤하늘 (회기 전날·회기 날 열림). 사실만, 학생 말투 */
function WeeklyCard({ student }: { student: Student }) {
  const { db, updateDb } = useApp();
  const [picking, setPicking] = useState(false);
  if (!weeklyReportOpen(student)) return null;
  const report = weeklyReport(db, student);
  const picked = pickedStarOf(db, student);
  const pick = (id: string) => {
    const at = new Date().toISOString();
    updateDb((d) => ({ ...d, students: d.students.map((s) => (s.id === student.id ? { ...s, pickedStar: { checkInId: id, at } } : s)) }));
    setPicking(false);
  };
  return (
    <section aria-labelledby="weekly-title" className="rounded-2xl border border-[#B9C2FF]/40 bg-[linear-gradient(160deg,#1E2550_0%,#151B3A_70%)] p-5">
      <h2 id="weekly-title" className="flex items-center gap-2 font-sans text-base font-medium text-night-text">
        <Sparkles aria-hidden="true" className="h-4 w-4 text-[#B9C2FF]" />
        이번 주 나의 밤하늘
      </h2>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-night-text">
        {weeklyLines(report).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {report.stars.length > 0 &&
        (picked && !picking ? (
          <p className="mt-3 rounded-xl bg-night-bg/60 px-3 py-2 text-sm text-night-text">
            같이 볼 별: {formatDate(picked.timestamp)} {emotionLabel(picked)}{' '}
            <button type="button" onClick={() => setPicking(true)} className="ml-1 text-xs text-night-star underline-offset-4 hover:underline">
              바꾸기
            </button>
          </p>
        ) : picking ? (
          <div className="mt-3">
            <p className="text-xs text-night-sub">선생님이랑 같이 보고 싶은 별을 하나 골라줘</p>
            <ul className="mt-1.5 max-h-48 space-y-1 overflow-y-auto">
              {[...report.stars].reverse().map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => pick(c.id)} className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-night-text hover:bg-night-line/50">
                    <span className="text-night-sub">{formatDate(c.timestamp)}</span> {emotionLabel(c)}
                    {c.situation && <span className="block truncate text-xs text-night-sub">{c.situation}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <button type="button" onClick={() => setPicking(true)} className="mt-3 w-full rounded-xl border border-night-line px-3 py-2.5 text-sm text-night-text hover:bg-night-line/50">
            선생님이랑 같이 보고 싶은 별 하나 골라볼래?
          </button>
        ))}
    </section>
  );
}

/** 학생 화면: 나의 밤하늘 */
export default function NightSkyPage() {
  const student = useCurrentStudent()!;
  const ctx = useOutletContext<{ welcomeBack?: boolean } | undefined>();
  return <NightSkyView student={student} welcomeBack={ctx?.welcomeBack} />;
}

/**
 * 밤하늘 본체. 학생 화면과 상담사의 "회기에서 같이 보기"가 함께 쓴다.
 * together면 읽기 전용: 고치기·관측 링크, 상담사 반응·봤어 표시, 학생 전용 카드는 숨긴다.
 */
export function NightSkyView({ student, together = false, welcomeBack = false }: { student: Student; together?: boolean; welcomeBack?: boolean }) {
  const { db } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const reduced = usePrefersReducedMotion();

  // 망원경 관측을 마치고 돌아왔으면 그 관측의 프리즘 연출을 한 번 보여준다
  const [anim] = useState(() => {
    const useId = together ? undefined : (location.state as { observedUseId?: string } | null)?.observedUseId;
    const use = useId ? db.strategyUses.find((u) => u.id === useId) : undefined;
    return use && !reduced ? { use, start: performance.now() } : null;
  });
  useEffect(() => {
    // 새로고침해도 다시 재생되지 않게 기록을 지운다
    if (!together && location.state) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [now, setNow] = useState(() => performance.now());
  const raf = useRef(0);
  useEffect(() => {
    if (!anim) return;
    const loop = () => {
      const t = performance.now();
      setNow(t);
      if (t - anim.start < ANIM_TOTAL) raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [anim]);
  const elapsed = anim ? now - anim.start : ANIM_TOTAL;
  const drawT = easeInOut(clamp01((elapsed - ANIM_WAIT) / ANIM_DRAW));
  const animating = anim !== null && elapsed < ANIM_TOTAL;

  // 이번 주 별 (+ 방금 관측한 별이 일주일보다 오래됐어도 연출을 위해 함께)
  const checkIns = useMemo(() => {
    const week = checkInsInWeek(db, student.id, 0);
    const observed = anim && db.checkIns.find((c) => c.id === anim.use.checkInId);
    return observed && !week.some((c) => c.id === observed.id) ? [...week, observed] : week;
  }, [db, student.id, anim]);

  const stars: StarView[] = useMemo(() => {
    const spread = spreadPoints(checkIns.map((c) => ({ x: toX(c.valence), y: toY(c.arousal) })));
    return checkIns.map((c, i) => ({ c, x: spread[i].x, y: spread[i].y, uses: lensUsesOf(db, c.id) }));
  }, [checkIns, db]);

  // 같은 세부 감정끼리 시간순으로 이어 별자리를 만든다
  const constellations: Constellation[] = useMemo(() => {
    const groups = new Map<string, StarView[]>();
    for (const s of stars) groups.set(s.c.emotionWord, [...(groups.get(s.c.emotionWord) ?? []), s]);
    return [...groups.entries()]
      .filter(([, list]) => list.length >= 2)
      .map(([word, list]) => ({ word, list, color: colorOf(list[list.length - 1].c) }))
      .sort((a, b) => b.list.length - a.list.length);
  }, [stars]);

  const [hoverWord, setHoverWord] = useState<string | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [hoverStarId, setHoverStarId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const pinned = stars.find((s) => s.c.id === pinnedId);
  const hoverStar = stars.find((s) => s.c.id === hoverStarId);
  const focusWord = hoverWord ?? selectedWord ?? hoverStar?.c.emotionWord ?? pinned?.c.emotionWord ?? null;
  const dimmed = (word: string) => focusWord !== null && word !== focusWord;

  // 용기의 별: 시도한 도전 미션마다 하나. 감정 좌표판이 아니라 그 위의 따로 된 띠에 뜬다
  const courage = useMemo(() => db.challenges.filter((c) => c.studentId === student.id && c.status === '완료'), [db.challenges, student.id]);

  const togglePin = (id: string) => {
    setSelectedWord(null);
    setPinnedId(pinnedId === id ? null : id);
  };
  const onStarKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePin(id);
    } else if (e.key === 'Escape') setPinnedId(null);
  };

  return (
    <div className="flex flex-col gap-8 md:flex-row md:gap-[3%]">
      <div className="min-w-0 flex-1">
        {welcomeBack && !together && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-night-star/40 bg-night-card px-5 py-4">
            <p className="text-night-text">다시 왔네, 지난 별들은 그대로 있어.</p>
            <Link to="/student/checkin" className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-night-star px-4 py-2 text-sm font-medium text-night-bg hover:brightness-105">
              <Plus aria-hidden="true" className="h-4 w-4" />
              오늘은 별 하나만 띄워볼까?
            </Link>
          </div>
        )}

        <header className="mb-6">
          <h1 className="text-3xl text-night-text">{together ? `${student.name}의 이번 주 밤하늘` : '나의 밤하늘'}</h1>
          <p className="mt-2 text-night-sub">
            {together ? '최근 7일 동안 띄운 마음들이야. 별을 누르면 그 별의 기록이 크게 보여.' : '최근 7일 동안 띄운 마음들이야. 별을 누르면 그 별의 기록을 볼 수 있어.'}
          </p>
        </header>

        <CourageBand list={courage} together={together} />

        <div className="relative overflow-hidden rounded-3xl border border-night-line bg-[radial-gradient(ellipse_at_top,#18204A_0%,#0B1026_70%)]">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="group" aria-label={`이번 주 밤하늘, 별 ${stars.length}개`}>
            <defs>
              <filter id="ring-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="2.5" />
              </filter>
            </defs>

            {DUST.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#EEF0FF" opacity={d.o} aria-hidden="true" />
            ))}

            <g aria-hidden="true" stroke="#222A55" strokeDasharray="2 6">
              <line x1={W / 2} y1={PAD / 2} x2={W / 2} y2={H - PAD / 2} />
              <line x1={PAD / 2} y1={H / 2} x2={W - PAD / 2} y2={H / 2} />
            </g>

            <g aria-hidden="true">
              {constellations.map(({ word, list, color }) => (
                <polyline
                  key={word}
                  points={list.map((s) => `${s.x},${s.y}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={focusWord === word ? 1.8 : 1}
                  strokeOpacity={dimmed(word) ? 0.06 : focusWord === word ? 0.85 : 0.32}
                />
              ))}
            </g>

            {stars.map((s) => {
              const { c, x, y, uses } = s;
              const isAnim = animating && anim!.use.checkInId === c.id && uses[uses.length - 1]?.id === anim!.use.id;
              const before = displayIntensity(c, isAnim ? uses.slice(0, -1) : uses);
              const after = displayIntensity(c, uses);
              const intensity = isAnim ? before + (after - before) * drawT : after;
              const r = starRadius(intensity);
              const dim = dimmed(c.emotionWord);
              const color = colorOf(c);
              const selected = pinnedId === c.id;
              // 포커스·선택 테두리: 별 모양에 맞춘 둥근 금빛 원
              const outer = r * 1.5 + 6;
              return (
                <g
                  key={c.id}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`${emotionLabel(c)}, 강도 ${c.intensity}${uses.length ? `, 망원경 관측 ${uses.length}번` : ''}${!together && c.reaction ? ', 관측소 신호 있음' : ''}, ${formatDateTime(c.timestamp)}`}
                  className="sky-star cursor-pointer"
                  style={{ '--focus-color': color } as CSSProperties}
                  onMouseEnter={() => setHoverStarId(c.id)}
                  onMouseLeave={() => setHoverStarId(null)}
                  onClick={() => togglePin(c.id)}
                  onKeyDown={(e) => onStarKey(e, c.id)}
                  opacity={dim ? 0.18 : 1}
                >
                  <circle cx={x} cy={y} r={Math.max(r * 1.4, 12)} fill="transparent" />
                  {/* 고른 별: 테두리 대신 별 색으로 은은하게 번지는 빛 (키보드 포커스 빛은 CSS :focus-visible) */}
                  {selected && <circle cx={x} cy={y} r={outer} fill={color} opacity={0.28} filter="url(#ring-glow)" />}
                  <SparkleStar
                    cx={x}
                    cy={y}
                    r={r * 3.4}
                    color={color}
                    opacity={starOpacity(intensity)}
                    glow={intensity >= 5 ? 1 : 0.6}
                    twinkle={intensity >= 7}
                    delay={((x + y) % 320) / 100}
                    arms={armTints(uses, isAnim ? anim!.use.id : null, drawT)}
                  />
                  {/* 관측소 신호가 온 별: 별 아래로 작은 금빛 별가루가 천천히 떨어진다 (별 모양은 그대로, 아이콘·배지 없음) */}
                  {!together && c.reaction && (
                    <g aria-hidden="true">
                      {[
                        [-3, 0, 1.3],
                        [2.5, 0.9, 1],
                        [0.5, 1.8, 1.2],
                      ].map(([dx, delay, size], i) => (
                        <circle
                          key={i}
                          className="star-dust"
                          cx={x + dx}
                          cy={y + Math.max(r * 0.9, 6) + i * 4}
                          r={size}
                          fill="#F4C979"
                          style={{ animationDelay: `${delay - ((x + y) % 100) / 100}s` }}
                        />
                      ))}
                    </g>
                  )}
                </g>
              );
            })}

          </svg>

          {/* 회기에서 이름 지은 별자리: 마지막 별 아래에 이름 (HTML이라 작아지지 않음) */}
          {constellations.map(({ word, list, color }) => {
            const name = nameOf(student, word);
            if (!name) return null;
            const last = list[list.length - 1];
            return (
              <span
                key={word}
                aria-hidden="true"
                className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-night-bg/80 px-2 py-0.5 text-[11px] font-medium"
                style={{ left: `${(last.x / W) * 100}%`, top: `calc(${(last.y / H) * 100}% + 10px)`, color, opacity: dimmed(word) ? 0.25 : 1 }}
              >
                {name}
              </span>
            );
          })}

          {/* 축 이름: SVG가 줄어도 글자는 최소 11px로 (HTML) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[11px] font-medium text-[#B8BEE0] md:text-xs">
            <span className="absolute left-1/2 top-1.5 -translate-x-1/2">에너지 높음</span>
            <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2">에너지 낮음</span>
            <span className="absolute left-2 top-1/2 -translate-y-[130%]">불쾌</span>
            <span className="absolute right-2 top-1/2 -translate-y-[130%]">유쾌</span>
          </div>

          {pinned && (
            <div className="hidden md:block">
              <StarCard star={pinned} onClose={() => setPinnedId(null)} together={together} />
            </div>
          )}

          {stars.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center">
              <p className="font-display text-xl text-night-text">이번 주 밤하늘은 아직 고요해.</p>
              <p className="text-night-sub">마음이 떠오를 때 하나씩 띄워보면 돼.</p>
            </div>
          )}
        </div>

        {pinned && (
          <div className="mt-3 md:hidden">
            <StarCard star={pinned} onClose={() => setPinnedId(null)} inline together={together} />
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <ul aria-label="별 색깔 안내" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-night-sub">
            {QUADRANT_ORDER.map((q) => (
              <li key={q} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: QUADRANTS[q].color }} />
                {QUADRANTS[q].label}
              </li>
            ))}
          </ul>
          <p className="text-xs text-night-sub">클수록, 밝을수록 강한 마음이야</p>
        </div>
        <ul aria-label="망원경 관측 색 안내" className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-night-sub">
          <li>망원경으로 관측하면 별빛에 색이 스며들어:</li>
          {(Object.keys(LENS_TINT) as (keyof typeof LENS_TINT)[]).map((l) => (
            <li key={l} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-4 rounded-full" style={{ backgroundColor: LENS_TINT[l] }} />
              {l}
            </li>
          ))}
        </ul>
      </div>

      <aside className="w-full shrink-0 space-y-6 pt-2 md:w-[30%] md:min-w-[15rem] md:max-w-sm">
        {!together && (
          <ObservatoryCard
            student={student}
            weekStars={checkIns}
            onShow={(id) => {
              if (!stars.some((s) => s.c.id === id)) return false;
              setSelectedWord(null);
              setPinnedId(id);
              return true;
            }}
          />
        )}
        {!together && <WeeklyCard student={student} />}
        {!together && <ChallengeSignal />}
        {!together && (
        <>

        <Link
          to="/student/checkin"
          className="flex items-center justify-center gap-2 rounded-2xl bg-night-star px-5 py-4 text-lg font-medium text-night-bg transition hover:brightness-105"
        >
          <Plus aria-hidden="true" className="h-5 w-5" />
          지금 마음 별로 띄우기
        </Link>

        <Link
          to="/student/telescope"
          className="-mt-3 flex items-center justify-center gap-2 rounded-2xl border border-night-line px-5 py-3 text-night-text transition hover:bg-night-line/50"
        >
          <Telescope aria-hidden="true" className="h-5 w-5 text-night-star" />
          망원경으로 다르게 보기
        </Link>
        </>
        )}

        <ConstellationList
          names={Object.fromEntries(constellations.map((k) => [k.word, nameOf(student, k.word)]))}
          items={constellations}
          focusWord={focusWord}
          selectedWord={selectedWord}
          onHover={setHoverWord}
          onSelect={(word) => {
            setPinnedId(null);
            setSelectedWord(selectedWord === word ? null : word);
          }}
        />

        {!together && <PlanetProgress />}
      </aside>
    </div>
  );
}
