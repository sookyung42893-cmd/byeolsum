import type { FormulationKey, SessionNote } from '../types';

/** 사례개념화 칸 이름과 짧은 안내 */
export const FORMULATION_LABELS: Record<FormulationKey, { label: string; hint: string }> = {
  presenting: { label: '호소 문제', hint: '지금 어떤 어려움으로 상담에 왔는지' },
  predisposing: { label: '소인 요인', hint: '오래전부터 영향을 준 배경 (면담 내용으로 상담사가 작성)' },
  precipitating: { label: '촉발 요인', hint: '무엇이 계기가 되어 감정이 올라오는지' },
  perpetuating: { label: '유지 요인', hint: '무엇이 어려움을 계속 이어지게 하는지' },
  protective: { label: '보호 요인', hint: '버티게 해 주는 힘과 자원' },
  plan: { label: '개입 계획', hint: '앞으로의 개입 방향과 다음 단계' },
};

/** 회기노트에서 상담사가 쓰는 칸 */
export const NOTE_FIELDS: { key: keyof Pick<SessionNote, 'content' | 'reaction' | 'nextPlan' | 'challengePlan'>; label: string; placeholder: string }[] = [
  { key: 'content', label: '회기 내용', placeholder: '이번 회기에 다룬 내용' },
  { key: 'reaction', label: '학생 반응', placeholder: '학생이 보인 말·표정·태도' },
  { key: 'nextPlan', label: '다음 회기 계획', placeholder: '다음 회기에 이어서 볼 것' },
  { key: 'challengePlan', label: '이번 주 보낼 도전 미션', placeholder: '예: 1단계 · 동생에게 차분하게 말하기 (챙겨갈 기술: 거울 행성)' },
];

/** 문서 맨 위에 늘 붙는 표시 */
export const CONFIDENTIAL_LABEL = '비밀 유지 · 상담 기록';
