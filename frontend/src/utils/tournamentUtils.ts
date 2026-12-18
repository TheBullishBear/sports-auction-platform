import { Player } from '../types';
import { Tournament } from '../cricketTypes';

/**
 * Ensures "Rajhans Cup" is always displayed in uppercase across all screens.
 */
export const formatTournamentName = (name?: string): string =>
  (name || '').replace(/rajhans cup/gi, 'RAJHANS CUP');

export interface TournamentCapacityStats {
  confirmedCount: number;
  waitingCount: number;
  activeCount: number;
  maxPlayers: number | null;
  lockInCount: number | null;
  confirmedCap: number | null;
  waitingListLimit: number | null;
  isFull: boolean;
  isWaitlistNext: boolean;
  nextWaitlistPosition: number | null;
  waitlistPositionMap: Map<string, number>;
}

/**
 * Computes live confirmed/waiting counts and FIFO waitlist positions for a tournament.
 * Once the confirmed bucket (lockInCount, or maxPlayers if lockInCount is unset) is full,
 * every new registration goes into the Waiting List.
 */
export const getTournamentCapacityStats = (
  allPlayers: Player[],
  tournament?: Tournament | null
): TournamentCapacityStats => {
  const waitlistPositionMap = new Map<string, number>();

  const scoped = tournament
    ? allPlayers.filter((p) => p.tournamentId === tournament.id)
    : allPlayers;

  const confirmed = scoped.filter((p) => (p.registrationStatus || 'CONFIRMED') === 'CONFIRMED');
  const waiting = scoped
    .filter((p) => p.registrationStatus === 'WAITING')
    .sort((a, b) => (a.registeredAt || a.orderIndex) - (b.registeredAt || b.orderIndex));

  waiting.forEach((p, idx) => {
    waitlistPositionMap.set(p.id, idx + 1);
  });

  const maxPlayers = tournament?.maxPlayers && tournament.maxPlayers > 0 ? tournament.maxPlayers : null;
  const lockInCount = tournament?.lockInCount && tournament.lockInCount > 0 ? tournament.lockInCount : null;
  const confirmedCap = lockInCount ?? maxPlayers;
  const waitingListLimit =
    tournament?.waitingListLimit && tournament.waitingListLimit > 0 ? tournament.waitingListLimit : null;

  const activeCount = confirmed.length + waiting.length;
  const confirmedBucketFull = confirmedCap !== null && confirmed.length >= confirmedCap;
  const waitlistCapReached =
    confirmedBucketFull && waitingListLimit !== null && waiting.length >= waitingListLimit;

  const isFull = waitlistCapReached;
  const isWaitlistNext = !isFull && confirmedBucketFull;
  const nextWaitlistPosition = isWaitlistNext ? waiting.length + 1 : null;

  return {
    confirmedCount: confirmed.length,
    waitingCount: waiting.length,
    activeCount,
    maxPlayers,
    lockInCount,
    confirmedCap,
    waitingListLimit,
    isFull,
    isWaitlistNext,
    nextWaitlistPosition,
    waitlistPositionMap,
  };
};
