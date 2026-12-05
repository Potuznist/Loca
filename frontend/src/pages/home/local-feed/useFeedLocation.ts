import { useEffect, useState } from 'react';
import { getProfile, updateLocation, updateProfile } from '@/services/users';

export type LocationStatus = 'idle' | 'requesting' | 'denied' | 'unsupported' | 'resolved';

/**
 * Місто для стрічки: якщо в профілі його немає — пробуємо геолокацію,
 * а якщо вона недоступна чи заборонена — просимо обрати місто вручну.
 */
export function useFeedLocation(onCityChanged: (city: string | null) => void, reloadFeed: () => Promise<unknown>) {
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle');
  const [showCityPicker, setShowCityPicker] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const profile = await getProfile();
        if (cancelled) return;
        if (profile.city) {
          setLocationStatus('resolved');
          return;
        }
        if (!('geolocation' in navigator)) {
          setLocationStatus('unsupported');
          setShowCityPicker(true);
          return;
        }
        setLocationStatus('requesting');
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            try {
              const updated = await updateLocation({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              });
              setLocationStatus('resolved');
              onCityChanged(updated.city ?? null);
              await reloadFeed();
            } catch {
              setLocationStatus('denied');
              setShowCityPicker(true);
            }
          },
          () => {
            setLocationStatus('denied');
            setShowCityPicker(true);
          },
          { timeout: 8000 },
        );
      } catch {
        // Профіль не завантажився — стрічка все одно працює
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onCityChanged, reloadFeed]);

  const chooseCity = async (city: string) => {
    const profile = await getProfile();
    await updateProfile({ email: profile.email, city });
    setShowCityPicker(false);
    setLocationStatus('resolved');
    await reloadFeed();
  };

  return { locationStatus, showCityPicker, setShowCityPicker, chooseCity };
}
