import { callAI } from './ai';

/**
 * 회기노트 문장 다듬기 (상담사 전용).
 * - 지금 작성 중인 칸의 글만 보낸다. 사례개념화·위기 기록·다른 회기는 보내지 않는다
 * - 보내기 전에 학생 이름·아이디·날짜를 [학생]·[아이디]·[날짜1] 같은 자리표시로 바꾸고, 답이 오면 원래대로 되돌린다
 * - AI는 정리만 하고, 적용 여부는 상담사가 고른다
 */

export const POLISH_MAX = 1000;

/** 날짜처럼 보이는 글: 2026-11-18, 11/18, 11월 18일, 18일 */
const DATE_RE = /\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}|\d{1,2}월\s?\d{1,2}일|\d{1,2}월|\d{1,2}일/g;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 이름·아이디·날짜를 자리표시로 바꾼다. restore로 되돌린다 */
export function maskIdentifiers(text: string, names: string[], ids: string[]) {
  const map: [string, string][] = [];
  let masked = text;
  for (const n of names.filter(Boolean).sort((a, b) => b.length - a.length)) {
    if (masked.includes(n)) {
      masked = masked.replace(new RegExp(escapeRe(n), 'g'), '[학생]');
      map.push(['[학생]', n]);
    }
  }
  for (const id of ids.filter(Boolean)) {
    if (masked.includes(id)) {
      masked = masked.replace(new RegExp(escapeRe(id), 'g'), '[아이디]');
      map.push(['[아이디]', id]);
    }
  }
  const dates = [...new Set(masked.match(DATE_RE) ?? [])];
  dates.forEach((d, i) => {
    const ph = `[날짜${i + 1}]`;
    masked = masked.split(d).join(ph);
    map.push([ph, d]);
  });
  const restore = (out: string) => map.reduce((s, [ph, orig]) => s.split(ph).join(orig), out);
  return { masked, restore };
}

/** 다듬기 요청. 실패하면 null */
export async function polishNote(text: string, names: string[], ids: string[]): Promise<string | null> {
  const { masked, restore } = maskIdentifiers(text.trim(), names, ids);
  if (!masked || masked.length > POLISH_MAX) return null;
  const out = await callAI('note-polish', { input: masked }, 20_000);
  return out ? restore(out.trim()) : null;
}

/* ---------- 원문에 없던 낱말·숫자 찾기 (간단한 비교) ---------- */

/** 낱말 끝의 조사·어미 (긴 것부터 지운다) */
const ENDINGS = [
  '이었으나', '이었으며', '하였으며', '하였으나', '하였다', '하였음', '했으며', '했으나', '했다고', '이라고', '라고', '으로써', '에서는', '에게서',
  '했음', '했다', '하며', '하고', '하여', '해서', '하기', '하는', '한다', '하다', '되어', '되었다', '되었음', '됐다', '됨',
  '에서', '에게', '한테', '에는', '에도', '으로', '로서', '부터', '까지', '처럼', '보다', '이며', '이고', '이나', '이다', '였다', '였음',
  '임', '함', '음', '은', '는', '이', '가', '을', '를', '에', '로', '와', '과', '도', '만', '의', '께', '다', '고', '며', '서',
];

function core(word: string) {
  let w = word.replace(/[^\p{L}\p{N}]/gu, '');
  for (let i = 0; i < 2; i++) {
    // 조사·어미를 떼고 한 글자라도 남으면 뗀다 (예: "주에" → "주", "A은" → "A")
    const e = ENDINGS.find((x) => w.length > x.length && w.endsWith(x));
    if (!e) break;
    w = w.slice(0, -e.length);
  }
  return w;
}

export interface PolishPiece {
  text: string;
  /** 원문에 없던 낱말이나 숫자 */
  isNew: boolean;
}

/** 다듬은 글을 조각으로 나눠, 원문에 없던 낱말·숫자에 표시를 붙인다 */
export function markNewWords(original: string, polished: string): PolishPiece[] {
  const orig = original.replace(/\s+/g, '');
  const origNumbers = new Set(original.match(/\d+/g) ?? []);
  // 띄어쓰기와 괄호·쉼표·가운뎃점·쌍점에서 끊어 낱말 단위로 비교한다
  return polished.split(/(\s+|[(),·:])/).map((tok) => {
    if (!tok || !tok.trim() || /^[(),·:]$/.test(tok)) return { text: tok, isNew: false };
    const nums = tok.match(/\d+/g);
    if (nums) return { text: tok, isNew: nums.some((n) => !origNumbers.has(n)) };
    if (/\[[^\]]+\]/.test(tok)) return { text: tok, isNew: false };
    const c = core(tok);
    if (c.length < 2) return { text: tok, isNew: false };
    // 어간이 원문에 있으면 같은 낱말로 본다 (끝 한 글자 차이는 허용)
    const stem = c.length >= 3 ? c.slice(0, -1) : c;
    return { text: tok, isNew: !orig.includes(stem) };
  });
}
