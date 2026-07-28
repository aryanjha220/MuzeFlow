
import { Request, Response } from "express"
import { prisma } from "../app.js"
export const generateMidiAudio = async (req: Request, res: Response) => {
    try {
        const songId = String(req.params.id);

        const song = await prisma.song.findUnique({
            where: { id: songId }
        });

        if (!song || !song.midiData) {
            return res.status(404).json({ error: 'MIDI file not found or not finished yet.' });
        }

        res.setHeader('Content-Type', 'audio/midi');
        res.setHeader('Content-Disposition', `attachment; filename="${song.id}.mid"`);

        res.send(song.midiData);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to download MIDI' });
    }
}


export const getSongData = async (req: Request, res: Response) => {
    try {
        const songs = await prisma.song.findMany({
            where: { status: 'complete' },
            orderBy: { id: 'desc' },
            select: {
                id: true,
                mood: true,
                bpm: true,
                key: true,
                recipe: true
            }
        });
        res.json(songs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch library' });
    }
}