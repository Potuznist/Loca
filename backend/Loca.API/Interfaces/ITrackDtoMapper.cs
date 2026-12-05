using Loca.API.DTOs;
using Loca.API.Models;

namespace Loca.API.Interfaces;

// Єдине місце, де трек перетворюється на відповідь API і де генеруються посилання на файли
public interface ITrackDtoMapper
{
    Task<TrackResponseDto> MapAsync(Track track, bool isLiked, CancellationToken ct = default);

    // Presigned GET-посилання або null, якщо ключ порожній чи сховище недоступне
    Task<string?> TryPresignAsync(string? key, CancellationToken ct = default);

    // Посилання для кількох ключів; ті, що не вдалося підписати, пропускаються
    Task<List<string>> PresignAllAsync(IEnumerable<string?> keys, CancellationToken ct = default);
}
