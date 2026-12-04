using Loca.API.DTOs;

namespace Loca.API.Interfaces;

public interface ITrackSyncService
{
    Task<TrackSyncResponseDto> SyncAsync(CancellationToken ct = default);
}
