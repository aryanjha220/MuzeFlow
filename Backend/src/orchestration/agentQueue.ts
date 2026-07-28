import Queue from 'bull';
import "dotenv/config";
import { generateMelody } from '../agents/composerAgent.js';
import { generateHarmony } from '../agents/harmonyAgent.js';
import { generateProduction } from '../agents/producerAgent.js';
import { generateMidiBuffer } from '../audio/midiGenerator.js';
import { generateMix } from '../agents/mixerAgent.js';
import { generateMaster } from '../agents/masterAgent.js';
import { prisma } from '../app.js';
import { getIO } from '../socket.js';
import { generateRhythm } from '../agents/rhythmAgent.js';

const redisUrl = process.env.REDIS_URL;

export const musicQueue = new Queue('music-generation', redisUrl!, {
    redis: { tls: redisUrl?.startsWith('rediss://') ? { rejectUnauthorized: false } : undefined }
});

musicQueue.process(async (job) => {
    const { songId, mood, bpm, key, bars } = job.data;
    console.log(`[Queue] Starting Job ${job.id} for Song ${songId}`);
    const io = getIO();

    try {
        io.emit('job_progress', { songId, stage: 'Harmonizing', message: 'Writing the chord progression and bass...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'harmonizing' } });
        const harmony = await generateHarmony(mood, key, bpm);
        await prisma.agentLog.create({ data: { songId, agentName: 'HarmonyAgent', inputPrompt: `Key: ${key}`, output: JSON.stringify(harmony) } });

        io.emit('job_progress', { songId, stage: 'Composing', message: 'Writing the lead melody over the chords...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'composing' } });
        const melody = await generateMelody(mood, bpm, key, bars, harmony);
        await prisma.agentLog.create({ data: { songId, agentName: 'ComposerAgent', inputPrompt: `Chords provided`, output: JSON.stringify(melody) } });

        io.emit('job_progress', { songId, stage: 'rhythmizing', message: 'Programming the drum pattern...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'rhythmizing' } });
        const rhythm = await generateRhythm(mood, bpm);
        await prisma.agentLog.create({ data: { songId, agentName: 'RhythmAgent', inputPrompt: `BPM: ${bpm}, Mood: ${mood}`, output: JSON.stringify(rhythm) } });

        io.emit('job_progress', { songId, stage: 'Producing', message: 'Selecting the perfect instruments...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'producing' } });
        const production = await generateProduction(mood, key);
        await prisma.agentLog.create({ data: { songId, agentName: 'ProducerAgent', inputPrompt: `Key: ${key}`, output: JSON.stringify(production) } });

        io.emit('job_progress', { songId, stage: 'Mixing', message: 'Balancing volume and adding reverb...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'mixing' } });
        const mix = await generateMix(production, mood);
        await prisma.agentLog.create({ data: { songId, agentName: 'MixerAgent', inputPrompt: `Mixing tracks`, output: JSON.stringify(mix) } });

        io.emit('job_progress', { songId, stage: 'Mastering', message: 'Applying final EQ and compression...' });
        await prisma.song.update({ where: { id: songId }, data: { status: 'mastering' } });
        const master = await generateMaster(mood);
        await prisma.agentLog.create({ data: { songId, agentName: 'MasterAgent', inputPrompt: `Mastering`, output: JSON.stringify(master) } });

        io.emit('job_progress', { songId, stage: 'Finalizing', message: '💾 Rendering the final audio file...' });
        const midiBuffer = generateMidiBuffer(melody, harmony, rhythm, production);

        await prisma.song.update({
            where: { id: songId },
            data: {
                status: 'complete',
                midiData: new Uint8Array(midiBuffer),
                recipe: { melody, harmony, rhythm, production, mix, master }
            }
        });

        io.emit('job_complete', { songId, message: 'Song is ready!', songData: { melody, harmony, rhythm, production, mix, master } });

        return { success: true };

    } catch (error) {
        console.error(`[Queue] ❌ Job ${job.id} failed:`, error);
        await prisma.song.update({ where: { id: songId }, data: { status: 'failed' } });
        io.emit('job_failed', {
            stage: 'Error',
            message: 'The AI servers are currently overloaded. Please try again.'
        });
        throw error;
    }
});