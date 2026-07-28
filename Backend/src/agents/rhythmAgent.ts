import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateRhythm(mood: string, bpm: number) {
    const prompt = `
    You are a professional electronic music producer programming a drum machine.
    Create a 4-bar drum loop that perfectly fits a ${bpm} BPM track with this mood: "${mood}".

    CRITICAL RULES:
    1. We are using a 4/4 time signature. 
    2. Output a continuous array of drum hits.
    3. For "pitch", you MUST ONLY use one of these three exact strings: "Kick", "Snare", or "HiHat".
    4. For "duration", use 0.25 (16th note), 0.5 (8th note), or 1.0 (quarter note) to space out the hits. The sum of all durations MUST equal exactly 16 beats (4 bars).
    5. Typical Pattern: Kick on the downbeats, Snare on beats 2 and 4, HiHats filling the gaps. 

    Output strictly valid JSON matching this structure:
    {
      "notes": [
        { "pitch": "Kick", "duration": 0.5, "velocity": 100 },
        { "pitch": "HiHat", "duration": 0.5, "velocity": 80 },
        { "pitch": "Snare", "duration": 1.0, "velocity": 110 }
      ]
    }
    `;

    const model = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        generationConfig: { responseMimeType: "application/json" }
    });

    const result = await withAiRetry(
        () => model.generateContent(prompt),
        "Rhythm Agent"
    );

    return JSON.parse(result.response.text());
}