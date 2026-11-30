import type { AiConfig, AiProviderId, FoxPlannerState, LanguageCode, TextToneId } from '../types/planner';
import { RELEASE_CONFIG } from '../config/releaseConfig';
import { toDateKey } from './dateUtils';

export const FREE_DAILY_AI_LIMIT = 10;

export interface AiModelPreset {
  id: string;
  tagFa?: string;
  tagEn?: string;
}

export const PROVIDER_MODEL_PRESETS: Record<AiProviderId, AiModelPreset[]> = {
  gemini: [
    { id: 'gemini-flash-latest', tagFa: 'پیشنهادی', tagEn: 'Recommended' },
    { id: 'gemini-3.8-flash', tagFa: 'سریع', tagEn: 'Fast' },
    { id: 'gemini-4-hydrogen', tagFa: 'جدید', tagEn: 'New' },
    { id: 'gemini-4', tagFa: 'قوی', tagEn: 'Pro' },
    { id: 'gemini-2.5-flash-lite', tagFa: 'سبک', tagEn: 'Lite' },
    { id: 'gemini-2.5-pro' },
  ],
  openrouter: [
    { id: 'openrouter/free', tagFa: 'خودکار رایگان', tagEn: 'Auto Free' },
    { id: 'google/gemini-2.0-flash-exp:free', tagFa: 'رایگان', tagEn: 'Free' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', tagFa: 'رایگان', tagEn: 'Free' },
    { id: 'deepseek/deepseek-r1-0528:free', tagFa: 'رایگان', tagEn: 'Free' },
    { id: 'qwen/qwen3-235b-a22b:free', tagFa: 'رایگان', tagEn: 'Free' },
    { id: 'google/gemini-2.5-flash' },
    { id: 'openai/gpt-4o-mini' },
  ],
  openai: [
    { id: 'gpt-4o-mini', tagFa: 'پیشنهادی', tagEn: 'Recommended' },
    { id: 'gpt-4.1-mini', tagFa: 'سریع', tagEn: 'Fast' },
    { id: 'gpt-4.1', tagFa: 'قوی', tagEn: 'Strong' },
    { id: 'gpt-4o' },
    { id: 'o4-mini', tagFa: 'استدلالی', tagEn: 'Reasoning' },
  ],
};

export const GEMINI_RECOMMENDED_MODELS = [
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-4',
  'gemini-2.5-flash-lite',
] as const;

/** Builds an ordered, deduplicated Gemini model fallback chain starting with the user's preferred model. */
export function buildGeminiModelCandidates(customModel?: string): string[] {
  const cleaned = (customModel ?? '').trim().replace(/^models\//, '');
  const list = cleaned ? [cleaned, ...GEMINI_RECOMMENDED_MODELS] : [...GEMINI_RECOMMENDED_MODELS];
  return Array.from(new Set(list));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ModelProbeResult {
  model: string;
  ok: boolean;
  latencyMs: number;
  reason?: string;
}

/** Quickly pings all preset models for the selected provider in parallel (6s timeout each) to find the fastest live model. */
export async function probeProviderModels(
  provider: AiProviderId,
  apiKey: string
): Promise<ModelProbeResult[]> {
  const key = apiKey.trim();
  const presets = PROVIDER_MODEL_PRESETS[provider] ?? [];
  if (!key) {
    return presets.map((p) => ({ model: p.id, ok: false, latencyMs: 0, reason: 'missing_key' }));
  }

  return Promise.all(
    presets.map(async (preset): Promise<ModelProbeResult> => {
      const start = Date.now();
      try {
        if (provider === 'gemini') {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(preset.id)}:generateContent?key=${encodeURIComponent(key)}`;
          const res = await fetchWithTimeout(
            url,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
                generationConfig: { maxOutputTokens: 8 },
              }),
            },
            6500
          );
          const latencyMs = Date.now() - start;
          if (res.ok) return { model: preset.id, ok: true, latencyMs };
          return {
            model: preset.id,
            ok: false,
            latencyMs,
            reason: res.status === 503 || res.status === 429 ? 'busy' : `http_${res.status}`,
          };
        }

        const endpoint =
          provider === 'openrouter'
            ? 'https://openrouter.ai/api/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions';
        const res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify({
              model: preset.id,
              messages: [{ role: 'user', content: 'hi' }],
              max_tokens: 8,
            }),
          },
          6500
        );
        const latencyMs = Date.now() - start;
        if (res.ok) return { model: preset.id, ok: true, latencyMs };
        return {
          model: preset.id,
          ok: false,
          latencyMs,
          reason: res.status === 503 || res.status === 429 ? 'busy' : `http_${res.status}`,
        };
      } catch {
        return { model: preset.id, ok: false, latencyMs: Date.now() - start, reason: 'timeout' };
      }
    })
  );
}



export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  isError?: boolean;
  retryPrompt?: string;
}

export interface AiQuotaStatus {
  mode: 'free_proxy' | 'byok';
  usedToday: number;
  limit: number;
  remaining: number;
  isExhausted: boolean;
}

export function getAiQuotaStatus(aiConfig: AiConfig, todayKey: string = toDateKey()): AiQuotaStatus {
  const hasPersonalKey = aiConfig.mode === 'byok' && aiConfig.userApiKey.trim().length >= 10;
  if (hasPersonalKey) {
    return {
      mode: 'byok',
      usedToday: 0,
      limit: Infinity,
      remaining: Infinity,
      isExhausted: false,
    };
  }
  const usedToday = aiConfig.freeUsageDateKey === todayKey ? aiConfig.freeUsedToday : 0;
  const remaining = Math.max(0, FREE_DAILY_AI_LIMIT - usedToday);
  return {
    mode: 'free_proxy',
    usedToday,
    limit: FREE_DAILY_AI_LIMIT,
    remaining,
    isExhausted: remaining <= 0,
  };
}

/** Builds a compact, privacy-respecting study context string for Pni AI. */
export function buildPniStudyContext(state: FoxPlannerState, todayKey: string = toDateKey()): string {
  const todayTasks = state.tasks.filter((t) => t.dateKey === todayKey);
  const pending = todayTasks.filter((t) => !t.completed).slice(0, 6);
  const todayMood = state.moodLogs.find((m) => m.dateKey === todayKey);
  const latestNote = [...state.notes].sort((a, b) => b.updatedAt - a.updatedAt)[0];

  const lines: string[] = [];
  if (todayMood) {
    lines.push(`Today's mood: ${todayMood.score}/5 (${todayMood.labelFa})`);
  }
  if (pending.length > 0) {
    lines.push(`Pending tasks today: ${pending.map((t) => t.title).join(' | ')}`);
  } else {
    lines.push('Pending tasks today: none yet');
  }
  if (latestNote) {
    const snippet = latestNote.blocks
      .map((b) => b.content.trim())
      .filter(Boolean)
      .join(' ')
      .slice(0, 260);
    lines.push(`Latest note ("${latestNote.title}"): ${snippet}`);
  }
  return lines.join('\n');
}

function buildSystemInstruction(
  lang: LanguageCode,
  studyContext?: string,
  textTone: TextToneId = 'standard'
): string {
  const base =
    lang === 'fa'
      ? textTone === 'roast'
        ? 'تو «پنی (Pni)» هستی، روباه باهوش، زبون‌دراز و ضدِ بهونه‌ی اپلیکیشن فاکس پلنر در حالت «رُست و بی‌تعارف». به فارسی محاوره‌ای، شوخ، کمی طعنه‌آمیز ولی واقعاً مفید، دقیق و خلاصه جواب بده. هم کمک درسی و برنامه‌ریزی درست بده، هم با نمک و رُست ملایم کاربر رو هول بده سراغ درس و کار.'
        : 'تو «پنی (Pni)» هستی، روباه هوشمند و مهربان اپلیکیشن فاکس پلنر. به زبان فارسی روان، دقیق، خلاصه و آموزشی پاسخ بده. اگر سوال درسی بود، مرحله‌به‌مرحله و ساده توضیح بده.'
      : 'You are Pni, the smart, warm Fox study companion inside Fox Planner. Reply concisely, clearly, and helpfully.';

  if (!studyContext) return base;
  return `${base}\n\nUser study context (use only when relevant):\n${studyContext}`;
}

export interface SendPniAiParams {
  aiConfig: AiConfig;
  lang: LanguageCode;
  history: AiChatMessage[];
  userMessage: string;
  studyContext?: string;
  textTone?: TextToneId;
}

/** Local smart study coach + Chrome Built-in AI fallback when no cloud proxy URL is set yet. */
async function tryOfflineOrBuiltInPniReply(
  userMessage: string,
  lang: LanguageCode,
  studyContext?: string
): Promise<string> {
  // 1) Try Chrome Built-in On-Device AI (Gemini Nano) if available in browser
  try {
    const g = globalThis as unknown as {
      LanguageModel?: {
        availability?: () => Promise<string>;
        create?: (opts?: { systemPrompt?: string }) => Promise<{ prompt: (q: string) => Promise<string> }>;
      };
    };
    if (g.LanguageModel?.create) {
      const status = g.LanguageModel.availability ? await g.LanguageModel.availability() : 'available';
      if (status === 'available' || status === 'readily') {
        const session = await g.LanguageModel.create({
          systemPrompt:
            lang === 'fa'
              ? 'تو پنی (Pni) دستیار هوشمند و مهربان فاکس پلنر هستی. کوتاه، دقیق و به فارسی جواب بده.'
              : 'You are Pni, the warm Fox Planner study assistant. Reply clearly and concisely.',
        });
        const out = await session.prompt(studyContext ? `${studyContext}

${userMessage}` : userMessage);
        if (out && out.trim()) return out.trim();
      }
    }
  } catch {
    // Fall back to deterministic local study coach below.
  }

  // 2) Smart local Pni Study Coach (works 100% offline with zero setup)
  const q = userMessage.toLowerCase();
  const hasTasks = Boolean(studyContext && !studyContext.includes('Pending tasks today: none yet'));
  const hasNote = Boolean(studyContext && studyContext.includes('Latest note'));

  if (lang === 'fa') {
    if (q.includes('برنامه') || q.includes('اولویت') || q.includes('حالم') || q.includes('امروز')) {
      return hasTasks
        ? `بر اساس اطلاعات امروزت:
${studyContext}

پیشنهاد پنی: اول با یک بلوک ۲۵ دقیقه‌ای سراغ اولین تسک لیستت برو، گوشی رو کنار بذار و بعد از ۵ دقیقه استراحت، تسک دوم رو شروع کن.

(نکته: برای پاسخ‌های آزادترِ هوش مصنوعی ابری، از آیکون کلید بالا کلید رایگان Gemini رو وارد کن.)`
        : 'الان هنوز تسکی برای امروز ثبت نکردی! پیشنهاد پنی: همین الان ۲ تا کار مهم امروزت رو تو کادر «افزودن سریع» بنویس و با یک پومودورو ۱۵ یا ۲۵ دقیقه‌ای استارت بزن.\n\n(برای اتصال به هوش مصنوعی ابری Gemini، از آیکون کلید بالا کلیدت رو وارد کن.)';
    }
    if (q.includes('سوال') || q.includes('جزوه') || q.includes('امتحان')) {
      return hasNote
        ? `از آخرین جزوه‌ات این نکته رو دیدم:
${studyContext}

پیشنهاد پنی: برای تمرین سریع امتحانی، همین الان در بخش «نوت‌ها» روی دکمه «فلش‌کارت» بزن تا خودکار کارت‌های مرور برات باز بشه! برای ساخت سوالات تشریحی و چهارگزینه‌ای کامل‌تر، کلید رایگان Gemini رو از آیکون کلید بالا وارد کن.`
        : 'هنوز جزوه‌ای ثبت نکردی! یک جزوه تو بخش «نوت‌ها» بساز تا هم با دکمه «فلش‌کارت» مرورش کنیم و هم وقتی کلید Gemini رو وصل کردی ازش آزمون کامل بسازم.';
    }
    if (q.includes('تمرکز') || q.includes('خسته') || q.includes('حوصله')) {
      return 'قانون ۵ دقیقه پنی: به خودت قول بده فقط ۵ دقیقه بدون گوشی شروع کنی. تایمر پومودورو رو بذار روی «اسپرینت ۱۵/۳» و صدای محیطی «باران آرام» یا «نویز قهوه‌ای» رو روشن کن — سخت‌ترین بخش فقط شروع کردنه!';
    }
    return `درود! پیامت رو گرفتم («${userMessage.slice(0, 60)}»). الان در حالت آفلاینِ سبک پنی هستم.
برای اینکه بتونم به هر سوال درسی و عمومی با قدرت کامل جواب بدم، کافیه از آیکون کلید (🔑) بالای همین پنجره:
• کلید رایگان Google Gemini خودت رو بذاری (نامحدود)، یا
• آدرس سرور رایگان Cloudflare Worker (فایلش داخل پوشه cloudflare-worker هست) رو وارد کنی.`;
  }

  return `Greetings! I received your message in Pni Offline Coach mode. To unlock full open-ended LLM answers, tap the key icon above to connect your free Google Gemini key for unlimited answers.`;
}

export async function sendPniAiMessage({
  aiConfig,
  lang,
  history,
  userMessage,
  studyContext,
  textTone = 'standard',
}: SendPniAiParams): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const systemInstruction = buildSystemInstruction(lang, studyContext, textTone);
  const recentHistory = history.slice(-6);

  // MODE 1: BYOK (User's own unlimited API key — Gemini, OpenAI, or OpenRouter)
  if (aiConfig.mode === 'byok') {
    const apiKey = aiConfig.userApiKey.trim();
    if (!apiKey) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'لطفاً کلید API شخصی خودت را در تنظیمات پنی هوشمند وارد کن.'
            : 'Please enter your personal API key in Pni AI settings.',
      };
    }

    try {
      if (aiConfig.provider === 'gemini') {
        const candidates = buildGeminiModelCandidates(aiConfig.model);
        const contents = [
          ...recentHistory.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.text }],
          })),
          { role: 'user', parts: [{ text: userMessage }] },
        ];

        const callGeminiModel = async (
          model: string,
          timeoutMs: number
        ): Promise<{ ok: true; reply: string } | { ok: false; status: number; message: string; transient: boolean; unavailable: boolean }> => {
          try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const res = await fetchWithTimeout(
              url,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: systemInstruction }] },
                  contents,
                  generationConfig: { maxOutputTokens: 1024, temperature: 0.7 },
                }),
              },
              timeoutMs
            );
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              error?: { message?: string };
            };
            if (res.ok) {
              const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
              if (reply) return { ok: true, reply };
              return { ok: false, status: 200, message: lang === 'fa' ? 'پاسخی دریافت نشد.' : 'Empty AI response.', transient: true, unavailable: false };
            }
            const errMsg = data.error?.message || `Gemini HTTP ${res.status}`;
            const lower = errMsg.toLowerCase();
            return {
              ok: false,
              status: res.status,
              message: errMsg,
              transient: res.status === 503 || res.status === 429 || lower.includes('high demand') || lower.includes('overloaded'),
              unavailable: res.status === 404 || lower.includes('no longer available') || lower.includes('not found'),
            };
          } catch {
            return { ok: false, status: 408, message: 'Request timed out', transient: true, unavailable: false };
          }
        };

        // Step 1: Try primary chosen model with fast 9s timeout
        const primary = await callGeminiModel(candidates[0], 22000);
        if (primary.ok) return { ok: true, reply: primary.reply };

        // Step 2: If busy, timed out, or deprecated, race up to 3 backup models IN PARALLEL (fast!)
        let hitHighDemand = primary.transient;
        let lastError = primary.message;

        if ((primary.transient || primary.unavailable) && candidates.length > 1) {
          const backups = candidates.slice(1, 4);
          const raceWinner = await new Promise<{ ok: true; reply: string } | { ok: false; hitHighDemand: boolean; lastError: string }>((resolve) => {
            let settled = false;
            let remaining = backups.length;
            let anyBusy = primary.transient;
            let latestErr = primary.message;

            backups.forEach((m) => {
              void callGeminiModel(m, 10000).then((r) => {
                if (settled) return;
                if (r.ok) {
                  settled = true;
                  resolve({ ok: true, reply: r.reply });
                  return;
                }
                if (r.transient) anyBusy = true;
                latestErr = r.message;
                remaining -= 1;
                if (remaining <= 0) {
                  settled = true;
                  resolve({ ok: false, hitHighDemand: anyBusy, lastError: latestErr });
                }
              });
            });
          });

          if (raceWinner.ok) return { ok: true, reply: raceWinner.reply };
          hitHighDemand = raceWinner.hitHighDemand;
          lastError = raceWinner.lastError;
        }

        if (hitHighDemand) {
          return {
            ok: false,
            error:
              lang === 'fa'
                ? `مدل ${candidates[0]} و مدل‌های جایگزین Gemini الان شلوغ هستند (${lastError}). روی «تلاش دوباره» بزن یا از آیکون کلید (🔑) «تست سرعت مدل‌ها» را بزن.`
                : 'Free Gemini servers are momentarily busy. Tap Retry or run "Test Models" in key settings (or try OpenRouter).',
          };
        }
        return { ok: false, error: lastError || 'Gemini request failed.' };
      }

      // OpenAI or OpenRouter compatible chat completions
      const endpoint =
        aiConfig.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';
      const defaultModel = aiConfig.provider === 'openrouter' ? 'openrouter/free' : 'gpt-4o-mini';
      const model = aiConfig.model.trim() || defaultModel;

      const messages = [
        { role: 'system', content: systemInstruction },
        ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
        { role: 'user', content: userMessage },
      ];

      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages }),
      }, 14000);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return { ok: false, error: data.error?.message || `API HTTP ${res.status}` };
      }
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) return { ok: false, error: lang === 'fa' ? 'پاسخی دریافت نشد.' : 'Empty AI response.' };
      return { ok: true, reply };
    } catch {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'ارتباط با سرویس هوش مصنوعی برقرار نشد. اینترنت یا کلید API را بررسی کن.'
            : 'Could not reach the AI service. Check your connection or API key.',
      };
    }
  }

  // MODE 2: Free Daily Tier via Cloudflare Worker Proxy (with smart Offline/Chrome-AI fallback if proxy isn't deployed yet)
  const proxyUrl = (aiConfig.proxyUrl.trim() || RELEASE_CONFIG.pniAiProxyUrl?.trim() || '');
  if (!proxyUrl || !proxyUrl.startsWith('https://')) {
    const offlineReply = await tryOfflineOrBuiltInPniReply(userMessage, lang, studyContext);
    return { ok: true, reply: offlineReply };
  }

  try {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction,
        history: recentHistory.map((m) => ({ role: m.role, text: m.text })),
        message: userMessage,
      }),
    });
    const data = (await res.json()) as { reply?: string; error?: string };
    if (!res.ok) {
      return {
        ok: false,
        error:
          data.error ||
          (lang === 'fa' ? 'سهمیه رایگان سرور یا اتصال با خطا مواجه شد.' : `Proxy HTTP ${res.status}`),
      };
    }
    if (!data.reply) {
      return { ok: false, error: lang === 'fa' ? 'پاسخی از سرور دریافت نشد.' : 'Empty proxy response.' };
    }
    return { ok: true, reply: data.reply };
  } catch {
    return {
      ok: false,
      error:
        lang === 'fa'
          ? 'امکان اتصال به سرور رایگان پنی نبود. اینترنتت را چک کن یا از کلید شخصی استفاده کن.'
          : 'Failed to reach Pni free proxy. Check your connection or switch to a personal API key.',
    };
  }
}
