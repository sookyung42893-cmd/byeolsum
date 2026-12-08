import type { CaseFormulation, CaseReport, ConstellationName, Postcard, PostcardStar, SessionNote } from '../types';
import { emptyReport } from '../lib/caseReport';
import { stationOfSession } from './planets';
import { toDateKey } from '../lib/dates';

/**
 * 예시 상담 기록 (학생 A): 회기노트 3개(2~4회기)와 사례개념화 2개 버전(2회기, 4회기).
 * 상담사가 직접 쓴 해석처럼 보이도록 미리 적어 둔 문장이다. 앱이 만든 문장이 아니다.
 * sessionAt(n) = n회기 날짜(밀리초)
 */
export function seedRecordsForA(studentId: string, counselorId: string, sessionAt: (n: number) => number) {
  const iso = (t: number) => new Date(t).toISOString();
  const note = (n: number, body: Omit<SessionNote, 'id' | 'studentId' | 'counselorId' | 'session' | 'date' | 'station' | 'createdAt' | 'updatedAt'>): SessionNote => ({
    id: `${studentId}-sn-${n}`,
    studentId,
    counselorId,
    session: n,
    date: toDateKey(sessionAt(n)),
    station: stationOfSession(n).name,
    createdAt: iso(sessionAt(n) + 2 * 3600_000),
    updatedAt: iso(sessionAt(n) + 2 * 3600_000),
    ...body,
  });

  const sessionNotes: SessionNote[] = [
    note(2, {
      summary: [
        '주의 신호: 특이 신호 없음.',
        '이번 주: 체크인 9회, 평균 강도 5.1, 주로 짜증·화남, 강도 7 이상은 밤(21~24시)에 몰림.',
        '다룰 순간: 단톡방 읽씹 8점, 동생이 물건을 허락 없이 씀 7점.',
        '과제 결과: 첫불 행성 미션 2/2 · 도전 "단톡방에 먼저 한마디 남기기" 완료(예상 7 → 실제 4).',
      ].join('\n'),
      content:
        '기분 측정기 결과(아침 4, 점심 6, 밤 3)를 함께 보며 하루 안에서도 감정이 크게 움직인다는 점을 확인함. 단톡방 도전은 예상보다 훨씬 덜 힘들었다고 보고해 예상과 실제의 차이를 짚어 줌. 이름 행성 소개: 감정을 생각·몸·행동 세 조각으로 나누고, 피하면 잠깐 편하지만 다음에 더 커지는 회피 순환을 설명함.',
      reaction:
        '단톡방 이야기를 할 때 "생각보다 별거 아니었다"며 웃음. 회피 순환을 보면서 "폰 엎어 두는 거 나도 맨날 함"이라고 스스로 자기 행동과 연결함. 밤에 화가 다시 올라온다는 말을 처음 꺼냄.',
      nextPlan: '도망 포착 기록을 함께 보며 피한 뒤 감정이 어떻게 됐는지 확인하기. 짜증이 밤에 몰리는 패턴을 더 탐색.',
      challengePlan: '1단계 · 수업 시간에 모르는 것 손 들고 질문하기 (챙겨갈 기술: 이름 행성)',
    }),
    note(3, {
      summary: [
        '주의 신호: 특이 신호 없음.',
        '이번 주: 체크인 10회, 평균 강도 5.4(지난주보다 0.3 높음), 주로 짜증·억울함, 강도 7 이상은 밤(21~24시)에 몰림.',
        '다룰 순간: 조별과제에서 나만 일하는 느낌 8점, 엄마가 내 말을 끝까지 안 들어줌 7점.',
        '과제 결과: 이름 행성 미션 3/3 · 도전 "수업 시간에 모르는 것 손 들고 질문하기" 다음 주로 넘김.',
      ].join('\n'),
      content:
        '도망 포착 기록("단톡방 읽씹 당했을 때 폰을 엎어버림. 피하니까 밤에 더 신경 쓰였음")을 회피 순환 그림 위에 같이 놓고 봄. 반대로 한 걸음에서 거실에 5분 나가 있었더니 기분이 3에서 5로 올라간 경험을 강화함. 질문하기 도전은 넘긴 것 자체를 문제 삼지 않고, 손 드는 장면을 떠올릴 때 몸에서 무엇이 느껴지는지 탐색함. 두근 행성 소개(바디스캔).',
      reaction:
        '도전을 못 한 것에 대해 처음엔 말을 아꼈으나, 넘겨도 괜찮다는 말에 긴장이 풀림. 손 드는 상상만 해도 "가슴이 막 뛰고 얼굴이 뜨거워진다"고 표현함. 바디스캔은 어색해했지만 끝까지 따라 함.',
      nextPlan: '두근 실험 경험 확인. 심장이 뛰어도 위험하지 않다는 것을 질문하기 재도전과 연결. 생각 함정은 다음 회기에.',
      challengePlan: '1단계 · 수업 시간에 모르는 것 손 들고 질문하기 재도전 (챙겨갈 기술: 이름 행성, 두근 행성)',
    }),
    note(4, {
      summary: [
        '주의 신호: 특이 신호 없음.',
        '이번 주: 체크인 11회, 평균 강도 5.5(지난주보다 0.9 높음), 주로 화남·억울함, 강도 7 이상은 밤(21~24시)에 몰림.',
        '다룰 순간: 억울함 9점 "조별과제에서 나만 일하는 느낌", 열받음 8점 "선생님이 나만 지목해서 혼냄".',
        '과제 결과: 두근 행성 미션 2/2 · 도전 "수업 시간에 모르는 것 손 들고 질문하기" 완료(예상 8 → 실제 5), 소감 "심장 엄청 뛰었는데 쌤이 좋은 질문이래".',
        '참고: 최근 도전 2번 모두 실제 마음 점수가 예상보다 2점 이상 낮아, 다음 단계 도전을 고려해볼 수 있어요.',
      ].join('\n'),
      content:
        '질문하기 도전 성공을 충분히 다룸. 예상(8)보다 실제(5)가 낮았던 경험이 두 번 연속이라는 점을 학생과 같이 확인함. 두근 실험 소감("1분쯤 지나니까 가라앉음")과 질문할 때의 두근거림을 연결. 거울 행성 소개: "선생님이 나만 지목했다", "동생이 일부러 그랬다"를 결론 건너뛰기의 예로 다룸.',
      reaction:
        '"쌤이 좋은 질문이래요" 할 때 표정이 밝았음. 결론 건너뛰기 설명에 "동생은 진짜 일부러 그러는 거 맞는데"라며 웃었지만, 친구별 시점으로 보니 "모르고 쓴 걸 수도 있다"고 말함.',
      nextPlan: '생각 함정 찾기·해석 검증 결과 확인. 단계를 올릴지는 가족 상황 도전 결과를 보고 결정. 5회기 너울 행성에서 밤 시간 감정 머무르기 연습 연결.',
      challengePlan: '1단계 · 동생에게 내 물건 쓸 땐 먼저 물어봐 달라고 차분하게 말하기 (챙겨갈 기술: 거울 행성, 두근 행성)',
    }),
  ];

  const v2: CaseFormulation['fields'] = {
    presenting:
      '친구·가족 관계에서 무시당했다고 느낄 때 짜증과 화가 크게 올라옴. 화가 나면 폰을 엎거나 방에 들어가 버리고, 밤에 그 일을 계속 곱씹으며 잠들기 어려워함.',
    predisposing:
      '맞벌이 가정으로 저녁 시간에 혼자 있는 경우가 많음. 초등 고학년 때 친한 친구 무리에서 갑자기 소외된 경험이 있다고 보고함. "말해 봤자 안 들어 준다"는 기대가 일찍부터 있었던 것으로 보임.',
    precipitating: '단톡방에서 읽고 답이 없을 때, 동생이 물건을 허락 없이 쓸 때, 조별과제에서 혼자 일한다고 느낄 때.',
    perpetuating:
      '피하기(폰 엎기, 방에 들어가기)로 그 순간은 편해지지만 밤에 곱씹으며 화가 더 커짐. 상대에게 직접 말하지 않으니 "역시 아무도 내 마음을 모른다"는 생각이 유지됨.',
    protective: '엄마와 친구 민지를 연락할 사람으로 등록함. 체육 시간, 음악 들으며 산책하기처럼 기분을 회복하는 활동이 있음. 회기에 꾸준히 참여함.',
    plan:
      '이름 행성: 감정을 세 조각으로 나누고 회피 순환을 이해하기. 3회기 두근 행성에서 몸 감각 알아차리기로 이어감. 1단계 도전으로 작은 다가가기 경험을 쌓기.',
  };

  const v4: CaseFormulation['fields'] = {
    presenting:
      v2.presenting +
      '\n· 최근 2주 감정 기록 대부분이 불쾌·높은 에너지(짜증·화남·억울함)에 몰려 있음.\n· 주별 평균 강도가 조금씩 오르는 중이라 다음 회기에 계속 볼 것.',
    predisposing: v2.predisposing,
    precipitating:
      v2.precipitating +
      '\n· 강도 7 이상 기록이 밤(21~24시)에 몰림 — 낮에 있었던 일을 밤에 혼자 곱씹는 시간과 겹침.\n· 학교에서는 "나만 지목당했다", 집에서는 "동생이 일부러 그랬다"는 해석이 함께 나옴.',
    perpetuating:
      v2.perpetuating +
      '\n· 도망 포착: 단톡방 읽씹에 폰을 엎어버림 → 밤에 더 신경 쓰임 (본인이 회피 순환을 알아차림).\n· 도전 2번 모두 실제 마음 점수가 예상보다 3점 낮음 — 일어나기 전의 걱정이 실제보다 크게 예상되는 경향.',
    protective:
      v2.protective +
      '\n· 앱 기록상 친구별 시점 렌즈를 쓴 뒤 강도가 가장 많이 내려감.\n· 용기의 별 2개: 단톡방에 먼저 말 걸기, 수업 시간에 질문하기.',
    plan:
      '거울 행성: "나만 지목당했다", "일부러 그랬다" 같은 결론 건너뛰기를 다루고 해석 검증 과제로 연결. 도전은 1단계를 유지하되 가족 상황(동생)으로 넓힘. 결과에 따라 2단계(친구에게 서운한 점 말하기) 검토. 5회기 너울 행성에서 밤 시간 감정 머무르기 연습.',
  };

  // 사례보고서 양식 (2회기: 기본 정보·장면 1개 → 4회기: 장면 2개·목표·위기 평가·전략까지)
  const r2: CaseReport = {
    ...emptyReport(),
    grade: '중2',
    referral: '학교 의뢰',
    referralMemo: '담임 선생님이 수업 중 지적 뒤 엎드려 있는 일이 잦다며 연결',
    complaintWords: '"애들이 저만 무시해요. 말해 봤자 아무도 안 들어요."',
    complaintSummary: '또래·가족 관계에서 무시당했다고 느낄 때 화와 억울함이 크게 올라오고, 표현하지 않고 피한 뒤 밤에 곱씹음.',
    functional: [
      { id: 'fn-a1', before: '수업 중 또래 앞에서 지적받음', thought: '나만 찍혔다', body: '가슴 답답', behavior: '고개 숙이고 침묵', shortTerm: '그 순간 안도', longTerm: '' },
    ],
    riskLevel: '낮음',
  };
  const r4: CaseReport = {
    ...r2,
    currentProblem:
      '불쾌·높은 에너지 감정(억울함·화남·무시당한 느낌)이 대부분이고 밤 시간에 강도가 높아짐.\n· 최근 4주 상위 감정 단어: 무시당한 느낌, 화남, 짜증, 억울함 순.',
    observation: '초반에는 단답이었으나 3회기부터 먼저 이번 주 일을 꺼냄. 억울했던 장면을 말할 때 목소리가 커지고 눈을 피함. 상담자에게 "쌤은 그래도 들어 주잖아요"라고 말함.',
    history: '초등 고학년 때 친한 친구 무리에서 갑자기 소외된 경험. 중1 2학기부터 수업 중 지적받은 뒤 엎드려 있는 일이 잦아짐(담임 보고).',
    relations: '맞벌이 가정, 저녁에 동생과 둘이 있는 시간이 김. 동생과 물건 문제로 자주 다툼. 학교에서는 친구 민지와 가깝고, 단톡방에서는 소외감을 자주 보고함.',
    functional: [
      { id: 'fn-a1', before: '수업 중 또래 앞에서 지적받음', thought: '나만 찍혔다, 다들 날 비웃는다', body: '가슴 답답', behavior: '고개 숙이고 침묵, 엎드림', shortTerm: '그 순간 안도', longTerm: '다음 수업 불안' },
      { id: 'fn-a2', before: '단톡방에서 내 말만 읽씹당함', thought: '역시 아무도 내 말 안 들어', body: '배 꼬임', behavior: '폰 엎기, 단톡방 나가기', shortTerm: '그 순간 안도', longTerm: '친구 관계 위축, 밤에 곱씹음' },
    ],
    corePattern: '또래 앞에서 무시·지적받는 상황에서 억울함 → 침묵·피하기 → 단기 안도 → 관계 위축과 다음 상황 불안 증가',
    riskMemo: '위기 신호 없음. 자해·자살 사고 부인. 힘들 때 엄마와 민지에게 연락할 수 있다고 말함.',
    crisisPhone: '1388 청소년상담전화 · 109 · 학교 상담실',
    goals: [
      { id: 'gl-a1', kind: '최종', text: '억울하거나 화날 때 피하지 않고 말로 표현할 수 있다', agreed: true, metric: '도전 미션 단계' },
      { id: 'gl-a2', kind: '과정', text: '강도 7 이상일 때 친구별 시점 렌즈로 다시 보기', agreed: true, metric: '정서 세분화 비율' },
    ],
    modulePlan: {
      1: { plan: '관계 형성, 앱 소개, 감정 좌표 익히기', done: true },
      2: { plan: '감정 세 조각, 회피 순환 이해', done: true },
      3: { plan: '몸 감각 알아차리기, 두근 실험', done: true },
      4: { plan: '결론 건너뛰기 · 마음 읽기 다루기, 해석 검증 과제', done: false },
      5: { plan: '밤 시간 감정 머무르기 (별똥별 지켜보기)', done: false },
    },
    hierarchy: [
      { step: 1, situation: '단톡방에 먼저 한마디 남기기 / 수업 중 질문하기', anxiety: 6 },
      { step: 2, situation: '친구에게 서운한 점 직접 말하기', anxiety: 8 },
      { step: 3, situation: '지적받은 뒤 선생님께 따로 내 입장 말하기', anxiety: 9 },
    ],
    supervisionAsk: '억울함을 다룰 때 학생 편을 드는 것처럼 비칠까 봐 조심스러움. 2단계로 올릴 시점 판단에 도움받고 싶음.',
  };

  const caseFormulations: CaseFormulation[] = [
    { id: `${studentId}-cf-2`, studentId, counselorId, session: 2, savedAt: iso(sessionAt(2) + 3 * 3600_000), fields: v2, report: r2 },
    { id: `${studentId}-cf-4`, studentId, counselorId, session: 4, savedAt: iso(sessionAt(4) + 3 * 3600_000), fields: v4, report: r4 },
  ];

  // 회기에서 지은 별자리 이름 2개 (이번 주에도 나타나는 별자리) — 이번 주 새 별자리(억울함)는 이름 없음
  const constellationNames: ConstellationName[] = [
    { word: '무시당한 느낌', name: '단톡방 자리', session: 2, at: iso(sessionAt(2) + 2 * 3600_000) },
    { word: '화남', name: '월요병 자리', session: 3, at: iso(sessionAt(3) + 2 * 3600_000) },
  ];

  // 엽서 4장 (1~4회기): 그 주의 밤하늘을 남긴 축소판
  const s = (word: string, valence: number, arousal: number, intensity: number): PostcardStar => ({ word, valence, arousal, intensity });
  const card = (n: number, stars: PostcardStar[], constellations: Postcard['constellations'], courage: number, memorable?: { word: string; situation: string; daysBefore: number }, extra: Partial<Postcard> = {}): Postcard => ({
    id: `${studentId}-pc-${n}`,
    studentId,
    session: n,
    date: toDateKey(sessionAt(n)),
    stars,
    constellations,
    courage,
    memorable: memorable && { word: memorable.word, situation: memorable.situation, date: iso(sessionAt(n) - memorable.daysBefore * 86400_000) },
    createdAt: iso(sessionAt(n) + 3600_000),
    ...extra,
  });
  const postcards: Postcard[] = [
    card(1, [s('짜증', -0.45, 0.55, 6), s('짜증', -0.3, 0.4, 5), s('재미있음', 0.55, 0.5, 6), s('열받음', -0.6, 0.7, 8), s('차분함', 0.45, -0.45, 3), s('서러움', -0.5, -0.35, 5)], [{ word: '짜증' }], 0, {
      word: '재미있음',
      situation: '체육시간에 골 넣음',
      daysBefore: 3,
    }),
    card(
      2,
      [s('무시당한 느낌', -0.4, 0.35, 7), s('억울함', -0.55, 0.6, 8), s('무시당한 느낌', -0.28, 0.5, 6), s('화남', -0.65, 0.45, 7), s('신남', 0.5, 0.6, 6), s('서운함', -0.35, 0.25, 5), s('지침', -0.4, -0.5, 4)],
      [{ word: '무시당한 느낌', name: '단톡방 자리' }],
      1,
      { word: '무시당한 느낌', situation: '단톡방에서 내 말만 읽씹당함', daysBefore: 4 },
      { skill: '호흡' },
    ),
    card(
      3,
      [s('화남', -0.6, 0.5, 7), s('무시당한 느낌', -0.35, 0.4, 6), s('열받음', -0.7, 0.72, 9), s('화남', -0.5, 0.62, 8), s('재미있음', 0.5, 0.45, 5), s('무시당한 느낌', -0.42, 0.28, 7), s('차분함', 0.4, -0.4, 3), s('억울함', -0.5, 0.55, 7)],
      [
        { word: '화남', name: '월요병 자리' },
        { word: '무시당한 느낌', name: '단톡방 자리' },
      ],
      0,
      { word: '열받음', situation: '선생님이 나만 지목해서 혼냄', daysBefore: 2 },
      { skill: '3인칭 관측일지', toNextMe: '화나면 숨 세 번 먼저' },
    ),
    card(
      4,
      [s('무시당한 느낌', -0.38, 0.38, 6), s('억울함', -0.52, 0.58, 7), s('무시당한 느낌', -0.3, 0.48, 5), s('억울함', -0.6, 0.66, 8), s('화남', -0.55, 0.5, 6), s('신남', 0.55, 0.62, 6), s('뿌듯함', 0.6, 0.3, 6), s('무시당한 느낌', -0.22, 0.3, 4), s('차분함', 0.42, -0.38, 3)],
      [
        { word: '무시당한 느낌', name: '단톡방 자리' },
        { word: '억울함' },
      ],
      1,
      { word: '뿌듯함', situation: '발표 끝까지 하고 내려옴', daysBefore: 2 },
      { skill: '친구별 시점', toNextMe: '단톡방에 먼저 말 걸어보기', observatoryNote: { text: '이번 주 정말 많이 버텼어', from: '이윤슬 선생님' } },
    ),
  ];

  return { sessionNotes, caseFormulations, constellationNames, postcards };
}
