import type { DB } from '../types';

/**
 * AI 중계 서버(Cloudflare Worker) 부르기.
 * - 앱에는 API 키가 없다. 키는 Worker 안에만 있고, Worker는 별숨 사이트(github.io)에서 온 요청만 받는다.
 * - AI는 두 곳에만 쓴다: 학생 "감정 단어 도우미", 상담사 "회기노트 문장 다듬기". 둘 다 제안만 하고 고르는 건 사람이다.
 * - 위기 감지·3분 요약·사례개념화·리포트에는 쓰지 않는다 (규칙 기반).
 */

/** 중계 서버 주소 (공개돼도 괜찮은 주소. 비밀은 Worker 안의 키) */
export const AI_ENDPOINT = 'https://byeolsum-ai.sookyung42893-32f.workers.dev/';

export type AiMode = 'emotion-words' | 'note-polish';

export type AiFeature = 'emotionWords' | 'notePolish';

/** 상담사의 AI 설정 (정한 적 없으면 둘 다 켜짐) */
export function aiSettingsOf(db: DB, counselorId: string | null | undefined): Record<AiFeature, boolean> {
  const s = counselorId ? db.accounts.find((a) => a.id === counselorId)?.aiSettings : undefined;
  return { emotionWords: s?.emotionWords ?? true, notePolish: s?.notePolish ?? true };
}

/** 중계 서버에 보내고 모델 답(글)만 받는다. 실패·시간 초과면 null (화면은 조용히 기존 방식으로) */
export async function callAI(mode: AiMode, payload: Record<string, unknown>, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, ...payload }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; output?: string };
    return data.ok && typeof data.output === 'string' ? data.output : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface WordSuggestion {
  word: string;
  meaning: string;
}

/**
 * 감정 단어 도우미: 상황 메모를 보고 세부 감정 단어 후보 3개.
 * 보내는 것은 상황 메모, 좌표 사분면 이름, 앱의 감정 단어 목록뿐 (이름·아이디 등은 보내지 않는다).
 * 목록에 없는 단어나 형식이 틀린 답은 버린다. 5초 안에 못 받으면 null.
 */
export async function suggestEmotionWords(memo: string, quadrantLabel: string, choices: string[]): Promise<WordSuggestion[] | null> {
  const out = await callAI('emotion-words', { input: memo.trim().slice(0, 300), hint: quadrantLabel, choices }, 5000);
  if (!out) return null;
  const match = out.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { words?: unknown };
    if (!Array.isArray(parsed.words)) return null;
    const seen = new Set<string>();
    const words: WordSuggestion[] = [];
    for (const w of parsed.words) {
      const word = typeof w?.word === 'string' ? w.word.trim() : '';
      const meaning = typeof w?.meaning === 'string' ? w.meaning.trim().slice(0, 40) : '';
      if (!word || !choices.includes(word) || seen.has(word)) continue;
      seen.add(word);
      words.push({ word, meaning });
    }
    return words.length ? words.slice(0, 3) : null;
  } catch {
    return null;
  }
}
