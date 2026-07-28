// @ts-ignore
import Midi from 'jsmidgen';

const TICKS_PER_QUARTER = 480;

export function beatsToTicks(durationInBeats: number): number {
    return Math.round(durationInBeats * TICKS_PER_QUARTER);
}

export function generateMidiBuffer(melody: any, harmony: any, rhythm: any, production: any): Buffer {
    const file = new Midi.File();

    const melodyTrack = new Midi.Track();
    file.addTrack(melodyTrack);

    const melodyProg = production?.tracks?.find((t: any) => t.role === 'melody')?.midiProgramNumber || 0;
    melodyTrack.setInstrument(0, melodyProg);

    melody.notes.forEach((note: any) => {
        const ticks = beatsToTicks(note.duration);
        melodyTrack.addNote(0, note.pitch, ticks);
    });

    const bassTrack = new Midi.Track();
    file.addTrack(bassTrack);

    const bassProg = production?.tracks?.find((t: any) => t.role === 'bass')?.midiProgramNumber || 32;
    bassTrack.setInstrument(1, bassProg);

    harmony.bassLine.forEach((note: any) => {
        const ticks = beatsToTicks(note.duration);
        bassTrack.addNote(1, note.pitch, ticks);
    });

    if (rhythm && rhythm.notes) {
        const drumTrack = new Midi.Track();
        file.addTrack(drumTrack);

        rhythm.notes.forEach((note: any) => {
            let midiPitch = 'c1';
            if (note.pitch === 'Kick') midiPitch = 'c1';
            if (note.pitch === 'Snare') midiPitch = 'd1';
            if (note.pitch === 'HiHat') midiPitch = 'f#1';

            const ticks = beatsToTicks(note.duration);
            drumTrack.addNote(9, midiPitch, ticks);
        });
    }

    return Buffer.from(file.toBytes(), 'binary');
}