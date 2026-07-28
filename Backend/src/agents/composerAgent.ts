import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateMelody(mood: string, bpm: number, key: string, bars: number, harmonyData: any) {
    const prompt = `
    You are a top-tier pop melody composer. Generate a lead melody that fits PERFECTLY over these chords:
    Chords: ${JSON.stringify(harmonyData.chords)}
    
    Key: ${key}
    BPM: ${bpm}
    Mood: ${mood}
    
    CRITICAL MELODY RULES:
    1. NO DISSONANCE: Only use notes from the ${key} Pentatonic scale, OR notes that explicitly exist in the current chord.
    2. RHYTHM: NEVER play a note longer than 1 beat. Use rapid bursts of 0.25 (16th) and 0.5 (8th) notes.
    3. MOTIF: Create a short, catchy 3-note or 4-note rhythmic pattern and repeat it!
    4. RANGE: Keep pitches between C4 and G5.
    5. VELOCITY: Vary the velocity between 60 and 110.
  `;

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        notes: {
                            type: "array" as any,
                            items: {
                                type: "object" as any,
                                properties: {
                                    pitch: { type: "string" as any },
                                    duration: { type: "number" as any },
                                    velocity: { type: "number" as any }
                                },
                                required: ["pitch", "duration", "velocity"]
                            }
                        },
                        reasoning: { type: "string" as any }
                    },
                    required: ["notes", "reasoning"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(prompt),
            "Composer Agent"
        );
        return JSON.parse(result.response.text());

    } catch (error) {
        console.error("Composer Agent Error:", error);
        throw new Error("Failed to generate melody from AI.");
    }
}