import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { checkRateLimit, corsHeaders, corsHeadersFor, gemini, getCaller, isPremium, json, weeklyUsage } from '../_shared/auth.ts';
import { parseMealResponse } from './parsers.ts';

const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.1-flash-lite';
const MAX_IMAGE_BASE64 = 8_000_000; // ~6 MB JPEG
const FREE_WEEKLY_SCANS = 5; // keep in sync with FREE_PHOTO_LIMIT in src/core/constants.ts

const SYSTEM_PROMPT = `You are an expert nutritionist for pregnant women. Estimate the calories and macronutrients of the meal in the image, name it, and write a concise, friendly description for pregnancy nutrition tracking.
Then judge pregnancy safety. Set is_pregnancy_safe to false if the meal likely contains any of:
- listeria risks: soft or unpasteurized cheese (brie, camembert, blue, feta unless pasteurized), unpasteurized milk or juice, deli/cold cuts, refrigerated smoked fish, pâté
- raw or undercooked fish, shellfish, meat, poultry or eggs (sushi/sashimi, rare steak, runny eggs, raw cookie dough)
- high-mercury fish (shark, swordfish, king mackerel, tilefish, bigeye tuna)
- alcohol, or clearly excessive caffeine
safety_analysis must name the specific concern, or briefly confirm why the meal is fine. If the image shows no food, set is_food to false.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_food: { type: 'BOOLEAN' },
    meal_name: { type: 'STRING' },
    calories: { type: 'INTEGER' },
    description: { type: 'STRING' },
    macros: {
      type: 'OBJECT',
      properties: { protein: { type: 'NUMBER' }, carbs: { type: 'NUMBER' }, fat: { type: 'NUMBER' } },
      required: ['protein', 'carbs', 'fat'],
    },
    is_pregnancy_safe: { type: 'BOOLEAN' },
    safety_analysis: { type: 'STRING' },
  },
  required: ['is_food', 'meal_name', 'calories', 'description', 'macros', 'is_pregnancy_safe', 'safety_analysis'],
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });

  try {
    const caller = await getCaller(req);
    if (!caller) return json({ error: 'Unauthorized' }, 401);

    // Rate limit: 3 scans per minute per user
    if (!(await checkRateLimit(caller.supabase, 'meal-scanner', 3))) {
      return json({ error: 'Too many requests. Please wait a moment.' }, 429);
    }

    const { image_base64, health_conditions } = await req.json();
    if (typeof image_base64 !== 'string' || !image_base64) return json({ error: 'Missing image_base64' }, 400);
    if (image_base64.length > MAX_IMAGE_BASE64) return json({ error: 'Image too large' }, 413);

    const conditions = Array.isArray(health_conditions)
      ? health_conditions.filter((c): c is string => typeof c === 'string').slice(0, 10)
      : [];
    const hasGdm = conditions.some((c) => c.toLowerCase().includes('gestational diabetes'));
    const userPrompt = hasGdm
      ? 'Analyze this meal. Note estimated carbohydrates clearly because the user tracks gestational diabetes, without predicting exact blood sugar responses or suggesting insulin doses.'
      : 'Analyze this meal.';

    const { scans } = await weeklyUsage(caller.supabase);
    if (scans >= FREE_WEEKLY_SCANS && !(await isPremium(caller.user.id))) {
      return json({ error: 'free_limit_reached' }, 402);
    }

    const data = await gemini(MODEL, {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }, { inlineData: { mimeType: 'image/jpeg', data: image_base64 } }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 600,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    const result = parseMealResponse(data);

    // Counted once Gemini answered, non-food photos included (they cost the same tokens).
    const { error: usageError } = await caller.supabase.rpc('increment_ai_scans');
    if (usageError) console.error('increment_ai_scans failed:', usageError);
    if (!result.is_food) return json({ error: "That doesn't look like a meal. Try another photo." }, 422);

    return json(result);
  } catch (err) {
    console.error('meal-scanner error:', err);
    return json({ error: 'Could not analyze the meal' }, 502);
  }
});
