import { useState } from 'react';
import { Check, Pencil, Sparkles, X } from 'lucide-react';
import { markNewWords } from '../../lib/notePolish';

/**
 * 문장 다듬기 결과: 원문과 다듬은 문장을 나란히 보여주고, 상담사가 적용 / 고쳐서 적용 / 취소를 고른다.
 * 원문에 없던 낱말·숫자는 노란색으로 표시한다 (간단한 비교라 완벽하지 않다).
 */
export default function PolishPanel({
  original,
  polished,
  onApply,
  onCancel,
}: {
  original: string;
  polished: string;
  onApply: (text: string) => void;
  onCancel: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(polished);
  const pieces = markNewWords(original, polished);
  const newCount = pieces.filter((p) => p.isNew).length;

  return (
    <div className="mt-2 rounded-xl border border-[#C7CCF5] bg-[#F5F6FF] p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-[#2A3170]">
        <Sparkles aria-hidden="true" className="h-4 w-4" />
        AI가 다듬은 문장이에요. 사실과 다른 내용이 없는지 확인 후 저장하세요.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs font-medium text-obs-sub">원문</p>
          <p className="mt-1 min-h-[4rem] whitespace-pre-wrap rounded-lg border border-obs-line bg-white p-3 text-sm leading-relaxed text-obs-text">{original}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-obs-sub">
            다듬은 문장
            {newCount > 0 && <span className="ml-1.5 rounded bg-[#FEF08A] px-1.5 py-0.5 text-[11px] text-[#713F12]">원문에 없던 말 {newCount}곳</span>}
          </p>
          {editing ? (
            <textarea
              aria-label="다듬은 문장 고치기"
              rows={5}
              value={edited}
              onChange={(e) => setEdited(e.target.value)}
              className="mt-1 w-full rounded-lg border border-obs-accent bg-white p-3 text-sm leading-relaxed text-obs-text outline-none"
            />
          ) : (
            <p className="mt-1 min-h-[4rem] whitespace-pre-wrap rounded-lg border border-obs-line bg-white p-3 text-sm leading-relaxed text-obs-text">
              {pieces.map((p, i) =>
                p.isNew ? (
                  <mark key={i} className="rounded bg-[#FEF08A] px-0.5 text-[#3F2A00]" title="원문에 없던 말">
                    {p.text}
                  </mark>
                ) : (
                  <span key={i}>{p.text}</span>
                ),
              )}
            </p>
          )}
        </div>
      </div>
      {newCount > 0 && !editing && <p className="mt-2 text-xs text-obs-sub">노란색은 원문에 없던 낱말·숫자예요. 뜻이 바뀌지 않았는지 꼭 확인해 주세요.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {editing ? (
          <>
            <button type="button" onClick={() => onApply(edited)} className="inline-flex items-center gap-1.5 rounded-lg bg-obs-accent px-3.5 py-2 text-sm font-medium text-white">
              <Check aria-hidden="true" className="h-4 w-4" />
              고친 대로 적용
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-3 py-2 text-sm text-obs-sub hover:text-obs-text">
              고치기 그만
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => onApply(polished)} className="inline-flex items-center gap-1.5 rounded-lg bg-obs-accent px-3.5 py-2 text-sm font-medium text-white">
              <Check aria-hidden="true" className="h-4 w-4" />
              적용
            </button>
            <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-obs-line bg-white px-3.5 py-2 text-sm hover:bg-obs-bg">
              <Pencil aria-hidden="true" className="h-4 w-4" />
              고쳐서 적용
            </button>
          </>
        )}
        <button type="button" onClick={onCancel} className="ml-auto inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-obs-sub hover:text-obs-text">
          <X aria-hidden="true" className="h-4 w-4" />
          취소
        </button>
      </div>
    </div>
  );
}
