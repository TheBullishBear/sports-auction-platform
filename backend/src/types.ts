export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type PlayerStatus = 'UPCOMING' | 'ON_BLOCK' | 'SOLD' | 'UNSOLD';

export type AuctionStatus =
  | 'IDLE'
  | 'BID_PENDING'
  | 'BIDDING_ACTIVE'
  | 'HAMMER_GOING_1'
  | 'HAMMER_GOING_2'
  | 'HAMMER_FINAL_CALL'
  | 'SOLD'
  | 'UNSOLD'
  | 'PAUSED';

export interface PlayerStats {
  matches: number;
  runs?: number;
  strikeRate?: number;
  wickets?: number;
  economy?: number;
  battingStyle?: string;
  bowlingStyle?: string;
  highlights: string;
}

export interface Player {
  id: string;
  name: string;
  age?: number;
  contactNumber?: string;
  alternateNumber?: string;
  email?: string;
  city?: string;
  villageName?: string;
  tournamentId?: string;
  tournamentName?: string;
  registrationStatus?: 'CONFIRMED' | 'WAITING';
  registeredAt?: number;
  country: string;
  role: PlayerRole;
  isOverseas: boolean;
  basePrice: number; // in INR (Lakhs / Crores raw integer: e.g. 20000000 = 2.0 Cr)
  currentBid: number;
  currentHighBidderId: string | null;
  status: PlayerStatus;
  soldPrice: number | null;
  winningTeamId: string | null;
  avatarUrl: string;
  orderIndex: number;
  stats: PlayerStats;
}

export interface Team {
  id: string;
  tournamentId?: string;
  name: string;
  code: string;
  logo: string;
  primaryColor: string;
  secondaryColor: string;
  totalPurse: number;       // e.g. 1000000000 (100 Cr)
  remainingPurse: number;   // e.g. 450000000 (45 Cr)
  maxSlots: number;         // e.g. 25
  minSlots: number;         // e.g. 18
  currentSlots: number;
  maxOverseas: number;      // e.g. 8
  currentOverseas: number;
  playersAcquired: string[]; // player IDs
}

export interface BidLedgerEntry {
  id: string;
  auctionId: string;
  playerId: string;
  teamId: string;
  teamName: string;
  teamCode: string;
  teamColor: string;
  bidAmount: number;
  bidSequence: number;
  timestamp: number; // unix epoch in ms
  serverLatencyMs?: number;
}

export interface BidIncrementSlab {
  upTo: number | null; // Exclusive upper bound (applies when currentBid < upTo); null means no upper limit
  increment: number;   // Increment added per bid within this price slab
}

export interface TournamentAuctionConfig {
  minBasePrice: number;
  maxPursePerTeam: number;
  totalPlayersPerTeam: number;
  incrementSlabs?: BidIncrementSlab[];
}

export interface AuctionSession {
  id: string;
  status: AuctionStatus;
  currentPlayerId: string | null;
  timerSeconds: number;
  isPaused: boolean;
  hammerPhase: number; // 0 = none, 1 = going 1, 2 = going 2, 3 = sold/unsold
  lastBidTimestamp: number | null;
  lastHighBid: BidLedgerEntry | null;
  minBasePrice: number; // Common tournament minimum base price for players
  maxPursePerTeam: number; // Maximum purse balance per team
  totalPlayersPerTeam: number; // Total players / squad slots per team
  activeTournamentId?: string; // Currently active auction tournament (Male / Female)
  tournamentConfigs?: Record<string, TournamentAuctionConfig>; // Independent rules per tournament
  isRegistrationOpen?: boolean; // Controls whether public player registration is open
}

export interface ValidationResult {
  valid: boolean;
  errorCode?:
    | 'AUCTION_NOT_ACTIVE'
    | 'PLAYER_NOT_ON_BLOCK'
    | 'ALREADY_HIGHEST_BIDDER'
    | 'INSUFFICIENT_PURSE'
    | 'PURSE_RESERVE_VIOLATION'
    | 'ROSTER_LIMIT_REACHED'
    | 'OVERSEAS_LIMIT_REACHED'
    | 'INVALID_BID_AMOUNT'
    | 'OUTBID_COLLISION';
  reason?: string;
  requiredPurseReserve?: number;
  maxAffordableBid?: number;
}

export interface LiveStateSnapshot {
  session: AuctionSession;
  currentPlayer: Player | null;
  currentHighBid: BidLedgerEntry | null;
  nextMinimumBid: number;
  nextIncrement: number;
  bidHistory: BidLedgerEntry[];
  teams: Team[];
  playersQueue: Player[];
  recentSales: {
    player: Player;
    team: Team;
    price: number;
    timestamp: number;
  }[];
}

export interface LiveBidDelta {
  playerId: string;
  currentBid: number;
  currentHighBidderId: string | null;
  nextMinimumBid: number;
  nextIncrement: number;
  bid?: BidLedgerEntry;
  bidHistory?: BidLedgerEntry[];
  sessionPatch: {
    status: AuctionStatus;
    hammerPhase: number;
    lastBidTimestamp: number | null;
    lastHighBid: BidLedgerEntry | null;
  };
}

export type AccessRole = 'MASTER_ADMIN' | 'MANAGER';

export interface AccessAccount {
  id: string;
  email: string;
  name?: string;
  role: AccessRole;
  passwordHash: string;
  isActive: boolean;
  createdAt: number;
  updatedAt?: number;
}

export interface PublicAccessAccount {
  id: string;
  email: string;
  name?: string;
  role: AccessRole;
  isActive: boolean;
  createdAt: number;
  updatedAt?: number;
}
