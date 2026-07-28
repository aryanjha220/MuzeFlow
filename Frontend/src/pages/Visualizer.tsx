import { useEffect, useRef } from 'react';
import { masterAnalyser } from '../audioEngine';

export default function Visualizer({ isPlaying }: { isPlaying: boolean }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number>(0);
    const smoothedValuesRef = useRef<number[]>([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const height = rect.height;

        const draw = () => {
            requestRef.current = requestAnimationFrame(draw);

            ctx.fillStyle = 'rgba(3, 7, 30, 0.1)';
            ctx.fillRect(0, 0, width, height);

            if (!isPlaying) {
                const now = Date.now() / 1000;
                const pulse = Math.sin(now * 2) * 2 + 3;
                const gradient = ctx.createLinearGradient(0, height, 0, height - 10);
                gradient.addColorStop(0, 'rgba(168, 85, 247, 0.2)');
                gradient.addColorStop(1, 'rgba(236, 72, 153, 0.3)');
                ctx.fillStyle = gradient;
                ctx.fillRect(0, height - pulse, width, pulse);
                return;
            }

            try {
                const values = masterAnalyser.getValue();

                if (smoothedValuesRef.current.length === 0) {
                    smoothedValuesRef.current = Array(values.length).fill(-100);
                }

                const barWidth = (width / values.length) * 1.6;
                const barGap = 1.5;
                let x = 0;

                for (let i = 0; i < values.length; i++) {
                    const rawDb = values[i] as number;
                    const db = isFinite(rawDb) ? rawDb : -100;

                    const smoothFactor = 0.2;
                    smoothedValuesRef.current[i] = smoothedValuesRef.current[i] * (1 - smoothFactor) + db * smoothFactor;

                    const normalizedDb = Math.max(-100, smoothedValuesRef.current[i]);
                    const barHeight = Math.max(1, ((normalizedDb + 100) / 100) * height * 0.85);

                    const gradient = ctx.createLinearGradient(0, height, 0, height - barHeight);
                    const hue = (i / values.length) * 60;
                    gradient.addColorStop(0, `hsla(${270 + hue}, 85%, 50%, 0.3)`);
                    gradient.addColorStop(0.5, `hsla(${280 + hue}, 90%, 60%, 0.7)`);
                    gradient.addColorStop(1, `hsla(${290 + hue}, 95%, 70%, 1)`);

                    ctx.fillStyle = gradient;
                    ctx.beginPath();
                    ctx.roundRect(x, height - barHeight, barWidth - barGap, barHeight, [3, 3, 0, 0]);
                    ctx.fill();

                    ctx.strokeStyle = `hsla(${280 + hue}, 100%, 70%, 0.5)`;
                    ctx.lineWidth = 1;
                    ctx.stroke();

                    x += barWidth;
                }

                ctx.strokeStyle = 'rgba(168, 85, 247, 0.3)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(0, height * 0.15);
                ctx.lineTo(width, height * 0.15);
                ctx.stroke();

            } catch (error) {
                console.warn('Visualizer error:', error);
            }
        };

        draw();

        return () => {
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
        };
    }, [isPlaying]);

    return (
        <div className="w-full">
            <div className="bg-linear-to-b from-gray-900 to-gray-900/50 rounded-2xl border border-purple-900/50 p-6 shadow-2xl backdrop-blur-sm overflow-hidden">
                <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-300 uppercase tracking-wider flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-green-500 animate-pulse' : 'bg-gray-600'}`} />
                        {isPlaying ? 'Now Playing' : 'Waiting for Playback'}
                    </h3>
                    {isPlaying && (
                        <div className="text-xs text-purple-400 font-semibold">
                            Live Frequency Analysis
                        </div>
                    )}
                </div>
                <div className="relative bg-linear-to-b from-gray-950 to-gray-900 rounded-xl overflow-hidden">
                    <canvas
                        ref={canvasRef}
                        className="w-full h-32 md:h-40 lg:h-48"
                        style={{ display: 'block' }}
                    />
                    <div className="absolute bottom-0 left-0 right-0 h-8 bg-linear-to-t from-gray-950 to-transparent pointer-events-none" />
                </div>
            </div>
        </div>
    );
}