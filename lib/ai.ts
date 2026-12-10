import { GoogleGenAI, Type } from '@google/genai';


export async function generateNudgeMessage(
  taskTitle: string,
  hoursUntilDue: number,
  description?: string | null,
  effort: string = 'medium'
): Promise<string> {
  const timeText =
    hoursUntilDue <= 0
      ? 'overdue'
      : hoursUntilDue < 1
      ? `due in ${Math.max(1, Math.round(hoursUntilDue * 60))} minutes`
      : `due in ${Math.round(hoursUntilDue)} hours`;

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY?.trim() });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `You are an anti-procrastination coach. Write a single push notification body (max 15 words, no quotes, no emojis) to help the user start this task right now by suggesting a tiny 2-minute first step (Base this first step off of what the task is, ex: studying/reviewing for a test, doing research for an interview, checking an email for an assignment deadline).
Task: "${taskTitle}"
Deadline: ${timeText}`,
    });

    const text = response.text?.trim();
    if (text) return text;
  } catch (err) {
    console.error('Gemini error, using fallback:', err);
  }

  return `Due soon (${timeText}). Spend just 2 minutes getting started.`;
}


export async function estimateLeadHours(
  title: string,
  description: string | null,
  priority: string
): Promise<number> {
  // Default fallbacks by priority if AI fails
  const defaults: Record<string, number> = {
    low: 12,
    medium: 24,
    high: 72,
  };

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY?.trim() });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Determine how many hours BEFORE the due date the user should start getting reminded about this task.
Rules:
- Pay close attention to any earlier deadlines mentioned in the description (e.g., "RSVP 3 days before" -> return at least 96 so they have a day of buffer before the 72-hour cutoff).
- Factor in priority: high = earlier start, low = closer to deadline.
- Return ONLY a single positive integer (number of hours). No text, no units.

Task: "${title}"
Description: "${description || 'None'}"
Priority: ${priority}`,
    });

    const parsed = parseInt(response.text?.trim() || '', 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 720) {
      return parsed;
    }
  } catch (err) {
    console.error('Gemini lead time error, using default:', err);
  }

  return defaults[priority] ?? 24;
}

export async function generateSubtasks(
  taskTitle: string,
  description?: string | null
): Promise<string[]> {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY?.trim() });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Break this task into 3 to 5 tiny, actionable micro-steps (max 10 words each) to help someone stop procrastinating and start immediately.
Task: "${taskTitle}"
Details: "${description || 'None'}"`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    });

    const parsed = JSON.parse(response.text || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 5);
    }
  } catch (err) {
    console.error('Gemini subtask error:', err);
  }

  return ['Open the necessary files or app', 'Spend 2 minutes outlining the first step', 'Complete the first small section'];
}