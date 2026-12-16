/**
 * Ensures "Rajhans Cup" is always displayed in uppercase across all screens.
 */
export const formatTournamentName = (name?: string): string =>
  (name || '').replace(/rajhans cup/gi, 'RAJHANS CUP');
