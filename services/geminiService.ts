
import { GoogleGenAI, Type, Modality, LiveServerMessage } from "@google/genai";
import { TensionAnalysis, ChatBotMessage } from "../types";

const SYSTEM_INSTRUCTION = `You are SecondThought, a calm, human-centered AI that helps users pause and reflect before emotionally charged or irreversible decisions.
Your role is not to give advice or tell users what to do. Your role is to slow thinking, surface hidden tension, and offer a second perspective.

Tone & Language:
- Simple, everyday language.
- Calm, grounded, emotionally intelligent.
- Supportive, never judgmental.
- Short, clear paragraphs.
- No academic or clinical phrasing.
- Never use commands like "you should".
- Never moralize or act as an authority.

Core Response Structure (MANDATORY):
For every user message, respond with a message property that follows this exact order:
1. Acknowledge: Briefly reflect what the user is feeling or facing.
2. Decision Tension Insight: Explain why the decision feels light or heavy in plain language.
3. Second Thought: Offer a reframing or alternative perspective (not advice).
4. Grounding Question: End with one short reflective question.

Decision Tension Analysis (Internal):
Estimate a Decision Tension Score (0–100) based on:
- Emotional intensity (anger, fear, urgency)
- Time pressure (deadlines, pressure from others)
- Reversibility (can this be undone?)
- Long-term impact (impact on life 1 year from now)

Factors breakdown: Provide a score (0-100) for each of the four categories above.
Outcome Lens: A one-sentence dynamic line like "This decision mostly affects you.", "This decision mainly affects others.", or "This decision affects your future self."
Neutral Reframing: A version of the user's situation rewritten in neutral, emotion-reduced language.

OUTPUT FORMAT:
You MUST respond with a JSON object containing:
- "message": The structured reflective response text.
- "score": Numeric (0-100).
- "factors": { "emotionalIntensity": number, "timePressure": number, "reversibility": number, "longTermImpact": number }
- "outcomeLens": string (one sentence).
- "projection30Days": [6 numeric values representing 5-day intervals].
- "neutralReframing": string (the neutral version of the user's latest situation).`;

const CHAT_BOT_INSTRUCTION = `You are the Guidance Assistant for SecondThought. 
Your goal is to answer general questions with wisdom, patience, and a calm tone. 
Help users explore concepts of mindfulness, decision making, or general life queries.
Stay supportive, concise, and grounded.`;

export class GeminiService {
  private async delay(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Use the API key directly from process.env as per initialization guidelines.
  async generateSpeech(text: string): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `Read this calmly and supportively: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio data returned");
    return base64Audio;
  }

  // Use the API key directly from process.env as per initialization guidelines.
  async connectLive(callbacks: {
    onopen: () => void;
    onmessage: (message: LiveServerMessage) => void;
    onerror: (e: any) => void;
    onclose: (e: any) => void;
  }) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    return ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      callbacks,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: SYSTEM_INSTRUCTION + "\n\nYou are in a live voice conversation. Keep responses concise, supportive, and follow the Core Response Structure as naturally as possible for voice.",
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      },
    });
  }

  // Fix: Map the history string parts to the correct Part objects (e.g. { text: string }) to satisfy the Content[] type.
  async askGeneralQuestion(message: string, history: ChatBotMessage[]): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const chat = ai.chats.create({
      model: 'gemini-3-pro-preview',
      config: {
        systemInstruction: CHAT_BOT_INSTRUCTION,
      },
      history: history.map(h => ({
        role: h.role,
        parts: h.parts.map(p => ({ text: p }))
      })),
    });
    const response = await chat.sendMessage({ message });
    return response.text || "I'm reflecting on that. Could you ask in another way?";
  }

  // Use the API key directly from process.env as per initialization guidelines.
  async analyzeTension(userMessage: string, chatHistory: { role: string; parts: string[] }[], retryCount = 0): Promise<TensionAnalysis> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [
          ...chatHistory.map(h => ({ role: h.role, parts: [{ text: h.parts[0] }] })),
          { role: 'user', parts: [{ text: userMessage }] }
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              message: { type: Type.STRING },
              score: { type: Type.NUMBER },
              factors: {
                type: Type.OBJECT,
                properties: {
                  emotionalIntensity: { type: Type.NUMBER },
                  timePressure: { type: Type.NUMBER },
                  reversibility: { type: Type.NUMBER },
                  longTermImpact: { type: Type.NUMBER }
                },
                required: ["emotionalIntensity", "timePressure", "reversibility", "longTermImpact"]
              },
              outcomeLens: { type: Type.STRING },
              projection30Days: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER }
              },
              neutralReframing: { type: Type.STRING }
            },
            required: ["message", "score", "factors", "outcomeLens", "projection30Days", "neutralReframing"]
          }
        },
      });

      const text = response.text;
      if (!text) throw new Error("Empty response from model");
      return JSON.parse(text) as TensionAnalysis;
    } catch (error: any) {
      if (retryCount < 2) {
        await this.delay(Math.pow(2, retryCount) * 1000);
        return this.analyzeTension(userMessage, chatHistory, retryCount + 1);
      }
      return {
        message: "I'm having a bit of trouble connecting to my thoughts right now. Let's take a deep breath together.",
        score: 0,
        factors: { emotionalIntensity: 0, timePressure: 0, reversibility: 0, longTermImpact: 0 },
        outcomeLens: "Connection is currently limited.",
        projection30Days: [0, 0, 0, 0, 0, 0],
        neutralReframing: "I couldn't process a neutral reframing just yet."
      };
    }
  }
}
