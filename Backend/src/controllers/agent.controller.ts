import { Request, Response } from "express";
import { generateMelody } from "../agents/composerAgent.js"
import { prisma } from "../app.js"
import { musicQueue } from "../orchestration/agentQueue.js";
export const generateMelodyController = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.userId;

        const { mood = "upbeat jazz", bpm = 120, key = "C Major", bars = 4 } = req.body;
        const newSong = await prisma.song.create({
            data: {
                userId: userId,
                prompt: `Mood: ${mood}, BPM: ${bpm}, Key: ${key}, Bars: ${bars}`,
                status: 'queued',
                bpm: bpm,
                key: key,
                mood: mood,
                duration: bars * 4,
            }
        });
        await musicQueue.add({
            songId: newSong.id,
            mood,
            bpm,
            key,
            bars
        },
            {
                attempts: 5,
                backoff: {
                    type: 'exponential',
                    delay: 3000
                }
            });
        return res.json({
            success: true,
            message: "Song generation added to queue!",
            songId: newSong.id,
            status: "queued"
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, error: 'Failed to queue song' });
    }
};