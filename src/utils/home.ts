/* How the person arranged the home dashboard. The desktop's own widgets are not touched by any of this. */
export interface HomePrefs {
  clock: 'large' | 'compact' | 'hidden';
  place: 'center' | 'start';
  side: boolean;
  preview: boolean;
}

export const HOME_KEY = 'vyron.home.v1';
export const DEFAULT_HOME: HomePrefs = { clock: 'large', place: 'center', side: true, preview: false };

export function loadHome(): HomePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(HOME_KEY) ?? 'null');
    return {
      clock: ['large', 'compact', 'hidden'].includes(raw?.clock) ? raw.clock : DEFAULT_HOME.clock,
      place: raw?.place === 'start' ? 'start' : 'center',
      side: raw?.side !== false,
      preview: raw?.preview === true,
    };
  } catch {
    return DEFAULT_HOME;
  }
}

export function saveHome(prefs: HomePrefs): void {
  try {
    localStorage.setItem(HOME_KEY, JSON.stringify(prefs));
  } catch {
    // Kept for this visit only.
  }
}
