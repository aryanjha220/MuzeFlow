import { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';

export const getMySongs = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.userId;

        const songs = await prisma.song.findMany({
            where: { userId, status: 'complete' },
            orderBy: { createdAt: 'desc' }
        });

        res.json({ songs });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch your songs' });
    }
};

export const createSong = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.userId;
        const { title, prompt, bpm, key, mood } = req.body;

        const song = await prisma.song.create({
            data: {
                userId,
                title,
                prompt,
                bpm,
                key,
                mood,
                status: 'pending',
            }
        });

        res.status(201).json({ song });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to create song' });
    }
};