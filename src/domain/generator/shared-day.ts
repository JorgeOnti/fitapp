import { isoDow } from '../dates';
import type { PartnerAvailability, PlannedDay } from '../types';

export interface SharedDaySuggestion {
  date: string;
  requiresMove: boolean;
}

function preferWeekend(dates: readonly string[]): string {
  const weekend = dates.find((d) => {
    const dow = isoDow(d);
    return dow === 6 || dow === 7;
  });
  return weekend ?? dates[0]!;
}

export function suggestSharedDay(
  planA: readonly PlannedDay[],
  planB: readonly PlannedDay[],
  availA: PartnerAvailability,
  availB: PartnerAvailability,
  today: string
): SharedDaySuggestion | null {
  const mapA = new Map(planA.map((d) => [d.date, d]));
  const mapB = new Map(planB.map((d) => [d.date, d]));

  const futureDates = Array.from(new Set([...mapA.keys(), ...mapB.keys()]))
    .filter((d) => d >= today)
    .sort();

  const matchingStrength = futureDates.filter(
    (date) => mapA.get(date)?.kind === 'fuerza' && mapB.get(date)?.kind === 'fuerza'
  );
  if (matchingStrength.length > 0) {
    return {
      date: preferWeekend(matchingStrength),
      requiresMove: false,
    };
  }

  const aAvail = new Set(availA.availableDays);
  const aSport = new Set(availA.sportDays);
  const bAvail = new Set(availB.availableDays);
  const bSport = new Set(availB.sportDays);

  const possible = futureDates.filter((date) => {
    const dow = isoDow(date);
    return aAvail.has(dow) && !aSport.has(dow) && bAvail.has(dow) && !bSport.has(dow);
  });

  if (possible.length > 0) {
    return {
      date: preferWeekend(possible),
      requiresMove: true,
    };
  }

  return null;
}
