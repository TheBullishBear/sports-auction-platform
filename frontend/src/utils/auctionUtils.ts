import { AuctionSession, Player, Team } from '../types';

export interface TeamBidEligibility {
  isLeading: boolean;
  remainingSlotsNeeded: number;
  requiredReserve: number;
  maxAffordableBid: number;
  hasPureFunds: boolean;
  canAfford: boolean;
  isReserveLocked: boolean;
  hasSlots: boolean;
  hasOverseasSlots: boolean;
  canBid: boolean;
}

/**
 * Computes purse reserve, roster slot, and bidding eligibility for a franchise on the active lot.
 */
export function getTeamBidEligibility(
  team: Team,
  currentPlayer: Player | null,
  session: AuctionSession,
  nextMinimumBid: number,
  isBiddingActive: boolean
): TeamBidEligibility {
  const isLeading = currentPlayer?.currentHighBidderId === team.id;
  const teamConfig =
    team.tournamentId && session.tournamentConfigs?.[team.tournamentId]
      ? session.tournamentConfigs[team.tournamentId]
      : undefined;
  const basePriceReserve = teamConfig?.minBasePrice || session.minBasePrice || 20000000;
  const targetSlots =
    teamConfig?.totalPlayersPerTeam || session.totalPlayersPerTeam || team.maxSlots || team.minSlots || 11;
  const remainingSlotsNeeded = Math.max(0, targetSlots - team.currentSlots - 1);
  const requiredReserve = remainingSlotsNeeded * basePriceReserve;
  const maxAffordableBid = Math.max(0, team.remainingPurse - requiredReserve);

  const hasPureFunds = team.remainingPurse >= nextMinimumBid;
  const canAfford = nextMinimumBid <= maxAffordableBid;
  const isReserveLocked = hasPureFunds && !canAfford;
  const hasSlots = team.currentSlots < team.maxSlots;
  const hasOverseasSlots = !currentPlayer?.isOverseas || team.currentOverseas < team.maxOverseas;
  const sameTournament = !(
    currentPlayer?.tournamentId &&
    team.tournamentId &&
    currentPlayer.tournamentId !== team.tournamentId
  );

  const canBid = Boolean(
    isBiddingActive &&
      currentPlayer &&
      sameTournament &&
      !isLeading &&
      canAfford &&
      hasSlots &&
      hasOverseasSlots
  );

  return {
    isLeading,
    remainingSlotsNeeded,
    requiredReserve,
    maxAffordableBid,
    hasPureFunds,
    canAfford,
    isReserveLocked,
    hasSlots,
    hasOverseasSlots,
    canBid,
  };
}
