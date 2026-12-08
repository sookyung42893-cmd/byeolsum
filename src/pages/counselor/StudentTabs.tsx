import { NavLink } from 'react-router-dom';
import { ClipboardList, FileText } from 'lucide-react';

/** 학생 화면 위쪽 탭: 회기 준비 리포트 / 상담 기록 (상담사 관측소 전용) */
export default function StudentTabs({ studentId }: { studentId: string }) {
  const tabs = [
    { to: `/observatory/${studentId}`, label: '회기 준비 리포트', icon: FileText, end: true },
    { to: `/observatory/${studentId}/records`, label: '상담 기록', icon: ClipboardList, end: false },
  ];
  return (
    <nav aria-label="학생 화면 보기" className="flex gap-1 border-b border-obs-line">
      {tabs.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              isActive ? 'border-obs-accent text-obs-text' : 'border-transparent text-obs-sub hover:text-obs-text'
            }`
          }
        >
          <Icon aria-hidden="true" className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
