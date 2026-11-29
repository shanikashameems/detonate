import { GoogleGenAI, Type } from '@google/genai';

interface RawDetectedItem {
  id?: string;
  label?: string;
  box_2d?: number[];
  usd?: number;
  estimated_value_usd?: number;
  roast?: string;
}

export interface SanitizedDetectedItem {
  id: string;
  label: string;
  box_2d: [number, number, number, number];
  estimated_value_usd: number;
  roast: string;
}

function computeIoU(a: [number, number, number, number], b: [number, number, number, number]): number {
  const y1 = Math.max(a[0], b[0]);
  const x1 = Math.max(a[1], b[1]);
  const y2 = Math.min(a[2], b[2]);
  const x2 = Math.min(a[3], b[3]);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea === 0) return 0;
  const areaA = Math.max(1, (a[2] - a[0]) * (a[3] - a[1]));
  const areaB = Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
  return interArea / (areaA + areaB - interArea);
}

function sanitizeDetectedItems(raw: RawDetectedItem[]): SanitizedDetectedItem[] {
  const mapped: SanitizedDetectedItem[] = raw
    .filter((item) => Array.isArray(item.box_2d) && item.box_2d.length === 4)
    .map((item, idx) => {
      const nums = (item.box_2d as number[]).map((v) => Number(v) || 0);
      const isUnitScale = nums.every((v) => v >= 0 && v <= 1) && nums.some((v) => v > 0 && v < 1);
      const scaled = isUnitScale ? nums.map((v) => v * 1000) : nums;

      const [rawYmin, rawXmin, rawYmax, rawXmax] = scaled;
      const ymin = Math.max(0, Math.min(985, Math.round(Math.min(rawYmin, rawYmax))));
      const xmin = Math.max(0, Math.min(985, Math.round(Math.min(rawXmin, rawXmax))));
      const ymax = Math.max(ymin + 15, Math.min(1000, Math.round(Math.max(rawYmin, rawYmax))));
      const xmax = Math.max(xmin + 15, Math.min(1000, Math.round(Math.max(rawXmin, rawXmax))));

      const valueRaw = item.usd ?? item.estimated_value_usd;

      return {
        id: item.id && item.id.trim() ? item.id.trim() : `obj_${idx + 1}`,
        label: (item.label && item.label.trim() ? item.label.trim() : `TARGET ${idx + 1}`).toUpperCase(),
        box_2d: [ymin, xmin, ymax, xmax] as [number, number, number, number],
        estimated_value_usd: Math.max(5, Math.round(Number(valueRaw) || 45)),
        roast:
          item.roast && item.roast.trim()
            ? item.roast.trim()
            : 'Reduced to finely calibrated dust.',
      };
    })
    .filter((item) => {
      const w = item.box_2d[3] - item.box_2d[1];
      const h = item.box_2d[2] - item.box_2d[0];
      return w >= 20 && h >= 20 && !(w > 940 && h > 940);
    });

  const deduped: SanitizedDetectedItem[] = [];
  for (const item of mapped) {
    const duplicate = deduped.some((kept) => computeIoU(kept.box_2d, item.box_2d) > 0.72);
    if (!duplicate) {
      deduped.push({ ...item, id: `obj_${deduped.length + 1}` });
    }
    if (deduped.length >= 8) break;
  }
  return deduped;
}

export function resolveServerApiKey(): string | undefined {
  const candidates = [process.env.GEMINI_API_KEY, process.env.VITE_GEMINI_API_KEY];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (
      trimmed &&
      trimmed !== 'MY_GEMINI_API_KEY' &&
      trimmed !== 'your_api_key_here'
    ) {
      return trimmed;
    }
  }
  return undefined;
}

export async function detectObjectsFromImage(
  imageBase64: unknown,
  mimeType: unknown
): Promise<{ status: number; body: { objects: SanitizedDetectedItem[] } | { error: string } }> {
  const apiKey = resolveServerApiKey();
  if (!apiKey) {
    return {
      status: 500,
      body: {
        error:
          'Gemini API key is not configured on the server. Set GEMINI_API_KEY (or VITE_GEMINI_API_KEY) in environment variables.',
      },
    };
  }

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return {
      status: 400,
      body: { error: 'Missing base64 image payload.' },
    };
  }

  const safeMime =
    typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: imageBase64,
            },
          },
          {
            text: 'Return the top 8 most prominent distinct physical objects with tight [ymin, xmin, ymax, xmax] (0-1000), label (max 2 words), usd (integer), and roast (max 10 words).',
          },
        ],
      },
      config: {
        temperature: 0.1,
        maxOutputTokens: 1024,
        thinkingConfig: {
          thinkingBudget: 0,
        },
        systemInstruction:
          'Fast precision object detector. Identify up to the 8 clearest distinct objects in any scene with tight [ymin, xmin, ymax, xmax] bounding boxes (0-1000 integers), max 2-word uppercase label, integer usd value, and max 10-word roast.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            propertyOrdering: ['label', 'box_2d', 'usd', 'roast'],
            properties: {
              label: {
                type: Type.STRING,
                description: 'Max 2-word uppercase object name.',
              },
              box_2d: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description: 'Tight [ymin, xmin, ymax, xmax] integer box (0-1000).',
              },
              usd: {
                type: Type.INTEGER,
                description: 'Integer replacement value in USD.',
              },
              roast: {
                type: Type.STRING,
                description: 'Max 10-word stress-relief roast.',
              },
            },
            required: ['label', 'box_2d', 'usd', 'roast'],
          },
        },
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText);
    const objects = sanitizeDetectedItems(Array.isArray(parsed) ? parsed : []);

    if (objects.length === 0) {
      return {
        status: 422,
        body: {
          error:
            'No distinct objects were detected in that frame. Try a clearer photo or launch the Demo Desk.',
        },
      };
    }

    return {
      status: 200,
      body: { objects },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Vision analysis failed.';
    const status =
      message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
    return {
      status,
      body: { error: message },
    };
  }
}
