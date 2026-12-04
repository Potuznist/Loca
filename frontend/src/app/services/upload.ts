import { apiRequest } from './api';

export type UploadUrlResponse = {
  uploadUrl: string;
  key: string;
};

export const AUDIO_TYPES = [
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/x-m4a',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'audio/ogg',
  'audio/webm',
];

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Браузери інколи віддають порожній або нестандартний MIME — підбираємо за розширенням. */
export function resolveContentType(file: File): string {
  if (file.type) return file.type === 'audio/mp3' ? 'audio/mpeg' : file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  const byExt: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/x-m4a',
    aac: 'audio/aac',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  return (ext && byExt[ext]) || 'application/octet-stream';
}

/**
 * Завантажує файл напряму в MinIO через presigned PUT URL.
 * Повертає ключ об'єкта, який потрібно передати при створенні треку.
 */
export async function uploadFile(file: File, onProgress?: (percent: number) => void): Promise<string> {
  const contentType = resolveContentType(file);
  const params = new URLSearchParams({ fileName: file.name, contentType });
  const { uploadUrl, key } = await apiRequest<UploadUrlResponse>(`/api/storage/upload-url?${params}`, {
    method: 'POST',
  });

  // XHR замість fetch — щоб показувати прогрес завантаження
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Сховище відхилило файл (HTTP ${xhr.status}).`));
    xhr.onerror = () => reject(new Error('Не вдалося з’єднатися зі сховищем файлів.'));
    xhr.send(file);
  });

  return key;
}

/** Тривалість аудіофайлу в секундах (через метадані браузера). */
export function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const seconds = Math.round(audio.duration);
      URL.revokeObjectURL(url);
      if (Number.isFinite(seconds) && seconds > 0) resolve(seconds);
      else reject(new Error('Не вдалося визначити тривалість треку.'));
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Браузер не може прочитати цей аудіофайл.'));
    };
    audio.src = url;
  });
}
