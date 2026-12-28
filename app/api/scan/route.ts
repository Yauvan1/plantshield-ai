import { NextResponse } from 'next/server';
import { allowRequest } from '@/lib/rate-limit';

export const runtime = 'nodejs';
const MAX_DATA_URL_LENGTH = 12 * 1024 * 1024;

export async function POST(request: Request) {
  if (!allowRequest(request, 'scan', 8)) return NextResponse.json({ error: 'Too many scan requests. Please wait a minute and try again.' }, { status: 429 });
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'Photo analysis needs GROQ_API_KEY. Add a free GroqCloud key, or use the sample preview.' }, { status: 503 });
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_DATA_URL_LENGTH * 2 + 100_000) return NextResponse.json({ error: 'Choose an image under 8 MB.' }, { status: 413 });
  let body: { image?: unknown; previousImage?: unknown; plantName?: unknown; species?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  if (typeof body.image !== 'string' || body.image.length > MAX_DATA_URL_LENGTH) return NextResponse.json({ error: 'Choose an image under 8 MB.' }, { status: 400 });
  if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(body.image)) return NextResponse.json({ error: 'Use a JPEG, PNG, WEBP or GIF image.' }, { status: 400 });
  const previousImage = typeof body.previousImage === 'string' && body.previousImage.length <= MAX_DATA_URL_LENGTH && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(body.previousImage) ? body.previousImage : null;

  const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
  const selectedName = typeof body.plantName === 'string' ? body.plantName.slice(0, 80) : '';
  const selectedSpecies = typeof body.species === 'string' ? body.species.slice(0, 120) : '';
  const plantContext = `User-selected plant name: ${selectedName || 'not provided'}. User-saved species label: ${selectedSpecies || 'not provided'}.`;
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, temperature: 0.2, max_completion_tokens: 1400, response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You are a cautious visual plant assistant. Describe only directly visible evidence; never infer trailing or climbing growth unless stems/vines visibly trail or climb. If species evidence is insufficient, return Unknown, null identification_confidence, and up to 3 possible_identifications. Never overwrite or assert a saved label is incorrect without clear diagnostic evidence; uncertain differences are only a possible mismatch. Never diagnose health or disease. You may list visible warning signs (yellow leaves, brown spots, pest-like marks) only as observations, with confidence separate from identification confidence. possible_causes must be possibilities, not diagnoses. Severity must be low, medium, high, or unknown only when a visible concern exists; otherwise unknown. disease_assessment_confidence must be null unless visible evidence supports an assessment. Return visual_health_score as an integer 0-100 only if the overall visible leaf condition can reasonably be estimated from this photo; otherwise null. Label it a visual estimate and never imply measurement. Return visual_score_note explaining limits, and score_components as {leaf_condition, hydration_indicators, visible_damage, growth_indicators}, each integer 0-100 or null only where visible. Never infer hidden roots, watering history, or growth from a single frame. When a previous photo is provided, compare only directly visible changes and use comparison={supported,changes,new_leaves,damage_change,limitations}; new_leaves is true/false/null, damage_change is improved/worsened/unchanged/uncertain. If framing or evidence is not comparable, supported=false and changes=[]; do not claim recovery. Keep care recommendations grounded in the leading predicted species; provisional whenever identification confidence is not high. Say unknown for uncertain facts. Output JSON keys: identification,common_name,scientific_name,identification_confidence,possible_identifications,species_label_match,image_is_plant,observations,possible_causes,severity,disease_assessment_confidence,visual_health_score,visual_score_note,score_components,comparison,actions,care_is_provisional,care{light,watering,soil,humidity,temperature,mature_size,toxicity,native_range},limitations. No chemical products.' },
          { role: 'user', content: [ { type: 'text', text: `Identify and assess only visible evidence. ${plantContext} ${previousImage ? 'The first photo is the previous check-in; the second photo is current. Compare only clearly visible changes.' : ''} If uncertain, say so and do not contradict the saved label.` }, ...(previousImage ? [{ type: 'image_url', image_url: { url: previousImage, detail: 'high' } }] : []), { type: 'image_url', image_url: { url: body.image, detail: 'high' } } ] },
        ],
      }),
    });
    if (!response.ok) {
      const info = await response.json().catch(() => ({}));
      console.error('Plant scan provider error', response.status, JSON.stringify(info).slice(0, 1200));
      return NextResponse.json({ error: response.status === 429 ? 'The Groq free-plan limit was reached. Please wait and try again later.' : 'The scan service could not complete this check-in.' }, { status: response.status === 429 ? 429 : 502 });
    }
    let payload: any;
    try {
      payload = await response.json();
    } catch {
      return NextResponse.json({ error: 'The scan service returned an unreadable response. Please try again.' }, { status: 502 });
    }
    const raw = payload.choices?.[0]?.message?.content;
    if (typeof raw !== 'string') return NextResponse.json({ error: 'The scan service returned an unreadable result. Please try again.' }, { status: 502 });
    let result: Record<string, any>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected a JSON object.');
      result = parsed as Record<string, any>;
    } catch {
      console.error('Plant scan provider returned invalid JSON.');
      return NextResponse.json({ error: 'The scan service returned an invalid assessment. Please try again.' }, { status: 502 });
    }
    const choices = (v: unknown) => Array.isArray(v) ? v.filter((item): item is string => typeof item === 'string').slice(0, 8) : [];
    const identificationConfidence = ['low', 'medium', 'high'].includes(result.identification_confidence) ? result.identification_confidence : null;
    const labelMatch = ['match', 'possible_mismatch', 'uncertain'].includes(result.species_label_match) ? result.species_label_match : 'uncertain';
    const possibleIdentifications = choices(result.possible_identifications);
    const topCandidate = possibleIdentifications[0] || '';
    const normalizedSpecies = (value: string) => value.toLocaleLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const candidateDiffersFromSavedLabel = Boolean(selectedSpecies && topCandidate && normalizedSpecies(topCandidate) !== normalizedSpecies(selectedSpecies));
    const possibleSpeciesMismatch = Boolean(result.image_is_plant === true && selectedSpecies && (labelMatch === 'possible_mismatch' || (labelMatch === 'uncertain' && candidateDiffersFromSavedLabel)));
    return NextResponse.json({
      identification: typeof result.identification === 'string' ? result.identification.slice(0, 180) : 'Unable to identify from this image',
      commonName: typeof result.common_name === 'string' ? result.common_name.slice(0, 100) : 'Unknown',
      scientificName: typeof result.scientific_name === 'string' ? result.scientific_name.slice(0, 120) : 'Not identified',
      identificationConfidence,
      possibleIdentifications,
      selectedSpecies,
      possibleSpeciesMismatch,
      imageIsPlant: result.image_is_plant === true,
      observations: choices(result.observations), possibleCauses: choices(result.possible_causes), severity: ['low','medium','high'].includes(result.severity) ? result.severity : 'unknown',
      diseaseAssessmentConfidence: ['low','medium','high'].includes(result.disease_assessment_confidence) ? result.disease_assessment_confidence : null,
      visualHealthScore: Number.isInteger(result.visual_health_score) && result.visual_health_score >= 0 && result.visual_health_score <= 100 ? result.visual_health_score : null,
      visualScoreNote: typeof result.visual_score_note === 'string' ? result.visual_score_note.slice(0, 300) : 'A single photo cannot measure overall plant health.',
      scoreComponents: Object.fromEntries(['leaf_condition','hydration_indicators','visible_damage','growth_indicators'].map(key => [key, Number.isInteger(result.score_components?.[key]) && result.score_components[key] >= 0 && result.score_components[key] <= 100 ? result.score_components[key] : null])),
      comparison: previousImage && result.comparison && typeof result.comparison === 'object' ? { supported: result.comparison.supported === true, changes: choices(result.comparison.changes), newLeaves: [true,false].includes(result.comparison.new_leaves) ? result.comparison.new_leaves : null, damageChange: ['improved','worsened','unchanged','uncertain'].includes(result.comparison.damage_change) ? result.comparison.damage_change : 'uncertain', limitations: typeof result.comparison.limitations === 'string' ? result.comparison.limitations.slice(0,300) : 'Photo framing can limit comparisons.' } : null,
      careIsProvisional: result.care_is_provisional !== false || identificationConfidence !== 'high',
      care: Object.fromEntries(['light', 'watering', 'soil', 'humidity', 'temperature', 'mature_size', 'toxicity', 'native_range'].map(key => [key, typeof result.care?.[key] === 'string' ? result.care[key].slice(0, 220) : 'Not certain from this photo'])) as Record<string, string>,
      actions: choices(result.actions), limitations: typeof result.limitations === 'string' ? result.limitations.slice(0, 500) : 'A photo cannot confirm a diagnosis. Check the whole plant and its growing conditions.',
      confidence: null, model,
    });
  } catch (error) {
    console.error('Plant scan request failed', error);
    return NextResponse.json({ error: 'Could not reach the scan service. Check your connection and try again.' }, { status: 502 });
  }
}
