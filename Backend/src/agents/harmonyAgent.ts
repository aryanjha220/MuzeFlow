import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateHarmony(mood: string, key: string, bpm: number) {
    const prompt = `
    You are a master music theorist and bass player. Generate a 4-bar chord progression and a groovy bassline.
    
    Key: ${key}
    Mood: ${mood}
    BPM: ${bpm}
    
    CRITICAL RULES:
    1. CHORDS: Use a proven, catchy 4-chord progression (like vi-IV-I-V or i-VI-III-VII) that fits the ${mood} mood.
    2. RHYTHM: Do NOT use whole notes (duration: 4) or half notes (duration: 2). Use bouncy 16th notes (0.25) and 8th notes (0.5).
    3. GROOVE: Create syncopation! Insert rests/gaps by spacing out the start beats. 
    4. PITCH: Bass notes MUST be between C1 and C3.
  `;

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        chords: {
                            type: "array" as any,
                            items: {
                                type: "object" as any,
                                properties: {
                                    name: { type: "string" as any },
                                    startBeat: { type: "number" as any },
                                    duration: { type: "number" as any }
                                },
                                required: ["name", "startBeat", "duration"]
                            }
                        },
                        bassLine: {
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
                    required: ["chords", "bassLine", "reasoning"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(prompt),
            "Harmony Agent"
        );
        return JSON.parse(result.response.text());

    } catch (error) {
        console.error("Harmony Agent Error:", error);
        throw new Error("Failed to generate harmony from AI.");
    }
}