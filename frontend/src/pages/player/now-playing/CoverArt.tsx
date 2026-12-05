import { useState } from 'react';
import { Music } from 'lucide-react';

interface CoverArtProps {
  src: string | null | undefined;
  alt: string;
  className: string;
}

/** Обкладинка треку; без неї або при помилці завантаження — градієнтна заглушка, як у стрічці. */
export default function CoverArt({ src, alt, className }: Readonly<CoverArtProps>) {
  // Пам'ятаємо, яка саме адреса не завантажилась — нова обкладинка пробує знову
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && src !== failedSrc) {
    return <img src={src} alt={alt} className={`object-cover ${className}`} onError={() => setFailedSrc(src)} />;
  }

  return (
    <div role="img" aria-label={alt} className={`flex items-center justify-center bg-gradient-to-br from-purple-600 to-pink-500 ${className}`}>
      <Music className="h-20 w-20 text-white/70" />
    </div>
  );
}
