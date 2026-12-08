import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { CONFIDENTIAL_LABEL } from '../../data/records';
import { formatDate } from '../../lib/dates';

/**
 * 인쇄 / PDF로 저장용 문서.
 * 화면에는 보이지 않고(#print-root는 화면에서 숨김), 브라우저 인쇄(window.print) 때만 이것만 찍힌다.
 * 스타일은 index.css의 @media print (흰 배경, 검은 글씨, A4).
 */
export default function PrintSheet({
  title,
  meta,
  children,
}: {
  title: string;
  /** 학생 이름(관측소 등록 이름) · 담당 · 회기 같은 한 줄 */
  meta: string;
  children: ReactNode;
}) {
  return createPortal(
    <div id="print-root" aria-hidden="true">
      <div className="print-confidential">{CONFIDENTIAL_LABEL}</div>
      <h1 className="print-title">{title}</h1>
      <p className="print-meta">{meta}</p>
      {children}
      <p className="print-foot">
        출력 {formatDate(Date.now())} · 별숨 관측소 · 이 문서는 상담 기록입니다. 학생 본인의 동의 없이 다른 사람에게 보여주지 마세요.
      </p>
    </div>,
    document.body,
  );
}

/** 인쇄 문서 안의 칸 하나 */
export function PrintSection({ label, text }: { label: string; text: string }) {
  return (
    <section className="print-section">
      <h2>{label}</h2>
      <p>{text.trim() || '(비어 있음)'}</p>
    </section>
  );
}
