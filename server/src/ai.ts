import axios from 'axios';

/**
 * Generates an AI-powered SEO and content health summary of the audited page.
 * Respects the AI_PROVIDER env variable ('groq' or 'gemini').
 * Fails gracefully by throwing an error which the caller can handle.
 */
export async function generateAISummary(
  url: string,
  title: string | null,
  metaDescription: string | null,
  headings: string[],
  wordCount: number,
  imagesMissingAlt: number,
  responseTimeMs: number
): Promise<string> {
  const provider = (process.env.AI_PROVIDER || 'groq').toLowerCase();
  const headingsList = headings.slice(0, 5).join(', ') || 'None';

  const prompt = `You are a professional website auditor and SEO expert.
Analyze the following metadata extracted from a scanned page:
- URL: ${url}
- Title Tag: ${title || 'MISSING'}
- Meta Description: ${metaDescription || 'MISSING'}
- H1 Headings: ${headingsList}
- Word Count: ${wordCount}
- Images Missing Alt Text: ${imagesMissingAlt}
- Server Response Time: ${responseTimeMs}ms

Write a concise 2-to-3 sentence plain-English summary of what this website appears to be, and its overall SEO and technical accessibility health. Identify the main gap if any. Keep the writing professional and objective. Do not write any greeting, intro, or markdown formatting, just return the 2-3 sentences.`;

  if (provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured in the environment.');
    }

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 150
        }
      },
      { timeout: 5000 }
    );

    const summary = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!summary) {
      throw new Error('Invalid or empty response structure from Gemini API.');
    }
    return summary.trim();

  } else {
    // Default to Groq
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is not configured in the environment.');
    }

    try {
      const response = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          model: 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.2,
          max_tokens: 150
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          timeout: 5000
        }
      );

      const summary = response.data?.choices?.[0]?.message?.content;
      if (!summary) {
        throw new Error('Invalid or empty response structure from Groq API.');
      }
      return summary.trim();
    } catch (err: any) {
      if (err.response) {
        console.error('Groq API Error Response:', JSON.stringify(err.response.data));
      }
      throw err;
    }
  }
}
