import { Request, Response } from 'express';
import { prisma } from '../app.js';
import { getIO } from '../socket.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { withAiRetry } from '../utils/aiRetry.js';
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export const editSongController = async (req: Request, res: Response) => {
    const io = getIO();
    const { songId, currentRecipe, prompt } = req.body;
    res.status(202).json({ message: "Remix started" });

    try {
        const systemPrompt = `
      You are an expert music theorist and JSON data editor. 
      The user has provided an existing JSON music recipe and a request to change it.
      
      User Request: "${prompt}"
      
      INSTRUCTIONS:
      1. Analyze the 'currentRecipe' provided below.
      2. ONLY modify the specific parts (melody, harmony.bassLine, or rhythm) requested by the user.
      3. Leave all other arrays and properties EXACTLY as they are.
      4. Ensure timing and bars still align mathematically.
      5. Return ONLY the fully updated valid JSON object.
      
      Current Recipe:
      ${JSON.stringify(currentRecipe)}
    `;

        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object" as any,
                    properties: {
                        melody: {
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
                                }
                            },
                            required: ["notes"]
                        },
                        harmony: {
                            type: "object" as any,
                            properties: {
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
                                }
                            },
                            required: ["bassLine"]
                        },
                        rhythm: {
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
                                }
                            },
                            required: ["notes"]
                        },
                        production: {
                            type: "object" as any,
                            properties: {
                                tracks: {
                                    type: "array" as any,
                                    items: {
                                        type: "object" as any,
                                        properties: {
                                            role: { type: "string" as any },
                                            midiProgramNumber: { type: "number" as any }
                                        }
                                    }
                                }
                            }
                        }
                    },
                    required: ["melody", "harmony", "rhythm"]
                }
            }
        });

        const result = await withAiRetry(
            () => model.generateContent(systemPrompt),
            "Edit Agent"
        );

        const updatedRecipe = JSON.parse(result.response.text());
        await prisma.song.update({
            where: { id: songId },
            data: { recipe: updatedRecipe }
        });

        io.emit('remix_complete', {
            songId: songId,
            updatedRecipe: updatedRecipe
        });

    } catch (error) {
        console.error("Edit Agent Error:", error);
        io.emit('job_failed', { message: "Co-Pilot failed to remix the track." });
    }
};