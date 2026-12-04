import { z } from 'zod';
import { config } from '../lib/config.js';
import { query } from '../lib/db.js';

const AI_TIMEOUT_MS = 20_000;
const MIN_CONFIDENCE_THRESHOLD = 0.55;

const TRASH_CATEGORIES = [
  'Plastic',
  'Paper',
  'Food waste',
  'Leaves and garden waste',
  'Construction waste',
  'Metal',
  'Glass',
  'Mixed waste',
  'Other'
] as const;

const aiOutputSchema = z.object({
  trash_detected: z.boolean(),
  trash_category: z.enum(TRASH_CATEGORIES).nullable().optional(),
  waste_type: z.enum(['dry', 'wet', 'mixed', 'unknown']).default('unknown'),
  dimensions_cm: z
    .object({
      length: z.number().finite().min(0).max(5000).nullable().optional(),
      width: z.number().finite().min(0).max(5000).nullable().optional(),
      height: z.number().finite().min(0).max(5000).nullable().optional()
    })
    .nullable()
    .optional(),
  weight_kg: z
    .object({
      min: z.number().finite().min(0).max(5000).nullable().optional(),
      max: z.number().finite().min(0).max(5000).nullable().optional()
    })
    .nullable()
    .optional(),
  estimated_quantity: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(400).nullable().optional(),
  confidence: z.number().finite().min(0).max(1),
  image_quality_issue: z.string().trim().max(200).nullable().optional()
});

type AiOutput = z.infer<typeof aiOutputSchema>;

const ANALYSIS_PROMPT = `You are a campus sanitation inspection vision model.
Inspect the provided image carefully and return ONLY valid JSON matching this schema:
{
  "trash_detected": boolean,
  "trash_category": "Plastic" | "Paper" | "Food waste" | "Leaves and garden waste" | "Construction waste" | "Metal" | "Glass" | "Mixed waste" | "Other" | null,
  "waste_type": "dry" | "wet" | "mixed" | "unknown",
  "dimensions_cm": { "length": number | null, "width": number | null, "height": number | null },
  "weight_kg": { "min": number | null, "max": number | null },
  "estimated_quantity": string | null,
  "description": string | null,
  "confidence": number (0 to 1),
  "image_quality_issue": string | null
}
Rules:
- If no identifiable trash/litter/mess is visible, set trash_detected=false and trash_category=null.
- If the image is blurry, dark, obstructed, or unclear, note the issue in image_quality_issue and lower confidence.
- Dimensions (cm) and weight range (kg, max >= min) are approximate visual estimates; use null when they cannot reasonably be estimated.
- Keep description factual and concise (1-2 sentences).`;

async function fetchImageAsBase64(imageUrl: string): Promise<{ mimeType: string; base64: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(imageUrl, { signal: controller.signal });
    if (!res.ok) throw new Error(`Failed to fetch image (${res.status})`);
    const contentType = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const buf = Buffer.from(await res.arrayBuffer());
    return { mimeType: contentType, base64: buf.toString('base64') };
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(imageUrl: string): Promise<AiOutput> {
  const { mimeType, base64 } = await fetchImageAsBase64(imageUrl);
  const endpoint = `${config.ai.baseUrl}/models/${encodeURIComponent(config.ai.model)}:generateContent?key=${encodeURIComponent(config.ai.apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: ANALYSIS_PROMPT },
              { inline_data: { mime_type: mimeType, data: base64 } }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status})`);
    }
    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Empty Gemini response');
    return aiOutputSchema.parse(JSON.parse(rawText));
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiCompatible(imageUrl: string): Promise<AiOutput> {
  const { mimeType, base64 } = await fetchImageAsBase64(imageUrl);
  const endpoint = `${config.ai.baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: ANALYSIS_PROMPT },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } }
            ]
          }
        ]
      })
    });
    if (!res.ok) {
      throw new Error(`Vision API error (${res.status})`);
    }
    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) throw new Error('Empty vision API response');
    return aiOutputSchema.parse(JSON.parse(rawText));
  } finally {
    clearTimeout(timer);
  }
}

async function runWithRetry(imageUrl: string): Promise<AiOutput> {
  const fn = config.ai.provider === 'gemini' ? callGemini : callOpenAiCompatible;
  try {
    return await fn(imageUrl);
  } catch {
    return await fn(imageUrl);
  }
}

async function markManualReview(reportId: string, status: 'manual_review' | 'failed', reason: string) {
  await query(
    `UPDATE reports
     SET ai_analysis_status = $2,
         ai_manual_review_required = TRUE,
         ai_manual_review_reason = $3,
         ai_analyzed_at = NOW(),
         ai_provider = COALESCE($4, ai_provider),
         ai_model = COALESCE($5, ai_model)
     WHERE id = $1`,
    [reportId, status, reason, config.ai.provider, config.ai.model || null]
  );
}

/**
 * Runs trash recognition asynchronously for a newly submitted report.
 * Never throws or blocks report creation; falls back to manual_review on any uncertainty/failure.
 */
export async function analyzeReportImageAsync(reportId: string, imageUrl: string): Promise<void> {
  if (config.ai.provider === 'none' || !config.ai.apiKey) {
    await markManualReview(
      reportId,
      'manual_review',
      'AI vision provider is not configured; contractor manual review required.'
    ).catch((err) => console.error('AI fallback update failed:', err));
    return;
  }

  try {
    const result = await runWithRetry(imageUrl);
    const needsManualReview =
      !result.trash_detected ||
      result.confidence < MIN_CONFIDENCE_THRESHOLD ||
      Boolean(result.image_quality_issue);

    let manualReason: string | null = null;
    if (!result.trash_detected) {
      manualReason = 'AI did not identify visible trash in the photo. Please inspect manually.';
    } else if (result.image_quality_issue) {
      manualReason = `Image quality issue (${result.image_quality_issue}). Please inspect manually.`;
    } else if (result.confidence < MIN_CONFIDENCE_THRESHOLD) {
      manualReason = `Low AI confidence (${Math.round(result.confidence * 100)}%). Please inspect manually.`;
    }

    const minKg = result.weight_kg?.min ?? null;
    const maxKgRaw = result.weight_kg?.max ?? null;
    const maxKg = minKg !== null && maxKgRaw !== null && maxKgRaw < minKg ? minKg : maxKgRaw;

    await query(
      `UPDATE reports
       SET ai_analysis_status = $2,
           ai_trash_detected = $3,
           ai_trash_category = $4,
           ai_waste_type = $5,
           ai_dim_length_cm = $6,
           ai_dim_width_cm = $7,
           ai_dim_height_cm = $8,
           ai_weight_min_kg = $9,
           ai_weight_max_kg = $10,
           ai_estimated_quantity = $11,
           ai_description = $12,
           ai_confidence = $13,
           ai_manual_review_required = $14,
           ai_manual_review_reason = $15,
           ai_analyzed_at = NOW(),
           ai_provider = $16,
           ai_model = $17
       WHERE id = $1`,
      [
        reportId,
        needsManualReview ? 'manual_review' : 'completed',
        result.trash_detected,
        result.trash_detected ? (result.trash_category ?? 'Other') : null,
        result.waste_type ?? 'unknown',
        result.dimensions_cm?.length ?? null,
        result.dimensions_cm?.width ?? null,
        result.dimensions_cm?.height ?? null,
        minKg,
        maxKg,
        result.estimated_quantity ?? null,
        result.description ?? null,
        result.confidence,
        needsManualReview,
        manualReason,
        config.ai.provider,
        config.ai.model
      ]
    );
  } catch (err) {
    console.error('AI analysis failed for report', reportId, err);
    await markManualReview(
      reportId,
      'failed',
      'AI image analysis failed or timed out; please review the original photo manually.'
    ).catch((e) => console.error('AI error status update failed:', e));
  }
}
