import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

const generateMusicSchema = z.object({
    mood: z.string()
        .min(3, "Prompt is too short")
        .max(300, "Prompt cannot exceed 300 characters"),
    bpm: z.number()
        .min(60, "BPM must be at least 60")
        .max(180, "BPM cannot exceed 180"),
    key: z.string()
        .max(20, "Key name too long"),
    bars: z.number()
        .min(1, "Must generate at least 1 bar")
        .max(16, "Cannot generate more than 16 bars at once")
});

export const validateGeneration = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        req.body = generateMusicSchema.parse(req.body);
        next();
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.issues[0].message
            });
        }

        return res.status(500).json({
            error: "Internal validation error"
        });
    }
};