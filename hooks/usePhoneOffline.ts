import { isOfflineNetworkState } from '@/services/BibleAudioOfflineLine';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useCallback, useEffect, useState } from 'react';

/**
 * Asks the phone now whether it's offline. If it can't say, it counts as
 * online, so a link opens as it always has (#805).
 */
export const isPhoneOffline = async () => {
  try {
    return isOfflineNetworkState(await getNetworkStateAsync());
  } catch {
    return false;
  }
};

/**
 * Whether the phone is offline, followed while `watching`, such as while a
 * sheet with links to YouTube is open (#805). It keeps its last answer after
 * that, so a sheet doesn't change as it closes. Until the phone answers, or
 * if it can't, it counts as online, and a link opens as it always has.
 *
 * `checkOffline` asks again, for a tap that comes before the app has heard
 * the connection is gone.
 */
export function usePhoneOffline(watching: boolean) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!watching) return;
    let active = true;
    // A change can arrive before the first reading, which is then older.
    let changed = false;
    const update = (state: NetworkState) => {
      if (active) setOffline(isOfflineNetworkState(state));
    };
    const subscription = addNetworkStateListener((state) => {
      changed = true;
      update(state);
    });
    getNetworkStateAsync().then(
      (state) => {
        if (!changed) update(state);
      },
      () => undefined,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, [watching]);

  const checkOffline = useCallback(async () => {
    const now = await isPhoneOffline();
    setOffline(now);
    return now;
  }, []);

  return { offline, checkOffline };
}
