import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { GENTLE_MESSAGES } from '../../lib/engagement';

/** "3일 이상 미접속" 옆: 상담사가 복사해 쓰는 부드러운 연락 문구 예시 (재촉하거나 혼내지 않는 말) */
export default function GentleMessages() {
  const [copied, setCopied] = useState<number | null>(null);
  const copy = async (i: number) => {
    try {
      await navigator.clipboard.writeText(GENTLE_MESSAGES[i]);
      setCopied(i);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      /* 복사가 막혀 있으면 직접 보고 적으면 된다 */
    }
  };
  return (
    <div className="rounded-xl border border-[#F5C26B] bg-[#FFFBEB] px-4 py-3">
      <p className="text-sm font-medium text-[#7A2E0E]">3일 이상 미접속 · 부드러운 연락 문구 예시</p>
      <ul className="mt-2 space-y-1.5">
        {GENTLE_MESSAGES.map((m, i) => (
          <li key={m} className="flex items-center gap-2 text-sm text-obs-text">
            <span className="min-w-0 flex-1">"{m}"</span>
            <button
              type="button"
              onClick={() => copy(i)}
              aria-label={copied === i ? '복사됨' : `문구 복사: ${m}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-obs-line bg-white px-2 py-1 text-xs text-obs-sub hover:text-obs-text"
            >
              {copied === i ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
              {copied === i ? '복사됨' : '복사'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
