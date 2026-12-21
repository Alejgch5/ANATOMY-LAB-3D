import { useEffect, useState } from 'react';

/** Hora actual (ms) que se actualiza cada segundo mientras ``active`` (temporizadores). */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
