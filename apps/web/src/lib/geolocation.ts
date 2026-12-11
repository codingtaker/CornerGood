/** A position taken by the phone, as the API expects it. */
export interface CapturedPosition {
  lat: number;
  lng: number;
  /** Radius of uncertainty in metres, as the device reports it. */
  accuracyM: number;
  capturedAt: string;
}

/** Above this, the form suggests trying again outside, away from walls. */
export const GOOD_ACCURACY_M = 50;

/** Plain French for the reasons the browser gives. */
export function geolocationMessage(code: number): string {
  switch (code) {
    case 1:
      return "L'accès à la position est refusé. Autorisez-le dans les réglages du navigateur, puis réessayez.";
    case 3:
      return "La position n'a pas été trouvée à temps. Placez-vous dehors, à découvert, puis réessayez.";
    default:
      return "La position n'est pas disponible. Vérifiez que la localisation du téléphone est activée.";
  }
}

/**
 * Asks the device for a fresh, precise position (GPS rather than network).
 * Rejects with a message to show as is.
 */
export function capturePosition(
  geolocation: Geolocation | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.geolocation,
): Promise<CapturedPosition> {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(
        Object.assign(
          new Error(
            "Ce navigateur ne donne pas la position. Choisissez la commune dans la liste.",
          ),
          { code: 0 },
        ),
      );
      return;
    }
    geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: Math.round(position.coords.accuracy),
          capturedAt: new Date(position.timestamp).toISOString(),
        }),
      (error) =>
        reject(
          Object.assign(new Error(geolocationMessage(error.code)), {
            code: error.code,
          }),
        ),
      // A cached position could be from somewhere else: always a new one.
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

/**
 * Follows the phone as it moves, until the function returned is called. The
 * positions go to `onMove` only: nothing is sent.
 */
export function followPosition(
  onMove: (position: CapturedPosition) => void,
  onError: (error: { code: number }) => void,
  geolocation: Geolocation | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.geolocation,
): () => void {
  if (!geolocation) {
    // Later, like every other answer: the caller has the function by then.
    queueMicrotask(() => onError({ code: 0 }));
    return () => {};
  }
  const watch = geolocation.watchPosition(
    (position) =>
      onMove({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracyM: Math.round(position.coords.accuracy),
        capturedAt: new Date(position.timestamp).toISOString(),
      }),
    (error) => onError({ code: error.code }),
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 },
  );
  return () => geolocation.clearWatch(watch);
}

/** Whether the visitor has already allowed the position: no question then. */
export async function positionAllowed(): Promise<boolean> {
  try {
    const { state } = await navigator.permissions.query({
      name: "geolocation",
    });
    return state === "granted";
  } catch {
    return false;
  }
}

/**
 * The message of a failed capture in the visitor's language: the codes of
 * the browser (1 refused, 3 too slow, others unavailable), 0 no geolocation.
 */
export function positionMessage(
  error: unknown,
  words: {
    unsupported: string;
    refused: string;
    timeout: string;
    unavailable: string;
  },
): string {
  const code = (error as { code?: number } | null)?.code;
  if (code === 0) return words.unsupported;
  if (code === 1) return words.refused;
  if (code === 3) return words.timeout;
  return words.unavailable;
}
