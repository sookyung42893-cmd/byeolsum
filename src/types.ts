export type StudentMode = '회기중' | '유지';

export interface Student {
  id: string;
  name: string;
  /**
   * 지금 진행 중인 회기 (1~8). 상담사가 "다음 회기로"를 누르면 올라간다.
   * 지금 정거장은 회기 번호로 계산한다 (data/planets.ts의 STATIONS).
   * 별똥별 도구는 행성 상태와 상관없이 1회기부터 늘 쓸 수 있다
   */
  currentSession: number;
  /** 지금 회기가 시작된 시각 (상담사가 "다음 회기로"를 누른 때) */
  sessionStartedAt?: string;
  /** YYYY-MM-DD, 아직 정해지지 않았으면 null */
  nextSessionDate: string | null;
  mode: StudentMode;
  /** 가입(등록) 시각 */
  joinedAt: string;
  /** 담당 상담사 계정 id. 이 상담사의 관측소에만 보인다 */
  counselorId: string | null;
  /** 상담사가 두근 행성의 "두근 실험"(30초 제자리 뛰기)을 꺼 두었는지 */
  heartExperimentOff?: boolean;
  /** 마지막으로 앱에 들어온 시각 (오랜만에 왔을 때 "다시 왔네" 한 줄을 보여주려고) */
  lastVisitAt?: string;
  /** 주간 리포트에서 "선생님이랑 같이 보고 싶은 별"로 고른 별 */
  pickedStar?: { checkInId: string; at: string };
  /** 상담사가 "회기에서 같이 보기"를 연 회기들 (회기노트 "밤하늘 같이 봄" 자동 체크용) */
  skyTogetherSessions?: number[];
  /** 회기에서 학생이 지은 별자리 이름 (같은 세부 감정 단어 기준, 12자까지). 나중에 바꿀 수 있다 */
  constellationNames?: ConstellationName[];
}

export interface ConstellationName {
  /** 별자리를 이루는 세부 감정 단어 */
  word: string;
  name: string;
  /** 이름을 지은 회기 */
  session: number;
  at: string;
}

export type Role = 'student' | 'counselor';

export interface Account {
  id: string;
  username: string;
  /** SHA-256(username:password). 데모용이며 실제 인증 수준의 보안은 아님 */
  passwordHash: string;
  role: Role;
  displayName: string;
  /** role이 student일 때 연결된 Student */
  studentId?: string;
  /** role이 counselor일 때, 학생이 가입하며 입력하는 초대 코드 */
  inviteCode?: string;
  /** role이 counselor일 때, AI 기능 켜기·끄기 (없으면 둘 다 켜짐). 담당 학생 화면도 이 설정을 따른다 */
  aiSettings?: { emotionWords: boolean; notePolish: boolean };
  createdAt: string;
  /** 예시 데이터로 들어간 계정 */
  demo?: boolean;
}

/** 몸 지도에서 고를 수 있는 곳 */
export const BODY_PARTS = ['머리', '얼굴', '목·어깨', '가슴', '배', '팔·손', '다리'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

export interface CheckIn {
  id: string;
  studentId: string;
  /** ISO 문자열 */
  timestamp: string;
  /** -1(불쾌) ~ 1(유쾌). 화면 크기와 무관한 비율 좌표 */
  valence: number;
  /** -1(에너지 낮음) ~ 1(에너지 높음). 화면 크기와 무관한 비율 좌표 */
  arousal: number;
  /** 세부 감정. 상위 감정만 골랐다면 broadEmotion과 같은 값 */
  emotionWord: string;
  broadEmotion: string;
  /** 몸 지도에서 감정을 느낀 곳 (두근 행성부터, 선택) */
  bodyLocation?: BodyPart;
  /** 0 ~ 10 */
  intensity: number;
  situation: string;
  /** 상담사가 관측소에서 이 별을 열어 본 시각 (관측소 "확인함") */
  seenAt?: string;
  /** 상담사의 짧은 반응 (60자까지) */
  reaction?: string;
  reactionAt?: string;
  /** 학생이 반응을 열어 본 시각 */
  reactionReadAt?: string;
}

export const LENSES = ['1년 뒤 궤도', '친구별 시점', '3인칭 관측일지'] as const;
export type Lens = (typeof LENSES)[number];

export const STRATEGIES = ['1년 뒤 궤도', '친구별 시점', '3인칭 관측일지', '별똥별', '호흡', '감각 찾기'] as const;
export type Strategy = (typeof STRATEGIES)[number];

export interface StrategyUse {
  id: string;
  checkInId: string;
  strategy: Strategy;
  /** 시작 전 예보한 강도 (0~10) */
  predictedAfter: number;
  /** 끝난 뒤 실제 강도 (0~10) */
  actualAfter: number;
  /** 관측 메모 (선택) */
  note?: string;
  createdAt?: string;
}

export interface MeteorReading {
  minute: number;
  intensity: number;
}

export interface MeteorSession {
  id: string;
  studentId: string;
  startedAt: string;
  readings: MeteorReading[];
}

/** 학생마다 계산되는 행성 상태 */
export type PlanetStatus = '완료' | '탐사중' | '열림' | '잠김';

/** 행성 6개 = UP-A 모듈에 대응 */
export interface Planet {
  id: number;
  name: string;
  /** 대응하는 UP-A 모듈 (예: "모듈 2·3") */
  upaModule: string;
  /** 이 행성에서 배우는 정서조절 기술 */
  theme: string;
  /** 행성 미션 2개를 모두 마치면 얻는 발견물 */
  discoveryName: string;
  color: string;
}

/** 행성 미션: 연습(앱 안에서 기술 연습) + 현실(생활에서 해보기). 모든 학생에게 같다 */
export type MissionKind = '연습' | '현실';

export interface Mission {
  /** 예: p3-real */
  id: string;
  planetId: number;
  kind: MissionKind;
  title: string;
  description: string;
  /** 연습 미션: 바로 가는 화면 */
  to?: string;
  /** 현실 미션 중 하기 전·한 후 기분(0~10)을 함께 적는 미션 */
  recordMood?: boolean;
}

export type MissionProgressStatus = '대기' | '완료' | '다음 항해로';

/** 완료한 미션을 "한 번 더 해보기"로 반복한 기록 */
export interface MissionRepeat {
  reflection?: string;
  moodBefore?: number;
  moodAfter?: number;
  at: string;
}

export interface MissionProgress {
  id: string;
  studentId: string;
  missionId: string;
  status: MissionProgressStatus;
  /** 첫 완료 때의 기록. 현실 미션 한 줄 소감 (현실 미션은 완료하려면 필수) */
  reflection?: string;
  /** recordMood 미션: 하기 전·한 후 기분 (0 아주 안 좋음 ~ 10 아주 좋음) */
  moodBefore?: number;
  moodAfter?: number;
  /** 첫 완료 시각. 발견물과 완료율은 첫 완료만 기준으로 센다 */
  completedAt?: string;
  /** 첫 완료 뒤 반복한 기록 (오래된 것부터) */
  repeats?: MissionRepeat[];
}

/** 도전 미션: 회기에서 상담사와 함께 정한 다가가기 과제 (UP-A 모듈 7, 정서 노출) */
export type ChallengeStatus = '보냄' | '실행 전 기록' | '완료' | '다음 주로';

export interface Challenge {
  id: string;
  studentId: string;
  title: string;
  /** 다가가기 단계 1~3 */
  step: 1 | 2 | 3;
  /** YYYY-MM-DD */
  dueDate: string;
  counselorMessage: string;
  /** 챙겨갈 기술 = 연결된 행성 id */
  linkedSkills: number[];
  /** 하기 전 마음 (0~10) */
  predicted?: number;
  /** 하고 나서 마음 (0~10) */
  actual?: number;
  reflection?: string;
  status: ChallengeStatus;
  /** 보낸 회기 (1~8). 6~7회기에 보낸 도전은 용기 구간에 모인다 */
  session: number;
  createdAt: string;
  completedAt?: string;
}

/** 힘들 때 연락할 사람 (1~3명) */
export interface TrustedContact {
  id: string;
  studentId: string;
  name: string;
  relation: string;
}

export interface Consent {
  studentId: string;
  agreedAt: string;
  guardianConsent: boolean;
}

export type AssessmentTiming = '사전' | '사후';

/** 정서조절 척도. 문항 수·응답 범위는 data/assessment.ts 설정을 따른다 */
export interface Assessment {
  id: string;
  studentId: string;
  timing: AssessmentTiming;
  /** 문항 순서대로의 응답 */
  scores: number[];
  takenAt: string;
}

/** 위기 신호 종류 */
export type CrisisKind = '강도 10 연속' | '위험 키워드';
/** 상담사 처리 상태 */
export type CrisisStatus = '새 신호' | '확인함' | '연락함';

/**
 * 위기 신호(적색 경보) 기록. 감지되는 순간 따로 저장해서,
 * 학생이 그 체크인이나 소감을 지워도 상담사 쪽 기록은 남는다.
 */
export interface CrisisAlert {
  /** 감지한 기록으로 정해지는 키 (같은 신호를 두 번 만들지 않게) */
  id: string;
  studentId: string;
  kind: CrisisKind;
  /** 어디서 감지했는지 (체크인 상황 메모, 미션 소감 등) */
  source: string;
  /** 상담사에게 보여줄 내용 (메모 원문 또는 강도 10 기록 요약) */
  detail: string;
  keyword?: string;
  /** 신호가 생긴 시각 (근무 시간 안/밖을 가른다) */
  detectedAt: string;
  /** 신호를 만든 원래 기록 id들 (지울 때 학생에게 알려주기 위해) */
  sourceIds: string[];
  status: CrisisStatus;
  memo?: string;
  handledAt?: string;
}

export interface Letter {
  id: string;
  studentId: string;
  content: string;
  createdAt: string;
}

/**
 * 상담사 회기노트 (회기마다 1개). 상담사 관측소에서만 보고 쓴다 — 학생 화면은 이 목록을 읽지 않는다.
 * 앱은 '회기 전 3분 요약'만 자동으로 채우고, 해석은 상담사가 직접 쓴다.
 */
export interface SessionNote {
  id: string;
  studentId: string;
  counselorId: string;
  /** 회기 번호 (1~8) */
  session: number;
  /** YYYY-MM-DD */
  date: string;
  /** 그 회기의 정거장 이름 (예: 거울 행성) */
  station: string;
  /** 회기 전 3분 요약 (자동으로 채운 뒤 상담사가 고칠 수 있음) */
  summary: string;
  content: string;
  reaction: string;
  nextPlan: string;
  /** 이번 주 보낼 도전 미션 */
  challengePlan: string;
  /** 회기에서 학생과 밤하늘을 같이 봤는지 */
  viewedSkyTogether?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 사례개념화 5P 칸 + 개입 계획 */
export const FORMULATION_KEYS = ['presenting', 'predisposing', 'precipitating', 'perpetuating', 'protective', 'plan'] as const;
export type FormulationKey = (typeof FORMULATION_KEYS)[number];

/**
 * 사례개념화 한 버전. 학생마다 회기 번호 기준으로 버전이 쌓인다 (같은 회기에 다시 저장하면 그 회기 버전을 고친다).
 * 상담사 관측소에서만 보고 쓴다.
 */
export interface CaseFormulation {
  id: string;
  studentId: string;
  counselorId: string;
  /** 저장할 때의 회기 번호 */
  session: number;
  savedAt: string;
  /** 5P 요약 (호소·소인·촉발·유지·보호 요인 + 개입 계획) */
  fields: Record<FormulationKey, string>;
  /** 사례보고서 양식 (기본 정보 ~ 수퍼비전). 예전 버전에는 없을 수 있다 */
  report?: CaseReport;
}

export const REFERRAL_ROUTES = ['자발', '학교 의뢰', '보호자 의뢰', '기관 연계', '기타'] as const;
export type ReferralRoute = (typeof REFERRAL_ROUTES)[number];

export const RISK_LEVELS = ['낮음', '중간', '높음'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const GOAL_METRICS = ['사전-사후 척도', '도전 미션 단계', '별똥별 반감 시간', '정서 세분화 비율'] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];

/** UP-A 기능분석 한 행 = 반복되는 회피 장면 하나 (Before → During → After) */
export interface FunctionalRow {
  id: string;
  /** Before: 촉발 상황 */
  before: string;
  /** During: 생각 */
  thought: string;
  /** During: 몸 */
  body: string;
  /** During: 행동 */
  behavior: string;
  /** After: 단기 결과 */
  shortTerm: string;
  /** After: 장기 결과 */
  longTerm: string;
}

export interface CaseGoal {
  id: string;
  kind: '최종' | '과정';
  text: string;
  /** 학생과 합의함 */
  agreed: boolean;
  metric?: GoalMetric;
}

/** 사례보고서 양식 (국내 사례회의 일지·사례보고서 공통 구조 + UP-A 기능분석). 해석 칸은 모두 상담사가 쓴다 */
export interface CaseReport {
  grade: string;
  referral: ReferralRoute | '';
  referralMemo: string;
  /** 주호소: 학생의 말 그대로 */
  complaintWords: string;
  /** 주호소: 상담자 정리 */
  complaintSummary: string;
  currentProblem: string;
  observation: string;
  history: string;
  relations: string;
  /** 기타 심리검사 (검사명·결과 직접 추가) */
  tests: { id: string; name: string; result: string }[];
  functional: FunctionalRow[];
  corePattern: string;
  riskLevel: RiskLevel | '';
  riskMemo: string;
  crisisPhone: string;
  guardianContacted: boolean;
  goals: CaseGoal[];
  /** UP-A 모듈 계획: 회기 번호 → 계획 메모·실제 진행 */
  modulePlan: Record<number, { plan: string; done: boolean }>;
  /** 다가가기 위계 1~3단계 계획 */
  hierarchy: { step: 1 | 2 | 3; situation: string; anxiety: number | null }[];
  supervisionAsk: string;
  supervisionFeedback: string;
}

/** 엽서 속 별 하나 (그때의 밤하늘을 그대로 남긴 축소판용. 원래 기록을 지워도 엽서는 남는다) */
export interface PostcardStar {
  valence: number;
  arousal: number;
  intensity: number;
  word: string;
}

/**
 * 이번 주 밤하늘 엽서: 회기를 마칠 때 한 장씩 저장된다. 앱 안에서만 보관 (이미지로 내려받기 없음).
 */
export interface Postcard {
  id: string;
  studentId: string;
  session: number;
  /** YYYY-MM-DD */
  date: string;
  stars: PostcardStar[];
  /** 이 엽서의 별자리 (이름을 지었으면 이름) */
  constellations: { word: string; name?: string }[];
  courage: number;
  /** 학생이 고른 "제일 기억나는 별" */
  memorable?: { word: string; situation: string; date: string };
  /** 이번 주 통한 기술: 기간 안에서 전후 세기가 가장 많이 내려간 전략 */
  skill?: string;
  /** 회기 마칠 때 학생이 적은 "다음 주의 나에게" 한 줄 (40자) */
  toNextMe?: string;
  /** 기간 안 가장 최근 관측소 신호 (상담사 반응) */
  observatoryNote?: { text: string; from: string };
  createdAt: string;
}

/** 저장 형식 버전. 바뀌면 저장된 데이터를 모두 지우고 새 예시 데이터로 채운다 (6: 8회기 · 정거장 7곳) */
export const DB_VERSION = 15;

export interface DB {
  version: typeof DB_VERSION;
  seededAt: string;
  accounts: Account[];
  students: Student[];
  checkIns: CheckIn[];
  strategyUses: StrategyUse[];
  meteorSessions: MeteorSession[];
  missionProgress: MissionProgress[];
  challenges: Challenge[];
  trustedContacts: TrustedContact[];
  consents: Consent[];
  assessments: Assessment[];
  letters: Letter[];
  crisisAlerts: CrisisAlert[];
  /** 상담사 전용: 회기노트 */
  sessionNotes: SessionNote[];
  /** 상담사 전용: 사례개념화 버전들 */
  caseFormulations: CaseFormulation[];
  /** 이번 주 밤하늘 엽서 */
  postcards: Postcard[];
}

export type Session =
  | { role: 'student'; accountId: string; studentId: string }
  | { role: 'counselor'; accountId: string }
  | null;
