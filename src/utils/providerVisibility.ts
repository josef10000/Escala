import type { Provider } from '../types';

/** Keep the full provider record while excluding its row from selected monthly schedules. */
export function getMonthlyScheduleProviders(
  providers: Provider[],
  year: number,
  monthIndex: number,
): Provider[] {
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return providers.filter(provider => !provider.excludedScheduleMonths?.includes(monthKey));
}
