'use client';

import { useCountUp } from '@/lib/motion';

/** Affiche un nombre qui défile jusqu'à sa valeur. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}
