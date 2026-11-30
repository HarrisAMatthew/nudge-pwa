import { GoogleGenAI } from '@google/genai';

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
      model: 'gemini-3.6-flash',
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