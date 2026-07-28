import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Music, Play, Download, Loader2, CheckCircle2, Square, Zap, Sliders, Mic } from 'lucide-react';
import Visualizer from './pages/Visualizer';
import { playSong, stopSong, updateLiveBpm, setTrackMute, startRecording, stopRecordingAndDownload, updateLiveDelay, updateLiveChorus, updateLiveSidechain, updateMelodyVolume, updateBassVolume, updateDrumVolume } from './audioEngine';
import { useAuthStore } from './store/authStore';
import { api } from './lib/axios';
import { Toaster, toast } from 'react-hot-toast';
import PianoRoll from './components/PianoRoll';
const socket = io(import.meta.env.VITE_BACKEND_URL, {
  withCredentials: true
});

function App() {
  const logout = useAuthStore((state) => state.logout);
  const [mood, setMood] = useState('A chill, late-night lo-fi hip hop beat.');
  const [bpm, setBpm] = useState(85);
  const [key, setKey] = useState('D Minor');
  const [bars, setBars] = useState(8);

  const [isGenerating, setIsGenerating] = useState(false);
  const [completedSongId, setCompletedSongId] = useState<string | null>(null);
  const [songData, setSongData] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [library, setLibrary] = useState<any[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const [remixPrompt, setRemixPrompt] = useState('');
  const [isRemixing, setIsRemixing] = useState(false);

  const [liveBpm, setLiveBpm] = useState(120);
  const [melodyMuted, setMelodyMuted] = useState(false);
  const [bassMuted, setBassMuted] = useState(false);
  const [drumsMuted, setDrumsMuted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const [delayAmount, setDelayAmount] = useState(0);
  const [chorusAmount, setChorusAmount] = useState(0);
  const [pumpAmount, setPumpAmount] = useState(0);

  const [melodyVol, setMelodyVol] = useState(0);
  const [bassVol, setBassVol] = useState(0);
  const [drumVol, setDrumVol] = useState(-4);
  const [isConnected, setIsConnected] = useState(socket.connected);

  useEffect(() => {
    api.get('/api/songs/me')
      .then(res => setLibrary(res.data.songs))
      .catch(err => console.error(err));

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));
    socket.on('job_progress', (data: { stage: string; message: string }) => {
      toast.loading(`${data.stage}...`, { id: 'ai-gen' });
    });

    socket.on('job_complete', (data: { songId: string, songData: any }) => {
      setIsGenerating(false);
      setCompletedSongId(data.songId);
      setSongData(data.songData);
      toast.success('Song is ready to play!', { id: 'ai-gen' });
      api.get('/api/songs/me').then(res => setLibrary(res.data.songs));
    });

    socket.on('remix_complete', async (data: { songId: string, updatedRecipe: any }) => {
      setIsRemixing(false);
      toast.success('Track updated by Co-Pilot!', { id: 'remix-toast' });

      if (playingId === data.songId || completedSongId === data.songId) {
        setSongData(data.updatedRecipe);
        if (isPlaying) {
          stopSong();
          await resetMixerAndPlay(data.updatedRecipe, liveBpm);
        }
      }
      api.get('/api/songs/me').then(res => setLibrary(res.data.songs));
    });

    socket.on('job_failed', (data: { stage: string; message: string }) => {
      setIsGenerating(false);
      setIsRemixing(false);
      setCompletedSongId(null);
      toast.error(data.message, { id: 'ai-gen' });
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('job_progress');
      socket.off('job_complete');
      socket.off('remix_complete');
      socket.off('job_failed');
    };
  }, [playingId, completedSongId, isPlaying, liveBpm]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopSong();
        setIsPlaying(false);
        if (isRecording) {
          stopRecordingAndDownload('MuzeFlow_Rescue_Mix.webm');
          setIsRecording(false);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isPlaying, isRecording]);

  useEffect(() => {
    return () => {
      stopSong();
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setCompletedSongId(null);

    try {
      await api.post('/api/generate-music', { mood, bpm, key, bars });
    } catch (error) {
      console.error(error);
      setIsGenerating(false);
      alert("Failed to start generation. Check your backend.");
    }
  };

  const handleRemix = async (e: React.FormEvent, targetSongId: string, currentRecipe: any) => {
    e.preventDefault();
    if (!targetSongId || !currentRecipe || !remixPrompt) return;

    setIsRemixing(true);
    toast.loading('Co-Pilot is rewriting the stems...', { id: 'remix-toast' });

    try {
      await api.post('/api/remix-music', {
        songId: targetSongId,
        currentRecipe: currentRecipe,
        prompt: remixPrompt
      });
      setRemixPrompt('');
    } catch (error) {
      console.error(error);
      setIsRemixing(false);
      toast.error("Failed to start remix.", { id: 'remix-toast' });
    }
  };

  const handleDownloadMidi = async (songId: string) => {
    try {
      const response = await api.get(`/api/songs/${songId}/midi`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `track-${songId}.mid`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert("Failed to download the track. Please try again.");
    }
  };

  const handleDownload = () => {
    if (completedSongId) {
      const backendUrl = import.meta.env.VITE_BACKEND_URL;
      window.open(`${backendUrl}/songs/${completedSongId}/midi`, '_blank');
    }
  };

  const resetMixerAndPlay = async (data: any, trackBpm: number) => {
    setLiveBpm(trackBpm);
    setMelodyMuted(false);
    setBassMuted(false);
    setDrumsMuted(false);
    setDelayAmount(0);
    setChorusAmount(0);
    setPumpAmount(0);
    setMelodyVol(0);
    setBassVol(0);
    setDrumVol(-4);
    updateLiveSidechain(0);
    await playSong(data, trackBpm, 0, 0, -4);
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-gray-950 via-purple-950 to-gray-950 text-gray-100 font-sans p-6 md:p-8">
      <Toaster position="bottom-right" toastOptions={{ style: { background: '#1f2937', color: '#fff' } }} />
      <div className="max-w-6xl mx-auto mb-8">
        <Visualizer isPlaying={isPlaying || playingId !== null} />
      </div>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className={completedSongId ? "lg:col-span-1" : "lg:col-span-3 w-full"}>
          <div className="sticky top-8">
            <div className="bg-linear-to-b from-gray-900 to-gray-900/50 p-8 rounded-2xl border border-purple-900/50 shadow-2xl backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-8">
                <div className="p-2 bg-linear-to-br from-purple-600 to-pink-600 rounded-lg">
                  <Music className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-white">MuzeFlow</h1>
                  <p className="text-xs text-gray-400">AI Music Studio</p>
                </div>
                <div className="group relative flex items-center justify-center">
                  <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                  <span className="absolute left-4 opacity-0 group-hover:opacity-100 transition-opacity bg-gray-800 text-[10px] px-2 py-1 rounded-md pointer-events-none whitespace-nowrap">
                    {isConnected ? 'Engine Connected' : 'Reconnecting...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-900 border border-gray-700 hover:border-red-500/50 hover:bg-red-500/10 text-gray-400 hover:text-red-400 rounded-xl transition-all text-sm font-bold shadow-lg ml-auto"
                >
                  Sign Out
                </button>
              </div>

              <form onSubmit={handleGenerate} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">Vibe / Mood</label>
                  <input
                    type="text"
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="w-full bg-gray-800/50 border border-purple-500/30 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">Musical Key</label>
                  <select
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    className="w-full bg-gray-800/50 border border-purple-500/30 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                  >
                    <option>C Major</option>
                    <option>C Minor</option>
                    <option>A Minor</option>
                    <option>G Major</option>
                    <option>E Minor</option>
                    <option>D Minor</option>
                    <option>F Major</option>
                    <option>F Minor</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-purple-300 uppercase tracking-wider">Tempo (BPM)</label>
                    <span className="text-lg font-bold text-purple-400">{bpm}</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="180"
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-full h-2 bg-gray-700/50 rounded-lg appearance-none cursor-pointer accent-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">Duration (Bars)</label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={bars}
                    onChange={(e) => setBars(Number(e.target.value))}
                    className="w-full bg-gray-800/50 border border-purple-500/30 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isGenerating || isRemixing}
                  className={`w-full py-3.5 rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all duration-300 ${isGenerating || isRemixing
                    ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                    : 'bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-lg shadow-purple-500/30 hover:shadow-purple-500/50 hover:scale-105'
                    }`}
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="animate-spin w-5 h-5" />
                      <span>Orchestrating...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5" />
                      <span>Generate Music</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className={completedSongId ? "lg:col-span-2 space-y-6" : "hidden"}>
          {completedSongId && (
            <div className="bg-linear-to-br from-green-900/30 to-purple-900/30 p-8 rounded-2xl border border-green-500/30 shadow-2xl backdrop-blur-sm animate-in fade-in slide-in-from-bottom-4">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                Ready to Play
              </h3>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    if (isPlaying) {
                      stopSong();
                      setIsPlaying(false);
                      if (isRecording) {
                        await stopRecordingAndDownload(`${mood.replace(/\s+/g, '_')}_Mix.webm`);
                        setIsRecording(false);
                      }
                    } else if (songData) {
                      stopSong();
                      setPlayingId(null);
                      setIsPlaying(true);
                      await resetMixerAndPlay(songData, bpm);
                    }
                  }}
                  className={`flex-1 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-300 ${isPlaying
                    ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30'
                    : 'bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white shadow-lg shadow-green-500/30 hover:scale-105'
                    }`}
                >
                  {isPlaying ? (
                    <><Square className="w-5 h-5" fill="currentColor" />Stop</>
                  ) : (
                    <><Play className="w-5 h-5" fill="currentColor" />Play in Browser</>
                  )}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (isRecording) {
                      await stopRecordingAndDownload(`${mood.replace(/\s+/g, '_')}_Mix.webm`);
                      setIsRecording(false);
                    } else {
                      if (!isPlaying && songData) {
                        setPlayingId(null);
                        setIsPlaying(true);
                        await resetMixerAndPlay(songData, bpm);
                      }
                      startRecording();
                      setIsRecording(true);
                    }
                  }}
                  className={`px-6 border rounded-xl transition-all duration-300 hover:scale-105 flex items-center justify-center gap-2 ${isRecording && !playingId
                    ? 'bg-red-500/20 text-red-400 border-red-500/30 animate-pulse'
                    : 'bg-gray-800 hover:bg-gray-700 border-gray-700 text-white'
                    }`}
                  title="Record Live Mix"
                >
                  <Mic className="w-5 h-5" />
                  {isRecording && !playingId && <span className="font-bold text-sm hidden sm:inline">Recording...</span>}
                </button>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-6 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl transition-colors duration-300 hover:scale-105"
                >
                  <Download className="w-5 h-5 text-gray-300" />
                </button>
              </div>

              {isPlaying && (
                <div className="mt-6 pt-6 border-t border-green-500/20 animate-in fade-in slide-in-from-top-2">
                  <h4 className="text-sm font-bold text-green-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Sliders className="w-4 h-4" />
                    Live Remix Board
                  </h4>

                  <div className="space-y-6">
                    <div className="grid grid-cols-3 gap-4 p-4 bg-gray-900/50 rounded-xl border border-gray-800">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-blue-300 uppercase tracking-wider">Melody Vol</label>
                          <span className="text-xs font-bold text-blue-400">{melodyVol} dB</span>
                        </div>
                        <input
                          type="range" min="-30" max="10" step="1" value={melodyVol}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setMelodyVol(val);
                            updateMelodyVolume(val);
                          }}
                          className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-pink-300 uppercase tracking-wider">Bass Vol</label>
                          <span className="text-xs font-bold text-pink-400">{bassVol} dB</span>
                        </div>
                        <input
                          type="range" min="-30" max="10" step="1" value={bassVol}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setBassVol(val);
                            updateBassVolume(val);
                          }}
                          className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-orange-300 uppercase tracking-wider">Drum Vol</label>
                          <span className="text-xs font-bold text-orange-400">{drumVol} dB</span>
                        </div>
                        <input
                          type="range" min="-30" max="10" step="1" value={drumVol}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDrumVol(val);
                            updateDrumVolume(val);
                          }}
                          className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-blue-300 uppercase tracking-wider">Melody Echo</label>
                          <span className="text-xs font-bold text-blue-400">{Math.round(delayAmount * 100)}%</span>
                        </div>
                        <input
                          type="range" min="0" max="1" step="0.05" value={delayAmount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDelayAmount(val);
                            updateLiveDelay(val);
                          }}
                          className="w-full h-1.5 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-blue-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-pink-300 uppercase tracking-wider">Bass Width</label>
                          <span className="text-xs font-bold text-pink-400">{Math.round(chorusAmount * 100)}%</span>
                        </div>
                        <input
                          type="range" min="0" max="1" step="0.05" value={chorusAmount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setChorusAmount(val);
                            updateLiveChorus(val);
                          }}
                          className="w-full h-1.5 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-pink-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-semibold text-yellow-300 uppercase tracking-wider">EDM Pump</label>
                          <span className="text-xs font-bold text-yellow-400">{Math.round(pumpAmount * 100)}%</span>
                        </div>
                        <input
                          type="range" min="0" max="1" step="0.05" value={pumpAmount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPumpAmount(val);
                            updateLiveSidechain(val);
                          }}
                          className="w-full h-1.5 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-yellow-500"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-semibold text-gray-300">Live Tempo</label>
                        <span className="text-sm font-bold text-green-400">{liveBpm} BPM</span>
                      </div>
                      <input
                        type="range" min="60" max="180" value={liveBpm}
                        onChange={(e) => {
                          const newBpm = Number(e.target.value);
                          setLiveBpm(newBpm);
                          updateLiveBpm(newBpm);
                        }}
                        className="w-full h-2 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-green-500"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDrumsMuted(!drumsMuted);
                          setTrackMute('drums', !drumsMuted);
                        }}
                        className={`flex-1 py-2 rounded-lg font-bold text-sm transition-all ${drumsMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                      >
                        {drumsMuted ? 'Drums Muted' : 'Mute Drums'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setBassMuted(!bassMuted);
                          setTrackMute('bass', !bassMuted);
                        }}
                        className={`flex-1 py-2 rounded-lg font-bold text-sm transition-all ${bassMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                      >
                        {bassMuted ? 'Bass Muted' : 'Mute Bass'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMelodyMuted(!melodyMuted);
                          setTrackMute('melody', !melodyMuted);
                        }}
                        className={`flex-1 py-2 rounded-lg font-bold text-sm transition-all ${melodyMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                      >
                        {melodyMuted ? 'Melody Muted' : 'Mute Melody'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 pt-6 border-t border-purple-500/20 animate-in fade-in slide-in-from-top-2">
                    <h4 className="text-sm font-bold text-purple-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <Zap className="w-4 h-4" />
                      Iterative Co-Pilot
                    </h4>
                    <form onSubmit={(e) => handleRemix(e, completedSongId!, songData)} className="relative">
                      <input
                        type="text"
                        value={remixPrompt}
                        onChange={(e) => setRemixPrompt(e.target.value)}
                        disabled={isRemixing}
                        placeholder="e.g., 'Make the bassline faster' or 'Change the melody to sound happy'"
                        className="w-full bg-gray-900/80 border border-purple-500/30 rounded-xl pl-4 pr-12 py-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={isRemixing || !remixPrompt}
                        className="absolute right-2 top-2 p-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 text-white rounded-lg transition-colors"
                      >
                        {isRemixing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      </button>
                    </form>
                  </div>
                  <PianoRoll data={songData} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto mt-12">
        <h2 className="text-2xl font-bold mb-8 text-white flex items-center gap-3">
          <div className="p-2 bg-linear-to-br from-purple-600 to-pink-600 rounded-lg">
            <Music className="w-6 h-6 text-white" />
          </div>
          My Library
        </h2>

        {library.length === 0 ? (
          <div className="text-center py-16 bg-gray-800/20 rounded-2xl border border-gray-700/50">
            <Music className="w-12 h-12 text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400">No songs generated yet. Create one to get started!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {library.map((song) => (
              <div
                key={song.id}
                className="bg-linear-to-br from-gray-900 to-gray-900/50 border border-purple-900/50 rounded-xl p-6 hover:border-purple-500/50 transition-all duration-300 shadow-lg hover:shadow-purple-500/20 hover:scale-105"
              >
                <div className="mb-5">
                  <h3 className="font-bold text-lg text-white capitalize line-clamp-1">{song.mood}</h3>
                  <p className="text-sm text-gray-400 mt-1">
                    <span className="inline-block mr-2">♪ {song.bpm} BPM</span>
                    <span className="text-gray-600">•</span>
                    <span className="inline-block ml-2">{song.key}</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (playingId === song.id) {
                        stopSong();
                        setPlayingId(null);
                        if (isRecording) {
                          await stopRecordingAndDownload(`${song.mood.replace(/\s+/g, '_')}_Mix.webm`);
                          setIsRecording(false);
                        }
                      } else {
                        stopSong();
                        setIsPlaying(false);
                        setPlayingId(song.id);
                        setSongData(song.recipe);
                        await resetMixerAndPlay(song.recipe, song.bpm);
                      }
                    }}
                    className={`flex-1 py-2.5 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-300 ${playingId === song.id
                      ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30'
                      : 'bg-gray-800 hover:bg-gray-700 text-white hover:scale-105'
                      }`}
                  >
                    {playingId === song.id ? (
                      <><Square className="w-4 h-4" fill="currentColor" /><span>Stop</span></>
                    ) : (
                      <><Play className="w-4 h-4" fill="currentColor" /><span>Play</span></>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      if (isRecording) {
                        await stopRecordingAndDownload(`${song.mood.replace(/\s+/g, '_')}_Mix.webm`);
                        setIsRecording(false);
                      } else {
                        if (playingId !== song.id) {
                          stopSong();
                          setIsPlaying(false);
                          setPlayingId(song.id);
                          setSongData(song.recipe);
                          await resetMixerAndPlay(song.recipe, song.bpm);
                        }
                        startRecording();
                        setIsRecording(true);
                      }
                    }}
                    className={`px-4 flex items-center justify-center border rounded-lg transition-colors duration-300 hover:scale-105 ${isRecording && playingId === song.id
                      ? 'bg-red-500/20 text-red-400 border-red-500/30 animate-pulse'
                      : 'bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-400'
                      }`}
                    title="Record Live Mix"
                  >
                    <Mic className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadMidi(song.id)}
                    className="px-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg transition-colors duration-300 hover:scale-105"
                    title="Download MIDI"
                  >
                    <Download className="w-4 h-4 text-gray-400" />
                  </button>
                </div>

                {playingId === song.id && (
                  <div className="mt-5 pt-5 border-t border-purple-500/20 animate-in fade-in slide-in-from-top-2">
                    <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <Sliders className="w-3 h-3" />
                      Live Remix
                    </h4>

                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-blue-300 uppercase tracking-wider">Melody Vol</label>
                            <span className="text-[9px] font-bold text-blue-400">{melodyVol} dB</span>
                          </div>
                          <input
                            type="range" min="-30" max="10" step="1" value={melodyVol}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setMelodyVol(val);
                              updateMelodyVolume(val);
                            }}
                            className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-pink-300 uppercase tracking-wider">Bass Vol</label>
                            <span className="text-[9px] font-bold text-pink-400">{bassVol} dB</span>
                          </div>
                          <input
                            type="range" min="-30" max="10" step="1" value={bassVol}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setBassVol(val);
                              updateBassVolume(val);
                            }}
                            className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-orange-300 uppercase tracking-wider">Drum Vol</label>
                            <span className="text-[9px] font-bold text-orange-400">{drumVol} dB</span>
                          </div>
                          <input
                            type="range" min="-30" max="10" step="1" value={drumVol}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDrumVol(val);
                              updateDrumVolume(val);
                            }}
                            className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-blue-300 uppercase tracking-wider">Echo</label>
                            <span className="text-[9px] font-bold text-blue-400">{Math.round(delayAmount * 100)}%</span>
                          </div>
                          <input
                            type="range" min="0" max="1" step="0.05" value={delayAmount}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDelayAmount(val);
                              updateLiveDelay(val);
                            }}
                            className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-blue-500"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-pink-300 uppercase tracking-wider">Width</label>
                            <span className="text-[9px] font-bold text-pink-400">{Math.round(chorusAmount * 100)}%</span>
                          </div>
                          <input
                            type="range" min="0" max="1" step="0.05" value={chorusAmount}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setChorusAmount(val);
                              updateLiveChorus(val);
                            }}
                            className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-pink-500"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[9px] font-semibold text-yellow-300 uppercase tracking-wider">Pump</label>
                            <span className="text-[9px] font-bold text-yellow-400">{Math.round(pumpAmount * 100)}%</span>
                          </div>
                          <input
                            type="range" min="0" max="1" step="0.05" value={pumpAmount}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setPumpAmount(val);
                              updateLiveSidechain(val);
                            }}
                            className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-yellow-500"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-semibold text-gray-400">Tempo</label>
                          <span className="text-xs font-bold text-purple-400">{liveBpm} BPM</span>
                        </div>
                        <input
                          type="range" min="60" max="180" value={liveBpm}
                          onChange={(e) => {
                            const newBpm = Number(e.target.value);
                            setLiveBpm(newBpm);
                            updateLiveBpm(newBpm);
                          }}
                          className="w-full h-1.5 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-purple-500"
                        />
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDrumsMuted(!drumsMuted);
                            setTrackMute('drums', !drumsMuted);
                          }}
                          className={`flex-1 py-1.5 rounded-md font-bold text-[10px] transition-all ${drumsMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                        >
                          {drumsMuted ? 'Muted' : 'Mute Drums'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBassMuted(!bassMuted);
                            setTrackMute('bass', !bassMuted);
                          }}
                          className={`flex-1 py-1.5 rounded-md font-bold text-[10px] transition-all ${bassMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                        >
                          {bassMuted ? 'Muted' : 'Mute Bass'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMelodyMuted(!melodyMuted);
                            setTrackMute('melody', !melodyMuted);
                          }}
                          className={`flex-1 py-1.5 rounded-md font-bold text-[10px] transition-all ${melodyMuted ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 border border-gray-700'}`}
                        >
                          {melodyMuted ? 'Muted' : 'Mute Melody'}
                        </button>
                      </div>

                      <div className="mt-4 pt-4 border-t border-purple-500/20">
                        <form onSubmit={(e) => handleRemix(e, song.id, song.recipe)} className="relative">
                          <input
                            type="text"
                            value={remixPrompt}
                            onChange={(e) => setRemixPrompt(e.target.value)}
                            disabled={isRemixing}
                            placeholder="e.g., 'Make the bassline faster'"
                            className="w-full bg-gray-900/80 border border-purple-500/30 rounded-xl pl-4 pr-12 py-3.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all disabled:opacity-50"
                          />
                          <button
                            type="submit"
                            disabled={isRemixing || !remixPrompt}
                            className="absolute right-2 top-2 p-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 text-white rounded-lg transition-colors"
                          >
                            {isRemixing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                          </button>
                        </form>
                      </div>
                      <PianoRoll data={songData || song.recipe} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;