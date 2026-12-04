import { ArrowLeft, Loader2, MapPin, Music2, Play, Plus, Trash2, Upload } from 'lucide-react';
import { Link } from 'react-router';
import { useEffect, useState } from 'react';
import { ImageWithFallback } from './components/figma/ImageWithFallback';
import { deleteTrack, getMyTracks, type TrackResponseDto } from './services/tracks';
import { usePlayTrackById } from './hooks/usePlayTrackById';
import { useAudioStore } from './stores/audioStore';
import { formatDuration } from './utils/duration';

export default function MyTracks() {
  const [tracks, setTracks] = useState<TrackResponseDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { playTrack, loadingId } = usePlayTrackById();
  const currentTrackId = useAudioStore((s) => s.currentTrack?.id);
  const stopPlayer = useAudioStore((s) => s.stop);

  useEffect(() => {
    let cancelled = false;
    getMyTracks()
      .then((items) => !cancelled && setTracks(items ?? []))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Не вдалося завантажити треки.'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDelete = async (track: TrackResponseDto) => {
    if (!window.confirm(`Видалити трек «${track.title}»? Цю дію не можна скасувати.`)) return;
    setDeletingId(track.id);
    setError(null);
    try {
      await deleteTrack(track.id);
      // Файл видалено зі сховища — програвати його далі неможливо
      if (useAudioStore.getState().currentTrack?.id === track.id) stopPlayer();
      setTracks((list) => list.filter((t) => t.id !== track.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося видалити трек.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-8">
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center gap-4">
          <Link
            to="/profile"
            className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
            aria-label="Назад"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[24px] font-semibold text-white flex-1">Мої треки</h1>
          <Link
            to="/upload"
            className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center hover:bg-purple-500 transition-colors shadow-lg shadow-purple-500/30"
            aria-label="Завантажити трек"
          >
            <Plus className="w-5 h-5 text-white" />
          </Link>
        </div>
      </div>

      <div className="px-4 mt-2">
        {error ? (
          <div role="alert" className="mb-4 px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex justify-center mt-16">
            <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
          </div>
        ) : tracks.length === 0 ? (
          <div className="flex flex-col items-center text-center mt-16 px-6">
            <div className="w-20 h-20 rounded-full bg-purple-600/20 border border-purple-500/30 flex items-center justify-center mb-4">
              <Music2 className="w-9 h-9 text-purple-300" />
            </div>
            <h2 className="text-[18px] font-semibold text-white mb-2">Ви ще не завантажили жодного треку</h2>
            <p className="text-[13px] text-gray-400 mb-6">
              Поділіться своєю музикою — її почують слухачі з вашого міста.
            </p>
            <Link
              to="/upload"
              className="px-6 py-3 rounded-full bg-gradient-to-r from-purple-600 to-purple-500 text-white font-medium text-[14px] flex items-center gap-2 shadow-lg shadow-purple-500/30"
            >
              <Upload className="w-4 h-4" /> Завантажити трек
            </Link>
          </div>
        ) : (
          <>
            <p className="text-[13px] text-gray-500 mb-4">{tracks.length} треків</p>
            <div className="space-y-2">
              {tracks.map((track) => {
                const isCurrent = currentTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className={`rounded-xl border p-3 flex items-center gap-3 transition-colors ${
                      isCurrent ? 'bg-purple-600/15 border-purple-500/40' : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void playTrack(track.id, tracks)}
                      className="relative w-14 h-14 rounded-lg overflow-hidden bg-white/10 flex-shrink-0 group"
                      aria-label={`Відтворити ${track.title}`}
                    >
                      {track.coverImageUrl ? (
                        <ImageWithFallback src={track.coverImageUrl} alt={track.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Music2 className="w-5 h-5 text-gray-400" />
                        </div>
                      )}
                      <span className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        {loadingId === track.id ? (
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        ) : (
                          <Play className="w-5 h-5 text-white fill-white" />
                        )}
                      </span>
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[14px] font-medium truncate ${isCurrent ? 'text-purple-300' : 'text-white'}`}>{track.title}</p>
                      <p className="text-[12px] text-gray-400 truncate">{track.artistName}</p>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                        {track.locationName ? (
                          <>
                            <MapPin className="w-3 h-3" /> {track.locationName} •
                          </>
                        ) : null}
                        {formatDuration(track.duration)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(track)}
                      disabled={deletingId === track.id}
                      className="w-9 h-9 rounded-full hover:bg-red-500/10 flex items-center justify-center transition-colors disabled:opacity-50"
                      aria-label={`Видалити ${track.title}`}
                    >
                      {deletingId === track.id ? (
                        <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4 text-gray-400" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
