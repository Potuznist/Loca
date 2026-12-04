import { ArrowLeft, Upload, Music2, ImagePlus, Loader2, CheckCircle2, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getProfile } from './services/users';
import { createAlbum } from './services/albums';
import { createTrack } from './services/tracks';
import {
  AUDIO_TYPES,
  IMAGE_TYPES,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  readAudioDuration,
  resolveContentType,
  uploadFile,
} from './services/upload';
import { formatDuration } from './utils/duration';

type Stage = 'idle' | 'audio' | 'cover' | 'saving' | 'done';

const STAGE_LABEL: Record<Stage, string> = {
  idle: '',
  audio: 'Завантаження аудіо…',
  cover: 'Завантаження обкладинки…',
  saving: 'Збереження треку…',
  done: 'Готово!',
};

/** Назва треку з імені файлу: "01 - Artist - Song.mp3" → "Song" */
function titleFromFileName(name: string) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const parts = base.split(' - ').map((p) => p.trim()).filter(Boolean);
  return (parts.length > 1 ? parts[parts.length - 1] : base).replace(/^\d+\s*[.-]?\s*/, '') || base;
}

export default function UploadTrack() {
  const navigate = useNavigate();
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [albumTitle, setAlbumTitle] = useState('');
  const [city, setCity] = useState('');
  const [legend, setLegend] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Підставляємо місто та ім'я з профілю
  useEffect(() => {
    let cancelled = false;
    getProfile()
      .then((profile) => {
        if (cancelled) return;
        setCity((c) => c || profile.city || '');
        setArtistName((a) => a || profile.username || '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Звільняємо object URL прев'ю обкладинки
  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const busy = stage === 'audio' || stage === 'cover' || stage === 'saving';

  const handleAudioPicked = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!AUDIO_TYPES.includes(resolveContentType(file))) {
      setError('Непідтримуваний формат. Дозволено: MP3, WAV, M4A, AAC, FLAC, OGG, WEBM.');
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError('Файл завеликий — максимум 50 МБ.');
      return;
    }
    setAudioFile(file);
    setDuration(null);
    if (!title.trim()) setTitle(titleFromFileName(file.name));
    try {
      setDuration(await readAudioDuration(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося прочитати файл.');
    }
  };

  const handleCoverPicked = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!IMAGE_TYPES.includes(resolveContentType(file))) {
      setError('Обкладинка має бути JPG, PNG або WEBP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Обкладинка завелика — максимум 5 МБ.');
      return;
    }
    setCoverFile(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!audioFile) return setError('Оберіть аудіофайл.');
    if (!duration) return setError('Не вдалося визначити тривалість треку — спробуйте інший файл.');
    if (!title.trim()) return setError('Вкажіть назву треку.');
    if (!artistName.trim()) return setError('Вкажіть виконавця.');

    try {
      setStage('audio');
      setProgress(0);
      const audioKey = await uploadFile(audioFile, setProgress);

      let coverKey: string | undefined;
      if (coverFile) {
        setStage('cover');
        setProgress(0);
        coverKey = await uploadFile(coverFile, setProgress);
      }

      setStage('saving');
      const album = await createAlbum({
        title: albumTitle.trim() || 'Сингли',
        artistName: artistName.trim(),
        coverImageUrl: coverKey,
      });

      await createTrack({
        title: title.trim(),
        artistName: artistName.trim(),
        albumId: album.id,
        duration,
        locationName: city.trim(),
        storageFileKey: audioKey,
        coverImageUrl: coverKey,
        legend: legend.trim() || undefined,
      });

      setStage('done');
      setTimeout(() => navigate('/my-tracks'), 900);
    } catch (err) {
      setStage('idle');
      setError(err instanceof Error ? err.message : 'Не вдалося завантажити трек.');
    }
  };

  const inputClass =
    'w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-[15px] text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all disabled:opacity-60';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-8">
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center gap-4">
          <Link
            to="/my-tracks"
            className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
            aria-label="Назад"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[24px] font-semibold text-white">Завантажити трек</h1>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="px-4 mt-4 space-y-5">
        {/* Аудіофайл */}
        <input
          ref={audioInput}
          type="file"
          accept={AUDIO_TYPES.join(',') + ',.mp3,.m4a,.flac,.wav,.ogg'}
          className="hidden"
          onChange={(e) => {
            void handleAudioPicked(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => audioInput.current?.click()}
          className="w-full rounded-2xl border border-dashed border-purple-500/40 bg-white/5 p-5 flex items-center gap-4 hover:bg-purple-500/5 transition-colors text-left disabled:opacity-60"
        >
          <div className="w-14 h-14 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center flex-shrink-0">
            {audioFile ? <Music2 className="w-6 h-6 text-purple-300" /> : <Upload className="w-6 h-6 text-purple-300" />}
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-medium text-white truncate">
              {audioFile ? audioFile.name : 'Обрати аудіофайл'}
            </p>
            <p className="text-[12px] text-gray-400">
              {audioFile
                ? `${(audioFile.size / 1024 / 1024).toFixed(1)} МБ${duration ? ` • ${formatDuration(duration)}` : ''}`
                : 'MP3, WAV, M4A, FLAC, OGG — до 50 МБ'}
            </p>
          </div>
        </button>

        {/* Обкладинка */}
        <input
          ref={coverInput}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="hidden"
          onChange={(e) => {
            handleCoverPicked(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => coverInput.current?.click()}
            className="w-24 h-24 rounded-2xl overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors flex-shrink-0 disabled:opacity-60"
            aria-label="Обрати обкладинку"
          >
            {coverPreview ? (
              <img src={coverPreview} alt="Обкладинка" className="w-full h-full object-cover" />
            ) : (
              <ImagePlus className="w-7 h-7 text-gray-400" />
            )}
          </button>
          <div className="text-[13px] text-gray-400">
            <p className="text-white text-[14px] mb-1">Обкладинка (необов’язково)</p>
            <p>JPG, PNG або WEBP до 5 МБ</p>
            {coverFile && !busy ? (
              <button type="button" onClick={() => setCoverFile(null)} className="mt-1 inline-flex items-center gap-1 text-red-300 hover:text-red-200">
                <X className="w-3.5 h-3.5" /> Прибрати
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="title" className="block text-[13px] text-gray-400 mb-2 ml-1">Назва треку *</label>
            <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} disabled={busy} className={inputClass} placeholder="Назва" />
          </div>
          <div>
            <label htmlFor="artist" className="block text-[13px] text-gray-400 mb-2 ml-1">Виконавець *</label>
            <input id="artist" value={artistName} onChange={(e) => setArtistName(e.target.value)} maxLength={200} disabled={busy} className={inputClass} placeholder="Ім’я артиста або гурту" />
          </div>
          <div>
            <label htmlFor="album" className="block text-[13px] text-gray-400 mb-2 ml-1">Альбом</label>
            <input id="album" value={albumTitle} onChange={(e) => setAlbumTitle(e.target.value)} maxLength={200} disabled={busy} className={inputClass} placeholder="Якщо порожньо — «Сингли»" />
          </div>
          <div>
            <label htmlFor="city" className="block text-[13px] text-gray-400 mb-2 ml-1">Місто</label>
            <input id="city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={100} disabled={busy} className={inputClass} placeholder="Наприклад: Kyiv" />
            <p className="text-[11px] text-gray-500 mt-1 ml-1">Трек з’явиться у стрічці слухачів з цього міста та на карті</p>
          </div>
          <div>
            <label htmlFor="legend" className="block text-[13px] text-gray-400 mb-2 ml-1">Історія треку</label>
            <textarea
              id="legend"
              value={legend}
              onChange={(e) => setLegend(e.target.value)}
              maxLength={2000}
              rows={3}
              disabled={busy}
              className={`${inputClass} resize-none`}
              placeholder="Як народилася ця пісня? (необов’язково)"
            />
          </div>
        </div>

        {error ? (
          <div role="alert" className="px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">
            {error}
          </div>
        ) : null}

        {stage !== 'idle' ? (
          <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3">
            <div className="flex items-center gap-2 text-[13px] text-gray-300 mb-2">
              {stage === 'done' ? (
                <CheckCircle2 className="w-4 h-4 text-green-400" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin text-purple-300" />
              )}
              {STAGE_LABEL[stage]}
              {stage === 'audio' || stage === 'cover' ? <span className="ml-auto text-gray-400">{progress}%</span> : null}
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-600 to-purple-400 transition-all"
                style={{ width: `${stage === 'saving' || stage === 'done' ? 100 : progress}%` }}
              />
            </div>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy || stage === 'done' || !audioFile}
          className="w-full py-4 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 text-white font-semibold text-[15px] flex items-center justify-center gap-2 hover:from-purple-700 hover:to-purple-600 transition-all shadow-lg shadow-purple-500/30 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
          Опублікувати трек
        </button>
      </form>
    </div>
  );
}
