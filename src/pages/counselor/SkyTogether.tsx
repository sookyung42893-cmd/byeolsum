import { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp, useCurrentAccount } from '../../context/AppContext';
import { NightSkyView } from '../student/NightSky';
import StarField from '../../components/StarField';

/**
 * 회기에서 같이 보기: 학생의 이번 주 밤하늘을 크게 (학생 화면과 같은 모습, 읽기 전용).
 * 학생과 함께 보는 화면이라 위기 기록·상담사 반응·사례개념화 같은 상담사 전용 정보는 보여주지 않는다
 * (관측소 머리줄·위기 경보·학생 목록도 없는 별도 화면).
 * 열면 이번 회기 회기노트의 "밤하늘 같이 봄"이 자동으로 체크된다.
 */
export default function SkyTogether() {
  const { db, session, updateDb } = useApp();
  const account = useCurrentAccount();
  const { studentId } = useParams();
  const student = db.students.find((s) => s.id === studentId && s.counselorId === account?.id);
  const sessionNo = student?.currentSession;

  useEffect(() => {
    if (!student || sessionNo === undefined) return;
    updateDb((d) => ({
      ...d,
      students: d.students.map((s) =>
        s.id === student.id && !(s.skyTogetherSessions ?? []).includes(sessionNo)
          ? { ...s, skyTogetherSessions: [...(s.skyTogetherSessions ?? []), sessionNo] }
          : s,
      ),
      // 이번 회기 노트가 이미 있으면 바로 체크
      sessionNotes: d.sessionNotes.map((n) => (n.studentId === student.id && n.session === sessionNo ? { ...n, viewedSkyTogether: true } : n)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id, sessionNo]);

  if (session?.role !== 'counselor' || !account) return <Navigate to="/" replace />;
  if (!student) return <Navigate to="/observatory" replace />;

  return (
    <div className="theme-night relative min-h-screen bg-night-bg text-night-text">
      <StarField meteors={false} />
      <div className="relative mx-auto max-w-7xl px-[3%] py-6">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to={`/observatory/${student.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-night-line px-3.5 py-2 text-sm text-night-sub hover:text-night-text"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            관측소로 돌아가기
          </Link>
          <p className="text-sm text-night-sub">회기에서 같이 보기 · {student.currentSession}회기</p>
        </div>
        <NightSkyView student={student} together />
      </div>
    </div>
  );
}
