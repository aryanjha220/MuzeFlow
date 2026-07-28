import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateProduction(mood: string, key: string) {
    const prompt = `
    You are a music producer. Based on the mood and key, select the best General MIDI instruments for the melody, harmony (chords), and bassline.
    
    Mood: ${mood}
    Key: ${key}
    
    Return exactly three tracks (melody, harmony, bass). 
    For each, provide the standard General MIDI program number (0-127) that best fits the ${mood} vibe.
    For example, a jazz song might use Piano (0) for melody, Vibraphone (11) for harmony, and Acoustic Bass (32) for bass.
  `;

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        tracks: {
                            type: "array" as any,
                            items: {
                                type: "object" as any,
                                properties: {
                                    role: { type: "string" as any },
                                    instrumentName: { type: "string" as any },
                                    midiProgramNumber: { type: "number" as any }
                                },
                                required: ["role", "instrumentName", "midiProgramNumber"]
                            }
                        },
                        reasoning: { type: "string" as any }
                    },
                    required: ["tracks", "reasoning"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(prompt),
            "Producer Agent"
        );
        return JSON.parse(result.response.text());

    } catch (error) {
        console.error("Producer Agent Error:", error);
        throw new Error("Failed to generate production from AI.");
    }
}