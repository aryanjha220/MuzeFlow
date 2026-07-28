import * as Tone from 'tone';

Tone.setContext(new Tone.Context({ latencyHint: 'playback', lookAhead: 0.3 }));

export const masterAnalyser = new Tone.Analyser("fft", 128);
export const masterRecorder = new Tone.Recorder();

const currentLimiter = new Tone.Limiter(-0.2).toDestination();
currentLimiter.connect(masterAnalyser);
currentLimiter.connect(masterRecorder);

const makeupGain = new Tone.Volume(10).connect(currentLimiter);

const masterCompressor = new Tone.Compressor({
    threshold: -18,
    ratio: 4,
    attack: 0.005,
    release: 0.1
}).connect(makeupGain);

const masterVolumeNode = new Tone.Volume(-14).connect(masterCompressor);

const currentReverb = new Tone.JCReverb(0.6).connect(masterVolumeNode);
currentReverb.wet.value = 0.4;

const sidechainVolume = new Tone.Volume(0).connect(currentReverb);

const currentDelay = new Tone.PingPongDelay("8n", 0.5).connect(sidechainVolume);
currentDelay.wet.value = 0;

const currentChorus = new Tone.Chorus(2, 2.5, 0.5).connect(sidechainVolume);
currentChorus.wet.value = 0;
currentChorus.start();

export const drumChannel = new Tone.Channel({ volume: -2, pan: 0 }).connect(masterVolumeNode);
export const melodyChannel = new Tone.Channel({ volume: 0, pan: 0 }).connect(currentDelay);
export const bassChannel = new Tone.Channel({ volume: 0, pan: 0 }).connect(currentChorus);

export let sidechainIntensity = 0;

const kickSynth = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 4, oscillator: { type: "sine" }, envelope: { attack: 0.02, decay: 0.4, sustain: 0.01, release: 0.2 } }).connect(drumChannel);
const snareSynth = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.02, decay: 0.2, sustain: 0 } }).connect(drumChannel);
const hihatSynth = new Tone.MetalSynth({ envelope: { attack: 0.02, decay: 0.1, release: 0.01 }, harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5 }).connect(drumChannel);
hihatSynth.frequency.value = 200;

let activeInstruments: any[] = [];
let activeParts: Tone.Part[] = [];

const TICKS_PER_QUARTER = 480;

function beatsToTicks(beats: number): number { return Math.round(beats * TICKS_PER_QUARTER); }
function ticksToSeconds(ticks: number, bpm: number): number { return ticks * (60 / (bpm * TICKS_PER_QUARTER)); }

function getPerfectLoopEnd(eventsArray: any[][], bpm: number): number {
    if (!eventsArray || eventsArray.length === 0) return 0;
    const lastEvent = eventsArray[eventsArray.length - 1];
    const lastNoteEndInSeconds = lastEvent[0] + lastEvent[1].duration;
    const secondsPerBar = (60 / bpm) * 4;
    const totalBars = Math.ceil(lastNoteEndInSeconds / secondsPerBar);
    return Math.max(totalBars * secondsPerBar, secondsPerBar);
}

function convertToToneEvents(notes: any[], bpm: number) {
    let currentTimeInSeconds = 0;
    const events: any[] = [];
    for (const note of notes) {
        const tickDuration = beatsToTicks(note.duration);
        const durationInSeconds = ticksToSeconds(tickDuration, bpm);
        const timingImperfection = (Math.random() * 0.02) - 0.01;
        const humanizedTime = Math.max(0.005, currentTimeInSeconds + timingImperfection);
        const baseVelocity = note.velocity ? (note.velocity / 127) : 0.8;
        const velocityImperfection = (Math.random() * 0.15) - 0.075;
        const humanizedVelocity = Math.max(0.1, Math.min(1, baseVelocity + velocityImperfection));

        events.push([
            humanizedTime,
            {
                pitch: note.pitch.replace(/\s+/g, ''),
                duration: durationInSeconds,
                velocity: humanizedVelocity,
            }
        ]);
        currentTimeInSeconds += durationInSeconds;
    }
    return events;
}

async function createDynamicInstrument(programNumber: number, volume: number): Promise<any> {
    if (programNumber >= 0 && programNumber <= 7) {
        return new Promise((resolve) => {
            const sampler = new Tone.Sampler({
                urls: { "C4": "C4.mp3", "D#4": "Ds4.mp3", "F#4": "Fs4.mp3", "A4": "A4.mp3" },
                baseUrl: "https://tonejs.github.io/audio/salamander/",
                volume: volume,
                onload: () => resolve(sampler),
                onerror: () => {
                    const fallback = new Tone.PolySynth(Tone.Synth, {
                        envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 1 },
                    });
                    fallback.maxPolyphony = 6;
                    fallback.toDestination();
                    resolve(fallback);
                }
            });
        });
    }

    if (programNumber >= 24 && programNumber <= 39) {
        const fmSynth = new Tone.PolySynth(Tone.FMSynth, {
            oscillator: { type: "triangle" },
            modulationIndex: 2,
            harmonicity: 0.5,
            envelope: { attack: 0.02, decay: 0.3, sustain: 0.1, release: 0.3 },
            volume: volume - 2
        });
        fmSynth.maxPolyphony = 6;
        return fmSynth;
    }

    if (programNumber >= 40 && programNumber <= 55) {
        const amSynth = new Tone.PolySynth(Tone.AMSynth, {
            oscillator: { type: "sine" },
            envelope: { attack: 0.02, decay: 0.5, sustain: 0.8, release: 0.8 },
            volume: volume - 2
        });
        amSynth.maxPolyphony = 6;
        return amSynth;
    }

    if (programNumber >= 80 && programNumber <= 95) {
        const fatSynth = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: "fatsawtooth", count: 2, spread: 20 },
            envelope: { attack: 0.03, decay: 0.2, sustain: 0.4, release: 0.5 },
            volume: volume - 4
        });
        fatSynth.maxPolyphony = 5;
        return fatSynth;
    }

    const defaultSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: "triangle" },
        envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 1 },
        volume: volume - 2
    });
    defaultSynth.maxPolyphony = 6;
    return defaultSynth;
}

export const playSong = async (songData: any, bpm: number, initialMelodyVol = 0, initialBassVol = 0, initialDrumVol = -2) => {
    if (Tone.getContext().state !== 'running') {
        await Tone.start();
    }

    Tone.getContext().lookAhead = 0.3;
    Tone.getTransport().stop();
    Tone.getTransport().cancel();

    activeInstruments.forEach(inst => inst.dispose());
    activeParts.forEach(part => part.dispose());
    activeInstruments = [];
    activeParts = [];

    Tone.getTransport().bpm.value = bpm;

    drumChannel.volume.value = initialDrumVol;
    melodyChannel.volume.value = initialMelodyVol;
    bassChannel.volume.value = initialBassVol;

    const { melody, harmony, rhythm, production } = songData;
    const getProg = (role: string) => production?.tracks?.find((t: any) => t.role === role)?.midiProgramNumber || 0;

    let rhythmLoopEnd = 0;
    if (rhythm && rhythm.notes) {
        const drumEvents = convertToToneEvents(rhythm.notes, bpm);
        const drumPart = new Tone.Part((time, value) => {
            if (value.pitch === "Kick") {
                kickSynth.triggerAttackRelease("C1", "8n", time, value.velocity);
                if (sidechainIntensity > 0) {
                    const duckDb = -30 * sidechainIntensity;
                    sidechainVolume.volume.rampTo(duckDb, 0.02, time);
                    sidechainVolume.volume.rampTo(0, 0.3, time + 0.03);
                }
            }
            if (value.pitch === "Snare") snareSynth.triggerAttackRelease("16n", time, value.velocity);
            if (value.pitch === "HiHat") hihatSynth.triggerAttackRelease("32n", time, value.velocity * 0.4);
        }, drumEvents).start(0);
        activeParts.push(drumPart);
        rhythmLoopEnd = getPerfectLoopEnd(drumEvents, bpm);
    }

    const melodyInstrument = await createDynamicInstrument(getProg('melody'), -1);
    melodyInstrument.connect(melodyChannel);
    activeInstruments.push(melodyInstrument);

    const melodyEvents = convertToToneEvents(melody.notes, bpm);
    const melodyPart = new Tone.Part((time, value) => {
        melodyInstrument.triggerAttackRelease(value.pitch, value.duration, time, value.velocity);
    }, melodyEvents).start(0);
    activeParts.push(melodyPart);

    const bassInstrument = await createDynamicInstrument(getProg('bass'), -1);
    bassInstrument.connect(bassChannel);
    activeInstruments.push(bassInstrument);

    const bassEvents = convertToToneEvents(harmony.bassLine, bpm);
    const bassPart = new Tone.Part((time, value) => {
        bassInstrument.triggerAttackRelease(value.pitch, value.duration, time, value.velocity);
    }, bassEvents).start(0);
    activeParts.push(bassPart);

    const melodyLoopEnd = getPerfectLoopEnd(melodyEvents, bpm);
    const bassLoopEnd = getPerfectLoopEnd(bassEvents, bpm);
    const finalLoopEnd = Math.max(melodyLoopEnd, bassLoopEnd, rhythmLoopEnd);

    Tone.getTransport().loop = true;
    Tone.getTransport().loopStart = 0;
    Tone.getTransport().loopEnd = Math.max(finalLoopEnd, 1);

    await Tone.loaded();

    activeInstruments.forEach(inst => {
        if (inst.triggerAttackRelease) {
            try {
                inst.triggerAttackRelease(["C4", "E4", "G4", "B4"], 0.1, Tone.now(), 0);
            } catch (e) { }
        }
    });

    await new Promise(resolve => setTimeout(resolve, 300));

    Tone.getTransport().start("+0.15");
};

export const stopSong = () => {
    Tone.getTransport().stop();
    Tone.getTransport().cancel(0);
    activeInstruments.forEach(inst => {
        try {
            if (inst.releaseAll) {
                inst.releaseAll();
            } else if (inst.triggerRelease) {
                inst.triggerRelease(Tone.now());
            }
        } catch (e) {
            console.error("Failed to release instrument", e);
        }
    });
};
export const startRecording = () => { masterRecorder.start(); };
export const stopRecordingAndDownload = async (filename: string = "MuzeFlow_Mix.webm") => {
    const recording = await masterRecorder.stop();
    const url = URL.createObjectURL(recording);
    const anchor = document.createElement("a");
    anchor.download = filename;
    anchor.href = url;
    anchor.click();
    URL.revokeObjectURL(url);
};

export const updateLiveBpm = (newBpm: number) => { if (Tone.getTransport().state === 'started') Tone.getTransport().bpm.rampTo(newBpm, 0.5); };
export const updateLiveDelay = (amount: number) => { currentDelay.wet.rampTo(amount, 0.1); };
export const updateLiveChorus = (amount: number) => { currentChorus.wet.rampTo(amount, 0.1); };
export const updateLiveSidechain = (amount: number) => { sidechainIntensity = amount; };

export const setTrackMute = (track: 'melody' | 'bass' | 'drums', isMuted: boolean) => {
    if (track === 'melody') melodyChannel.mute = isMuted;
    if (track === 'bass') bassChannel.mute = isMuted;
    if (track === 'drums') drumChannel.mute = isMuted;
};

export const updateMelodyVolume = (db: number) => { melodyChannel.volume.rampTo(db, 0.1); };
export const updateBassVolume = (db: number) => { bassChannel.volume.rampTo(db, 0.1); };
export const updateDrumVolume = (db: number) => { drumChannel.volume.rampTo(db, 0.1); };