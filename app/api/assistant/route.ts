import { NextResponse } from 'next/server';
import { allowRequest } from '@/lib/rate-limit';

export const runtime = 'nodejs';
type Message = { role: 'user' | 'assistant'; content: string };

export async function POST(request: Request) {
  if (!allowRequest(request, 'assistant', 20)) return NextResponse.json({ error: 'Too many questions in a short time. Please wait a minute and try again.' }, { status: 429 });
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'The care assistant needs GROQ_API_KEY configured on the server.' }, { status: 503 });
  let body: { messages?: unknown; plants?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 20) return NextResponse.json({ error: 'Send between 1 and 20 messages.' }, { status: 400 });
  const messages = (body.messages as Message[]).filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 2500) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') return NextResponse.json({ error: 'The latest message must be from you.' }, { status: 400 });
  const plants = Array.isArray(body.plants) ? body.plants.slice(0, 30).map((p: any) => ({ name: String(p?.name || '').slice(0, 80), species: String(p?.species || '').slice(0, 120), location: String(p?.location || '').slice(0, 120), light: String(p?.light || '').slice(0, 80), water: String(p?.water || '').slice(0, 80) })) : [];
  try {
    const model = process.env.GROQ_TEXT_MODEL || process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 700,
        messages: [ { role: 'system', content: `You are PlantShield's careful plant-care assistant. Use the user's saved plant context when relevant. Ask a clarifying question if key details are missing. Express uncertainty clearly. Do not diagnose disease from text or photos, and do not recommend chemical pesticides, herbicides, fungicides, or unsafe treatments. Suggest low-risk observation and care steps, and advise contacting a local horticulture extension or qualified professional for serious or spreading damage. Saved plants (user supplied): ${JSON.stringify(plants)}` }, ...messages ],
      }),
    });
    if (!response.ok) {
      console.error('Care assistant provider error', response.status, (await response.text()).slice(0, 1000));
      return NextResponse.json({ error: response.status === 429 ? 'The Groq free-plan limit was reached. Please wait and try again shortly.' : 'The assistant could not answer right now.' }, { status: response.status === 429 ? 429 : 502 });
    }
    const payload = await response.json();
    const answer = payload.choices?.[0]?.message?.content;
    if (typeof answer !== 'string') return NextResponse.json({ error: 'The assistant returned an empty answer.' }, { status: 502 });
    return NextResponse.json({ answer, model });
  } catch (error) {
    console.error('Care assistant request failed', error);
    return NextResponse.json({ error: 'Could not reach the assistant. Check your connection and try again.' }, { status: 502 });
  }
}
