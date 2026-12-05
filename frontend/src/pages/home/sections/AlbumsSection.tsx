import { Link } from 'react-router';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import type { AlbumResponseDto } from '@/services/albums';

/** Популярні альбоми. */
export default function AlbumsSection({ albums }: Readonly<{ albums: AlbumResponseDto[] }>) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[20px] font-semibold text-white">Популярні альбоми</h3>
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {albums.map((album) => (
          <Link
            to={`/library/albums/${album.id}`}
            key={album.id}
            className="flex-shrink-0 w-32"
          >
            <div className="w-32 h-32 rounded-2xl overflow-hidden bg-white/5 mb-2 border border-white/10 group cursor-pointer">
              <ImageWithFallback
                src={album.coverImageUrl || ''}
                alt={album.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <p className="text-[13px] text-white font-medium truncate">{album.title}</p>
            <p className="text-[11px] text-gray-500">{album.artistName}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
