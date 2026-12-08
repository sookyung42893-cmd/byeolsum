import { Navigate, NavLink, useLocation, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { stationOfSession } from '../../data/planets';
import { CONFIDENTIAL_LABEL } from '../../data/records';
import StudentTabs from './StudentTabs';
import SessionNotes from './SessionNotes';
import CaseFormulationView from './CaseFormulationView';

/**
 * 상담 기록 탭: 회기노트 · 사례개념화.
 * 상담사 관측소(상담사 로그인) 안에서만 열리고, 담당 학생 것만 볼 수 있다. 학생 화면에는 연결되는 길이 없다.
 */
export default function StudentRecords() {
  const { db } = useApp();
  const account = useCurrentAccount();
  const { studentId } = useParams();
  const { pathname } = useLocation();
  const student = db.students.find((s) => s.id === studentId && s.counselorId === account?.id);
  if (!student) return <Navigate to="/observatory" replace />;

  const formulation = pathname.endsWith('/formulation');
  const sub = (active: boolean) =>
    `rounded-lg px-4 py-2 text-sm font-medium transition ${active ? 'bg-obs-accent text-white' : 'text-obs-sub hover:bg-obs-card hover:text-obs-text'}`;

  return (
    <article aria-labelledby="records-title" className="space-y-6 pb-12">
      <header>
        <div className="flex items-center gap-3">
          <h1 id="records-title" className="text-3xl">
            {student.name} 상담 기록
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-obs-line bg-obs-card px-2.5 py-0.5 text-xs font-medium text-obs-sub">
            <Lock aria-hidden="true" className="h-3 w-3" />
            {CONFIDENTIAL_LABEL}
          </span>
        </div>
        <p className="mt-2 text-sm text-obs-sub">
          현재 {student.currentSession}회기 · {stationOfSession(student.currentSession).name} · 상담사만 볼 수 있어요. 학생 화면에는 보이지 않아요.
        </p>
      </header>

      <StudentTabs studentId={student.id} />

      <nav aria-label="상담 기록 종류" className="flex gap-1">
        <NavLink to={`/observatory/${student.id}/records`} end className={({ isActive }) => sub(isActive)}>
          회기노트
        </NavLink>
        <NavLink to={`/observatory/${student.id}/records/formulation`} className={({ isActive }) => sub(isActive)}>
          사례개념화
        </NavLink>
      </nav>

      {formulation ? <CaseFormulationView key={student.id} student={student} /> : <SessionNotes key={student.id} student={student} />}
    </article>
  );
}
