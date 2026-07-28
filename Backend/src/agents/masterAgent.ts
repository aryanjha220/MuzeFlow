import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function generateMaster(mood: string) {
    const prompt = `
    You are a professional mastering engineer. Provide the final mastering chain settings to perfectly capture this mood.
    
    Mood: ${mood}
    
    Provide EQ adjustments (in dB) for Low, Mid, and High frequencies.
    Provide a master compression threshold and ratio to glue the track together.
  `;

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        eq: {
                            type: "object" as any,
                            properties: {
                                lowDb: { type: "number" as any },
                                midDb: { type: "number" as any },
                                highDb: { type: "number" as any }
                            },
                            required: ["lowDb", "midDb", "highDb"]
                        },
                        compression: {
                            type: "object" as any,
                            properties: {
                                thresholdDb: { type: "number" as any },
                                ratio: { type: "number" as any }
                            },
                            required: ["thresholdDb", "ratio"]
                        },
                        masterVolumeDb: { type: "number" as any },
                        reasoning: { type: "string" as any }
                    },
                    required: ["eq", "compression", "masterVolumeDb", "reasoning"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(prompt),
            "Master Agent"
        );
        return JSON.parse(result.response.text());

    } catch (error) {
        console.error("Master Agent Error:", error);
        throw new Error("Failed to generate master from AI.");
    }
}