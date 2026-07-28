import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateMix(productionData: any, mood: string) {
    const prompt = `
    You are a professional audio mixing engineer. Mix these tracks to fit the following mood.
    
    Tracks: ${JSON.stringify(productionData.tracks)}
    Mood: ${mood}
    
    Constraints:
    - Volume should be in decibels (dB), typical range -18 to 0.
    - Pan should be -1.0 (hard left) to 1.0 (hard right). 0 is center.
    - Reverb should be 0.0 (dry) to 1.0 (drenched).
    - Bass should usually be centered (pan: 0) and dry (reverb: 0).
  `;

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        mixSettings: {
                            type: "array" as any,
                            items: {
                                type: "object" as any,
                                properties: {
                                    role: { type: "string" as any },
                                    volumeDb: { type: "number" as any },
                                    pan: { type: "number" as any },
                                    reverb: { type: "number" as any }
                                },
                                required: ["role", "volumeDb", "pan", "reverb"]
                            }
                        },
                        reasoning: { type: "string" as any }
                    },
                    required: ["mixSettings", "reasoning"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(prompt),
            "Mixer Agent"
        );
        return JSON.parse(result.response.text());

    } catch (error) {
        console.error("Mixer Agent Error:", error);
        throw new Error("Failed to generate mix from AI.");
    }
}