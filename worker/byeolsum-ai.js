/**
 * 별숨 AI 중계 Worker (Cloudflare Workers)
 *
 * 앱(GitHub Pages)은 이 Worker에만 요청하고, OpenRouter API 키는 Worker 안에서만 붙인다.
 * 이 파일에는 키가 없다. 키·모델·한도 저장소는 모두 Cloudflare 화면에서 넣는다.
 *
 * Cloudflare 화면에서 설정할 것
 *  - Secret    OPENROUTER_API_KEY : OpenRouter 키 (sk-or-...). 코드·저장소·채팅에 적지 않는다
 *  - Text      MODEL              : OpenRouter 모델 ID (2단계에서 정함. ":free" 모델은 거절)
 *  - KV 바인딩  RATE_LIMIT         : 하루 횟수 제한용 KV namespace
 *  - (선택) Text ALLOWED_ORIGIN    : 허용할 사이트. 비우면 https://sookyung42893-cmd.github.io
 *  - (선택) Text DISABLED_MODES     : 모든 기기에서 끌 기능 (쉼표로). 예: "note-polish" 또는 "emotion-words,note-polish"
 *
 * 요청 (POST, JSON)
 *  { "mode": "emotion-words" | "note-polish", "input": "...", "choices": ["..."]? , "hint": "..."? }
 *   - choices: (emotion-words) 앱이 가진 세부 감정 단어 후보. 이 안에서만 고르게 한다
 *   - hint   : (emotion-words) 상위 감정·사분면 같은 짧은 힌트
 * 응답
 *  { "ok": true, "output": "모델이 쓴 글" } 또는 { "ok": false, "error": "코드" }
 *
 * 상태 확인: GET /health  →  키·모델·KV가 설정됐는지만 true/false로 알려준다 (값은 절대 내보내지 않음)
 */

const DEFAULT_ORIGIN = 'https://sookyung42893-cmd.github.io';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

/** 기능별 설정: 시스템 프롬프트 · 입력 길이 · 같은 IP 하루 횟수 · 최대 토큰 */
const MODES = {
  'emotion-words': {
    maxInput: 300,
    perDay: 30,
    maxTokens: 200,
    temperature: 0.2,
    system: [
      '너는 청소년 정서조절 앱의 "감정 단어 도우미"다.',
      '사용자가 적은 상황 메모를 보고, 그때 느꼈을 법한 세부 감정 단어 후보 3개를 고른다.',
      '후보 단어 목록이 주어지면 반드시 그 목록 안의 단어만 고른다.',
      '각 단어에 청소년이 이해하기 쉬운 한 줄 뜻풀이(25자 이내)를 붙인다.',
      '조언, 위로, 해석, 판단, 질문은 절대 쓰지 않는다.',
      '반드시 아래 JSON 하나만 출력한다. 다른 글자는 쓰지 않는다.',
      '{"words":[{"word":"단어","meaning":"뜻풀이"},{"word":"단어","meaning":"뜻풀이"},{"word":"단어","meaning":"뜻풀이"}]}',
    ].join('\n'),
  },
  'note-polish': {
    maxInput: 1000,
    perDay: 20,
    maxTokens: 600,
    // 상담 기록은 흔들림 없이 원문에 붙어 있어야 하므로 0
    temperature: 0,
    system: [
      '너는 학교 상담사의 회기노트 작성을 돕는다.',
      '상담사가 키워드나 짧은 메모로 적은 내용을 상담 기록 문체(간결한 서술형, 개조식 허용)로만 정리한다.',
      '원문에 없는 새로운 사실, 해석, 진단, 평가, 추측, 조언을 절대 추가하지 않는다.',
      '원문에 없는 사람, 장소, 숫자, 날짜를 만들지 않는다.',
      '원문의 줄임말·호칭·고유한 표현(예: 쌤, 단톡방)은 다른 말로 바꾸지 말고 그대로 쓴다.',
      '누가 무엇을 했는지 원문에 분명하지 않으면 주어나 행위자를 새로 정하지 말고 원문 표현을 그대로 살린다.',
      '내용을 바꾸지 말고 조사·어미·문장 연결만 보완한다. 확실하지 않으면 원문 그대로 둔다.',
      '원문에 쓰인 단어를 그대로 쓰고, 원문에 없는 명사를 새로 쓰지 않는다. 숫자는 원문 그대로 두고 단위나 뜻(점수, 개수 등)을 붙이지 않는다.',
      '원문의 줄 순서와 항목을 유지한다. 항목을 합치거나 사이에 인과관계(때문에, 그래서)를 만들지 않는다.',
      '[학생], [날짜], [아이디] 같은 대괄호 자리표시는 글자 그대로 둔다.',
      '정리한 기록 문장만 출력한다. 머리말, 설명, 따옴표는 쓰지 않는다.',
      '',
      '예시 1) 원문: 숙제 안 해옴. 엄마랑 싸움 얘기. 울먹임',
      '좋은 정리: 숙제를 해 오지 않음. 엄마와 싸운 이야기를 함. 울먹임.',
      '나쁜 정리: 숙제를 하지 않아 엄마와 갈등이 생겼고 이로 인해 슬퍼함. (원문에 없는 인과와 해석을 추가함)',
      '예시 2) 원문: 도전 성공. 예상 7 실제 4. 쌤이 칭찬함. 다음 주 동생 도전',
      '좋은 정리: 도전에 성공함. 예상 7, 실제 4. 쌤이 칭찬함. 다음 주 동생 도전.',
      '나쁜 정리: 예상 점수는 7점이었으나 4점을 받음. 상담교사가 칭찬함. 다음 주에는 동생과 함께 도전함. (숫자의 뜻, 호칭, 행위자를 추측함)',
    ].join('\n'),
  },
};

const json = (body, status, origin) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(origin ? corsHeaders(origin) : {}),
    },
  });

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/** 서버에서 끈 기능 목록 */
function disabledModes(env) {
  return String(env.DISABLED_MODES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 오늘 날짜(한국 시간) — 하루 횟수는 한국 자정에 새로 센다 */
function todayKST() {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || DEFAULT_ORIGIN).trim();
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    // 상태 확인 (브라우저 주소창으로 열 수 있게 Origin 검사 없음, 설정 여부만)
    if (request.method === 'GET' && url.pathname === '/health') {
      const key = String(env.OPENROUTER_API_KEY || '').trim();
      // ?check=1 이면 OpenRouter에 이 키가 유효한지 물어보고 상태 숫자만 알려준다 (키·응답 내용은 내보내지 않음)
      let keyCheck;
      if (url.searchParams.get('check') === '1' && key) {
        try {
          const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
          keyCheck = r.status;
        } catch {
          keyCheck = 'unreachable';
        }
      }
      return json(
        {
          ok: true,
          hasKey: Boolean(key),
          keyLooksRight: key.startsWith('sk-or-'),
          ...(keyCheck !== undefined ? { keyCheck } : {}),
          hasModel: Boolean(env.MODEL),
          modelAllowed: Boolean(env.MODEL) && !String(env.MODEL).endsWith(':free'),
          hasRateLimit: Boolean(env.RATE_LIMIT),
          disabledModes: disabledModes(env),
          allowedOrigin: allowed,
        },
        200,
      );
    }

    // 허용한 사이트에서 온 요청만 (CORS)
    if (origin !== allowed) return json({ ok: false, error: 'origin-not-allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'POST') return json({ ok: false, error: 'method-not-allowed' }, 405, origin);

    // 설정이 덜 됐으면 OpenRouter를 부르지 않는다 (비용 보호)
    if (!env.OPENROUTER_API_KEY || !env.MODEL || !env.RATE_LIMIT) return json({ ok: false, error: 'not-configured' }, 503, origin);
    if (String(env.MODEL).endsWith(':free')) return json({ ok: false, error: 'free-model-not-allowed' }, 503, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'bad-json' }, 400, origin);
    }

    const mode = MODES[body?.mode];
    if (!mode) return json({ ok: false, error: 'bad-mode' }, 400, origin);
    // 서버 스위치: 여기서 끈 기능은 어느 기기에서도 쓸 수 없다 (앱은 조용히 기존 방식으로)
    if (disabledModes(env).includes(body.mode)) return json({ ok: false, error: 'mode-disabled' }, 503, origin);
    const input = typeof body.input === 'string' ? body.input.trim() : '';
    if (!input) return json({ ok: false, error: 'empty-input' }, 400, origin);
    if (input.length > mode.maxInput) return json({ ok: false, error: 'input-too-long', max: mode.maxInput }, 413, origin);

    // 같은 IP 하루 횟수 제한 (기능별로 따로 센다)
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const key = `${body.mode}:${todayKST()}:${ip}`;
    const used = Number((await env.RATE_LIMIT.get(key)) || 0);
    if (used >= mode.perDay) return json({ ok: false, error: 'daily-limit', limit: mode.perDay }, 429, origin);
    await env.RATE_LIMIT.put(key, String(used + 1), { expirationTtl: 60 * 60 * 48 });

    // 사용자 메시지 만들기
    let user = input;
    if (body.mode === 'emotion-words') {
      const choices = Array.isArray(body.choices)
        ? body.choices.filter((c) => typeof c === 'string' && c.length <= 12).slice(0, 60)
        : [];
      const hint = typeof body.hint === 'string' ? body.hint.slice(0, 40) : '';
      user = [
        `상황 메모: ${input}`,
        hint ? `참고(감정 위치): ${hint}` : '',
        choices.length ? `후보 단어 목록: ${choices.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    let upstream;
    try {
      upstream = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          // 키는 여기서만 붙는다. 붙여넣을 때 섞인 앞뒤 공백·줄바꿈은 지운다
          Authorization: `Bearer ${String(env.OPENROUTER_API_KEY).trim()}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': allowed,
          'X-Title': 'byeolsum',
        },
        body: JSON.stringify({
          model: env.MODEL,
          max_tokens: mode.maxTokens,
          temperature: mode.temperature,
          // 답 전에 보이지 않게 '생각'하느라 토큰 한도를 다 쓰지 않도록 생각 단계는 끈다
          reasoning: { enabled: false },
          messages: [
            { role: 'system', content: mode.system },
            { role: 'user', content: user },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      return json({ ok: false, error: 'upstream-unreachable' }, 502, origin);
    }

    // OpenRouter의 오류 내용은 그대로 내보내지 않는다 (상태 코드만)
    if (!upstream.ok) return json({ ok: false, error: 'upstream-error', status: upstream.status }, 502, origin);
    const data = await upstream.json().catch(() => null);
    const output = data?.choices?.[0]?.message?.content;
    if (typeof output !== 'string' || !output.trim()) {
      // 내용은 내보내지 않고, 왜 비었는지(끝난 이유 · 생각 토큰 여부)만 알려준다
      const c = data?.choices?.[0];
      return json({ ok: false, error: 'empty-output', finish: c?.finish_reason ?? null, reasoning: Boolean(c?.message?.reasoning), contentType: Array.isArray(c?.message?.content) ? 'array' : typeof c?.message?.content }, 502, origin);
    }

    return json({ ok: true, output: output.trim(), remaining: mode.perDay - used - 1 }, 200, origin);
  },
};
