const NOTES = ['B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C'];
const OCTAVES = [6, 5, 4, 3, 2, 1];
const ALL_NOTES = OCTAVES.flatMap(octave => NOTES.map(n => `${n}${octave}`));

export default function PianoRoll({ data }: { data: any }) {
    if (!data) return null;

    const renderNotes = (notes: any[], colorClass: string) => {
        let currentTime = 0;

        return notes.map((note, idx) => {
            const yIndex = ALL_NOTES.indexOf(note.pitch);

            const top = yIndex !== -1 ? (yIndex * 20) : 0;
            const left = currentTime * 60;
            const width = (note.duration || 1) * 60;

            currentTime += (note.duration || 1);

            if (yIndex === -1) return null;

            return (
                <div
                    key={idx}
                    className={`absolute h-4 rounded-sm border border-black/50 shadow-md ${colorClass} hover:brightness-125 transition-all cursor-pointer`}
                    style={{ top: `${top + 2}px`, left: `${left}px`, width: `${width - 2}px` }}
                    title={`${note.pitch} | Duration: ${note.duration}`}
                />
            );
        });
    };

    const totalBeats = data.melody?.notes?.reduce((acc: number, note: any) => acc + (note.duration || 1), 0) || 32;
    const containerWidth = Math.max(800, totalBeats * 60 + 100);

    return (
        <div className="w-full bg-gray-950 border border-gray-800 rounded-xl overflow-hidden flex flex-col shadow-2xl mt-8">

            <div className="p-4 bg-gray-900/80 border-b border-gray-800 flex justify-between items-center backdrop-blur-md">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Live MIDI Sequence</h4>
                <div className="flex gap-4 text-[10px] font-bold">
                    <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 bg-linear-to-r from-blue-500 to-cyan-400 rounded-sm shadow-[0_0_8px_rgba(59,130,246,0.5)]"></div> Melody</span>
                    <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 bg-linear-to-r from-pink-500 to-purple-500 rounded-sm shadow-[0_0_8px_rgba(236,72,153,0.5)]"></div> Bassline</span>
                </div>
            </div>

            <div className="relative h-75 overflow-auto custom-scrollbar bg-gray-900/50">
                <div
                    className="absolute inset-0"
                    style={{
                        width: `${containerWidth}px`,
                        height: `${ALL_NOTES.length * 20}px`,
                        backgroundSize: '60px 20px',
                        backgroundImage: 'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)'
                    }}
                >
                    <div className="sticky left-0 top-0 w-12 bg-gray-950/90 border-r border-gray-800 z-20 flex flex-col backdrop-blur-xl">
                        {ALL_NOTES.map(n => (
                            <div key={n} className="h-5 text-[9px] text-gray-500 flex items-center justify-center border-b border-gray-800/50 font-mono">
                                {n.includes('#') ? '' : n}
                            </div>
                        ))}
                    </div>

                    <div className="absolute top-0 left-12 right-0 bottom-0 z-10">
                        {data.melody?.notes && renderNotes(data.melody.notes, 'bg-linear-to-r from-blue-500 to-cyan-400')}
                        {data.harmony?.bassLine && renderNotes(data.harmony.bassLine, 'bg-linear-to-r from-pink-500 to-purple-500')}
                    </div>
                </div>
            </div>
        </div>
    );
}