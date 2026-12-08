import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { aiSettingsOf, type AiFeature } from '../../lib/ai';

const FEATURES: { key: AiFeature; label: string; desc: string }[] = [
  { key: 'emotionWords', label: '학생 감정 단어 도우미', desc: '감정 기록에서 "어떤 감정인지 잘 모르겠어" 버튼' },
  { key: 'notePolish', label: '회기노트 문장 다듬기', desc: '회기노트 칸의 "문장으로 다듬기" 버튼' },
];

/**
 * 관측소 머리줄의 AI 설정: 두 기능을 따로 켜고 끈다.
 * 담당 학생 화면의 감정 단어 도우미도 이 설정을 따른다 (같은 기기에 저장된 기록 기준).
 */
export default function AiSettings() {
  const { updateDb, db } = useApp();
  const account = useCurrentAccount()!;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const settings = aiSettingsOf(db, account.id);
  const onCount = FEATURES.filter((f) => settings[f.key]).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const toggle = (key: AiFeature) =>
    updateDb((d) => ({
      ...d,
      accounts: d.accounts.map((a) => (a.id === account.id ? { ...a, aiSettings: { ...aiSettingsOf(d, account.id), [key]: !aiSettingsOf(d, account.id)[key] } } : a)),
    }));

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-obs-sub transition hover:bg-obs-bg hover:text-obs-text"
      >
        <Sparkles aria-hidden="true" className="h-4 w-4" />
        AI 설정 <span className="tabular-nums">{onCount}/2 켜짐</span>
      </button>
      {open && (
        <div role="dialog" aria-label="AI 기능 켜기·끄기" className="absolute right-0 top-full z-40 mt-2 w-80 rounded-2xl border border-obs-line bg-obs-card p-4 text-obs-text shadow-xl">
          <p className="text-sm font-semibold">AI 기능 켜기 · 끄기</p>
          <p className="mt-0.5 text-xs leading-relaxed text-obs-sub">AI는 제안만 하고 고르는 건 사람이에요. 위기 감지·요약·사례개념화·리포트에는 AI를 쓰지 않아요.</p>
          <ul className="mt-3 space-y-2">
            {FEATURES.map((f) => {
              const on = settings[f.key];
              return (
                <li key={f.key}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    onClick={() => toggle(f.key)}
                    className="flex w-full items-center gap-3 rounded-xl border border-obs-line px-3 py-2.5 text-left hover:bg-obs-bg"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{f.label}</span>
                      <span className="block text-xs text-obs-sub">{f.desc}</span>
                    </span>
                    <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-obs-accent' : 'bg-[#C9CDE3]'}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[1.375rem]' : 'left-0.5'}`} />
                    </span>
                    <span className="w-7 shrink-0 text-xs font-medium">{on ? '켜짐' : '꺼짐'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed text-obs-sub">
            이 설정은 이 기기에 저장된 관측소·학생 화면에 적용돼요. 모든 기기에서 한 번에 끄려면 중계 서버 설정을 바꿔 주세요.
          </p>
        </div>
      )}
    </div>
  );
}
