/**
 * Fox Planner — Pni AI Free-Tier Proxy (Cloudflare Worker)
 *
 * Keeps your Gemini API key 100% secret on the server while giving every Fox Planner user
 * a free daily quota (default: 10 messages/day per IP).
 *
 * Environment secret required in Cloudflare dashboard:
 *   GEMINI_API_KEY = your Google AI Studio Gemini API key
 */

const DAILY_LIMIT = 10;
const dailyBuckets = new Map();

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: corsHeaders(),
      });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: 'Server GEMINI_API_KEY is not configured.' }), {
        status: 500,
        headers: corsHeaders(),
      });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'anonymous';
    const dayKey = new Date().toISOString().slice(0, 10);
    const rateKey = `${ip}:${dayKey}`;
    const used = dailyBuckets.get(rateKey) || 0;

    if (used >= DAILY_LIMIT) {
      return new Response(
        JSON.stringify({
          error: 'سهمیه رایگان امروزت (۱۰ پیام) تمام شده است. برای استفاده نامحدود کلید API شخصی خودت را وارد کن.',
        }),
        { status: 429, headers: corsHeaders() }
      );
    }

    try {
      const body = await request.json();
      const message = String(body.message || '').trim();
      if (!message) {
        return new Response(JSON.stringify({ error: 'Empty message' }), {
          status: 400,
          headers: corsHeaders(),
        });
      }

      const systemInstruction = String(body.systemInstruction || 'You are Pni, a helpful study assistant.');
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
      const contents = [
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.text || '') }],
        })),
        { role: 'user', parts: [{ text: message }] },
      ];

      const fallbackModels = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash-lite'];
      let reply = '';
      let lastStatus = 502;
      let lastErr = 'Upstream AI error';

      for (const model of fallbackModels) {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
          }),
        });
        const data = await upstream.json();
        if (upstream.ok) {
          reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
          if (reply) break;
        } else {
          lastStatus = upstream.status;
          lastErr = data.error?.message || `Upstream HTTP ${upstream.status}`;
          if (upstream.status !== 404 && upstream.status !== 429 && upstream.status !== 503) break;
        }
      }

      if (!reply) {
        return new Response(JSON.stringify({ error: lastErr }), {
          status: lastStatus,
          headers: corsHeaders(),
        });
      }
      dailyBuckets.set(rateKey, used + 1);

      return new Response(JSON.stringify({ reply, remaining: Math.max(0, DAILY_LIMIT - (used + 1)) }), {
        status: 200,
        headers: corsHeaders(),
      });
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid request payload' }), {
        status: 400,
        headers: corsHeaders(),
      });
    }
  },
};
