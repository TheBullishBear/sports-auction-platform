import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Tv,
  TrendingUp,
  Clock,
  Sparkles,
  Plane,
  Shield,
  Layers,
  ChevronRight,
  Flame,
  Search,
  Users,
  CheckCircle2,
  XCircle,
  Trophy,
  MapPin,
  Maximize2,
  Minimize2,
  ArrowRight,
  Gavel,
  Calendar,
} from 'lucide-react';
import { useAuction } from '../context/AuctionContext';
import { useCricket } from '../context/CricketContext';
import { Player, Team } from '../types';
import { CountdownTimer } from '../components/CountdownTimer';
import { BiddingTicker } from '../components/BiddingTicker';
import { formatTournamentName } from '../utils/tournamentUtils';

interface StadiumRosterGridProps {
  displayedPlayers: Player[];
  teams: Team[];
  currentPlayerId: string | null;
  playerSearch: string;
  onPlayerSearchChange: (val: string) => void;
  roleFilter: string;
  onRoleFilterChange: (role: string) => void;
  formatCurrency: (amount: number) => string;
}

const StadiumRosterGrid = React.memo<StadiumRosterGridProps>(
  ({
    displayedPlayers,
    teams,
    currentPlayerId,
    playerSearch,
    onPlayerSearchChange,
    roleFilter,
    onRoleFilterChange,
    formatCurrency,
  }) => {
    const filtered = useMemo(() => {
      const q = playerSearch.trim().toLowerCase();
      return displayedPlayers.filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) {
          return false;
        }
        if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
        return true;
      });
    }, [displayedPlayers, playerSearch, roleFilter]);

    return (
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/40 text-purple-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display font-black text-base text-white">
                  Tournament Player Roster & Status
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-purple-400 text-xs font-mono font-bold">
                  {displayedPlayers.length} Players
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Full roster of marquee players, reserve prices, and current sale status
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => onPlayerSearchChange(e.target.value)}
                placeholder="Search player or country..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
              />
            </div>

            <div className="flex items-center gap-1">
              {['ALL', 'Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'].map((role) => (
                <button
                  key={role}
                  onClick={() => onRoleFilterChange(role)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                    roleFilter === role
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {role === 'ALL' ? 'All' : role}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Player Roster Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {filtered.map((p) => {
            const winningTeam = teams.find((t) => t.id === p.winningTeamId);
            const isCurrent = p.id === currentPlayerId;
            const isSold = p.status === 'SOLD';
            const isUnsold = p.status === 'UNSOLD';

            return (
              <div
                key={p.id}
                className={`flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                  isCurrent
                    ? 'bg-purple-950/40 border-purple-500 shadow-lg ring-1 ring-purple-500/50'
                    : isSold
                    ? 'bg-slate-900/40 border-slate-800 opacity-80'
                    : 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-800 border border-slate-700">
                  <img src={p.avatarUrl} alt={p.name} className="w-full h-full object-cover" />
                  <span className="absolute bottom-0 right-0 px-1 rounded-tl bg-slate-950/90 text-purple-300 text-[8px] font-mono font-bold">
                    #{p.orderIndex}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="font-display font-bold text-xs text-white truncate flex items-center gap-1">
                    <span>{p.name}</span>
                    {p.isOverseas && (
                      <span className="text-[8px] px-1 rounded bg-sky-500/20 text-sky-400 font-bold uppercase">
                        OS
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center justify-between mt-0.5">
                    <span>{p.role}</span>
                    <span className="font-semibold text-slate-300">
                      {formatCurrency(p.basePrice)}
                    </span>
                  </div>

                  <div className="mt-1">
                    {isSold ? (
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          SOLD {formatCurrency(p.soldPrice || 0)}
                        </span>
                        {winningTeam && (
                          <span className="text-[9px] font-bold text-slate-400 truncate">
                            ({winningTeam.code})
                          </span>
                        )}
                      </div>
                    ) : isUnsold ? (
                      <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30">
                        UNSOLD
                      </span>
                    ) : isCurrent ? (
                      <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-purple-500 text-white">
                        ON BLOCK
                      </span>
                    ) : (
                      <span className="text-[9px] uppercase font-medium text-slate-500">
                        Upcoming Lot
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
);

export const PublicLiveTracker: React.FC = () => {
  const { snapshot, formatCurrency, hammerNotification } = useAuction();
  const { tournaments } = useCricket();
  const [playerSearch, setPlayerSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [isProjectorMode, setIsProjectorMode] = useState<boolean>(false);
  const [soldCelebration, setSoldCelebration] = useState<{
    player: Player;
    team: Team;
    price: number;
  } | null>(null);
  const prevStatusRef = useRef<string | null>(null);

  useEffect(() => {
    const activeId = snapshot?.session.activeTournamentId || tournaments[0]?.id || 'rajhans-cup-2027-male';
    setSelectedTournamentId(activeId);
  }, [snapshot?.session.activeTournamentId, tournaments]);

  useEffect(() => {
    if (!snapshot) return;
    const status = snapshot.session.status;
    if (prevStatusRef.current === null) {
      prevStatusRef.current = status;
      return;
    }

    if (status === 'SOLD' && prevStatusRef.current !== 'SOLD' && snapshot.currentPlayer) {
      const winnerId = snapshot.currentPlayer.winningTeamId || snapshot.currentPlayer.currentHighBidderId;
      const winningTeam = snapshot.teams.find((t) => t.id === winnerId) || null;
      if (winningTeam) {
        const finalPrice = snapshot.currentPlayer.soldPrice ?? snapshot.currentPlayer.currentBid;
        setSoldCelebration({
          player: snapshot.currentPlayer,
          team: winningTeam,
          price: finalPrice,
        });
        try {
          confetti({
            particleCount: 150,
            spread: 95,
            origin: { y: 0.55 },
            colors: [winningTeam.primaryColor || '#10b981', '#fbbf24', '#ffffff'],
          });
        } catch {
          // Optional confetti
        }
      }
    }
    prevStatusRef.current = status;
  }, [snapshot]);

  useEffect(() => {
    if (!soldCelebration) return;
    const timer = setTimeout(() => {
      setSoldCelebration(null);
    }, 2000);
    return () => clearTimeout(timer);
  }, [soldCelebration]);

  const effectiveTournamentId =
    selectedTournamentId ||
    snapshot?.session.activeTournamentId ||
    tournaments[0]?.id ||
    'rajhans-cup-2027-male';
  const rawTeams = snapshot?.teams;
  const rawRecentSales = snapshot?.recentSales;
  const rawPlayersQueue = snapshot?.playersQueue;

  const displayedTeams = useMemo(
    () => (rawTeams || []).filter((t) => !t.tournamentId || t.tournamentId === effectiveTournamentId),
    [rawTeams, effectiveTournamentId]
  );
  const displayedRecentSales = useMemo(
    () =>
      (rawRecentSales || []).filter(
        (sale) => !sale.player.tournamentId || sale.player.tournamentId === effectiveTournamentId
      ),
    [rawRecentSales, effectiveTournamentId]
  );
  const displayedPlayers = useMemo(
    () =>
      (rawPlayersQueue || []).filter(
        (p) => !p.tournamentId || p.tournamentId === effectiveTournamentId
      ),
    [rawPlayersQueue, effectiveTournamentId]
  );

  if (!snapshot) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center text-slate-400">
          <Clock className="w-8 h-8 animate-spin mx-auto mb-2 text-purple-400" />
          <p>Connecting to Stadium Live Broadcast...</p>
        </div>
      </div>
    );
  }

  const { session, currentPlayer, teams, bidHistory, recentSales, playersQueue } = snapshot;
  const highBidderTeam = teams.find((t) => t.id === currentPlayer?.currentHighBidderId) || null;
  const displayTeam =
    (currentPlayer?.status === 'SOLD' && currentPlayer.winningTeamId
      ? teams.find((t) => t.id === currentPlayer.winningTeamId)
      : highBidderTeam) || null;
  const playerVillage = currentPlayer?.villageName?.trim() || currentPlayer?.city?.trim() || '';
  const playerAge = currentPlayer?.age && currentPlayer.age > 0 ? currentPlayer.age : null;
  const playerStyleChips: string[] = [];
  if (currentPlayer) {
    const batStyle = currentPlayer.stats?.battingStyle?.trim();
    const bowlStyle = currentPlayer.stats?.bowlingStyle?.trim();
    if (batStyle) playerStyleChips.push(batStyle);
    if (bowlStyle && bowlStyle.toLowerCase() !== (batStyle || '').toLowerCase()) {
      playerStyleChips.push(bowlStyle);
    }
  }

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto px-4 lg:px-8 py-6">
      {/* Stadium Jumbo Screen Header */}
      <div className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-r from-purple-950 via-slate-900 to-indigo-950 border border-purple-500/30 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400">
            <Tv className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-black text-xl text-white tracking-wide">
                STADIUM LIVE BROADCAST TRACKER
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-400 text-[10px] font-extrabold uppercase tracking-widest flex items-center gap-1 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> ON AIR
              </span>
            </div>
            <p className="text-xs text-purple-300 font-medium">
              Official Spectator Arena Feed • Sub-50ms Synchronized Frame Delivery
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tournaments.length > 0 && (
            <div className="flex items-center gap-1 bg-slate-900/80 p-1 rounded-xl border border-purple-500/30">
              <Trophy className="w-3.5 h-3.5 text-purple-300 ml-1.5 mr-0.5" />
              {tournaments.map((t) => {
                const isSel = t.id === effectiveTournamentId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTournamentId(t.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-display font-bold transition-all cursor-pointer ${
                      isSel
                        ? 'bg-purple-500 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {formatTournamentName(t.name).replace(/^RAJHANS CUP 2027\s*[-–]\s*/i, '')}
                  </button>
                );
              })}
            </div>
          )}

          {/* Projector Focus Toggle */}
          <button
            type="button"
            onClick={() => setIsProjectorMode((prev) => !prev)}
            title={isProjectorMode ? 'Exit Projector Mode to show full tables' : 'Hide bottom tables for clean Projector Stage view'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-display font-bold transition-all cursor-pointer ${
              isProjectorMode
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                : 'bg-slate-900/80 hover:bg-slate-800 border-amber-500/40 text-amber-300'
            }`}
          >
            {isProjectorMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isProjectorMode ? 'Exit Projector' : 'Projector Mode'}</span>
          </button>

          {/* Live Hammer Strike Overlay Toast if active */}
          {hammerNotification && (
            <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500 text-slate-950 font-display font-black text-sm uppercase tracking-wider shadow-2xl animate-bounce-subtle">
              <Flame className="w-5 h-5 fill-slate-950" />
              <span>{hammerNotification.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Stadium Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Center Player Spotlight & Escalating War */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {currentPlayer ? (
            <div className="flex-1 flex flex-col justify-between relative overflow-hidden rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl p-6 lg:p-8 backdrop-blur-xl">
              {/* Dynamic Franchise Colored Ambient Light */}
              <div
                className="absolute -right-20 -top-20 w-96 h-96 rounded-full blur-3xl opacity-20 pointer-events-none transition-all duration-700"
                style={{ backgroundColor: highBidderTeam?.primaryColor || '#a855f7' }}
              />

              <div className="flex-1 flex flex-col sm:flex-row items-center sm:items-stretch gap-6 lg:gap-8 relative z-10 my-auto">
                {/* Enlarged Projector Player Portrait on Left (+20% bigger: 384px on lg+) */}
                <div className="relative shrink-0 mx-auto sm:mx-0">
                  <div
                    className="w-64 h-64 sm:w-80 sm:h-80 md:w-[345px] md:h-[345px] lg:w-96 lg:h-96 rounded-3xl overflow-hidden border-4 shadow-2xl bg-slate-800 transition-colors duration-500"
                    style={{ borderColor: displayTeam?.primaryColor || '#334155' }}
                  >
                    <img
                      src={currentPlayer.avatarUrl}
                      alt={currentPlayer.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {currentPlayer.isOverseas && (
                    <span className="absolute -top-3 -right-3 px-3 py-1 rounded-full bg-sky-500 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-xl">
                      <Plane className="w-3.5 h-3.5" /> Overseas
                    </span>
                  )}
                </div>

                {/* Player Profile & Location Side Panel (Name First, Stacked Tags Below with Highlighted Age First) */}
                <div className="flex-1 flex flex-col justify-between text-center sm:text-left min-w-0 py-1">
                  <h1
                    className="font-display font-black text-3xl sm:text-4xl xl:text-[54px] text-white tracking-wide uppercase break-words"
                    style={{ lineHeight: 1.4 }}
                  >
                    {currentPlayer.name}
                  </h1>

                  <div className="flex flex-col items-center sm:items-start gap-2.5 mt-6 sm:mt-8">
                    {playerAge !== null && (
                      <span
                        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/70"
                        style={{ boxShadow: '0 0 18px rgba(245, 158, 11, 0.28)' }}
                      >
                        <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>AGE {playerAge} YRS</span>
                      </span>
                    )}

                    <span className="inline-flex px-4 py-1.5 rounded-full text-sm font-black uppercase tracking-wider bg-purple-500/25 text-purple-200 border border-purple-400/50">
                      {currentPlayer.role}
                    </span>

                    {playerVillage && (
                      <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-extrabold uppercase tracking-wide bg-emerald-500/20 border border-emerald-400/50 text-emerald-300">
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span>{playerVillage}</span>
                      </span>
                    )}

                    {playerStyleChips.map((chip, idx) => (
                      <span
                        key={idx}
                        className="inline-flex px-4 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs sm:text-sm font-semibold text-slate-200"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  {/* Only show non-zero cricket stats if available (never empty Matches 0) */}
                  {((currentPlayer.stats.runs !== undefined && currentPlayer.stats.runs > 0) ||
                    (currentPlayer.stats.wickets !== undefined && currentPlayer.stats.wickets > 0)) && (
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-4">
                      {currentPlayer.stats.runs !== undefined && currentPlayer.stats.runs > 0 && (
                        <div className="px-4 py-2 rounded-2xl bg-slate-800/70 border border-slate-700 text-center">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Runs</div>
                          <div className="font-display text-lg font-black text-emerald-400">
                            {currentPlayer.stats.runs.toLocaleString()}
                          </div>
                        </div>
                      )}
                      {currentPlayer.stats.wickets !== undefined && currentPlayer.stats.wickets > 0 && (
                        <div className="px-4 py-2 rounded-2xl bg-slate-800/70 border border-slate-700 text-center">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Wickets</div>
                          <div className="font-display text-lg font-black text-sky-400">
                            {currentPlayer.stats.wickets}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Massive Stadium Price Callout anchored cleanly toward bottom */}
              <div className="mt-auto pt-8">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-5 rounded-2xl bg-slate-950/75 border border-slate-800 relative z-10">
                <div>
                  <div className="text-xs uppercase font-bold text-slate-400">Base Price</div>
                  <div className="font-display font-extrabold text-2xl text-slate-200">
                    {formatCurrency(currentPlayer.basePrice)}
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-xs uppercase font-extrabold text-amber-400 tracking-wider flex items-center justify-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    {currentPlayer.status === 'SOLD' ? 'FINAL WINNING BID' : 'HIGHEST ACTIVE BID'}
                  </div>
                  <div className="font-display font-black text-4xl md:text-5xl xl:text-6xl text-amber-300 tracking-tight">
                    {currentPlayer.currentBid > 0
                      ? formatCurrency(currentPlayer.currentBid)
                      : 'Awaiting Bids'}
                  </div>
                </div>

                {displayTeam && (
                  <div
                    className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-slate-900 border-2 shadow-xl"
                    style={{ borderColor: displayTeam.primaryColor || '#10b981' }}
                  >
                    <span
                      className="w-4 h-4 rounded-full shadow-md shrink-0"
                      style={{ backgroundColor: displayTeam.primaryColor }}
                    />
                    <div className="text-left">
                      <div className="text-[11px] uppercase font-bold text-slate-400">
                        {currentPlayer.status === 'SOLD' ? 'Sold To' : 'Leading'}
                      </div>
                      <div className="font-display font-black text-lg text-white">
                        {displayTeam.name}
                      </div>
                    </div>
                  </div>
                )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-16 rounded-3xl bg-slate-900/60 border border-dashed border-slate-800 text-center">
              <Sparkles className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="font-display font-bold text-xl text-slate-300">
                Stadium Intermission
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                The next marquee player is being prepared for the auction block.
              </p>
            </div>
          )}

          {/* Recent Sales Reel / Marquee */}
          {(!isProjectorMode || displayedRecentSales.length > 0) && (
            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-amber-400" />
                <h3 className="font-display font-extrabold text-base text-white">
                  Recent Closed Sales & Transactions
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-medium">
                {displayedRecentSales.length} Completed Deals
              </span>
            </div>

            {displayedRecentSales.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No players sold yet in this session.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {displayedRecentSales.map((sale, idx) => (
                  <div
                    key={`${sale.player.id}-${idx}`}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-slate-800/40 border border-slate-800 hover:border-slate-700 transition-colors"
                  >
                    <img
                      src={sale.player.avatarUrl}
                      alt={sale.player.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-xs text-white truncate">
                        {sale.player.name}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sale.team.primaryColor }}
                        />
                        <span className="truncate">{sale.team.code}</span>
                      </div>
                      <div className="font-display font-extrabold text-xs text-emerald-400 mt-0.5">
                        {formatCurrency(sale.price)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          )}
        </div>

        {/* Right Col: Floor Status & Live Ticker */}
        <div className="space-y-6">
          <CountdownTimer
            status={session.status}
            winningTeam={displayTeam}
            priceLabel={currentPlayer && currentPlayer.currentBid > 0 ? formatCurrency(currentPlayer.currentBid) : undefined}
          />

          <BiddingTicker bids={bidHistory} maxHeight="max-h-[440px]" />
        </div>
      </div>

      {/* Tournament Franchise Purse & Standings Leaderboard */}
      {!isProjectorMode && (
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-purple-400" />
          <h3 className="font-display font-extrabold text-base text-white">
            Franchise Purse & Roster Standings
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase font-bold text-[10px]">
                <th className="py-3 px-4">Franchise</th>
                <th className="py-3 px-4">Remaining Purse</th>
                <th className="py-3 px-4">Purse Spent</th>
                <th className="py-3 px-4">Total Squad</th>
                <th className="py-3 px-4 text-right">Signings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {displayedTeams.map((team) => {
                const spent = team.totalPurse - team.remainingPurse;
                return (
                  <tr key={team.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 flex items-center gap-3">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: team.primaryColor }}
                      />
                      <span className="font-display font-bold text-white text-sm">
                        {team.name} ({team.code})
                      </span>
                    </td>
                    <td className="py-3 px-4 font-display font-bold text-emerald-400 text-sm">
                      {formatCurrency(team.remainingPurse)}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{formatCurrency(spent)}</td>
                    <td className="py-3 px-4 text-white">
                      {team.currentSlots} / {team.maxSlots}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-300">
                      {team.playersAcquired.length}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Complete Tournament Player Pool & Catalogue (memoized against bid deltas) */}
      {!isProjectorMode && (
        <StadiumRosterGrid
          displayedPlayers={displayedPlayers}
          teams={teams}
          currentPlayerId={currentPlayer?.id ?? null}
          playerSearch={playerSearch}
          onPlayerSearchChange={setPlayerSearch}
          roleFilter={roleFilter}
          onRoleFilterChange={setRoleFilter}
          formatCurrency={formatCurrency}
        />
      )}

      {/* 2-Second SOLD Celebration Spotlight Overlay */}
      {soldCelebration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div
            className="relative w-full max-w-5xl rounded-3xl p-6 sm:p-10 bg-slate-900 border-4 shadow-2xl overflow-hidden"
            style={{
              borderColor: soldCelebration.team.primaryColor || '#10b981',
              boxShadow: `0 0 80px ${soldCelebration.team.primaryColor || '#10b981'}55`,
            }}
          >
            {/* Team-colored ambient celebration glow */}
            <div
              className="absolute -left-24 -top-24 w-80 h-80 rounded-full blur-3xl opacity-30 pointer-events-none"
              style={{ backgroundColor: soldCelebration.team.primaryColor || '#10b981' }}
            />
            <div
              className="absolute -right-24 -bottom-24 w-80 h-80 rounded-full blur-3xl opacity-30 pointer-events-none"
              style={{ backgroundColor: '#fbbf24' }}
            />

            {/* Top Celebration Ribbon */}
            <div className="relative z-10 flex items-center justify-center gap-3 mb-8">
              <div
                className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border text-sm sm:text-base font-display font-black uppercase tracking-widest shadow-lg animate-bounce-subtle"
                style={{
                  backgroundColor: `${soldCelebration.team.primaryColor || '#10b981'}33`,
                  borderColor: soldCelebration.team.primaryColor || '#10b981',
                  color: '#ffffff',
                }}
              >
                <Gavel className="w-5 h-5 text-amber-300" />
                <span>HAMMER DOWN • OFFICIALLY SOLD!</span>
              </div>
            </div>

            {/* 3-Step Visual Spotlight: Player Photo -> SOLD FOR Price -> Team Logo & Name */}
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-8">
              {/* Step 1: Player Photo & Identity */}
              <div className="flex flex-col items-center text-center">
                <div
                  className="w-40 h-40 sm:w-52 sm:h-52 rounded-3xl overflow-hidden border-4 shadow-2xl bg-slate-800"
                  style={{ borderColor: '#fbbf24' }}
                >
                  <img
                    src={soldCelebration.player.avatarUrl}
                    alt={soldCelebration.player.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <h2 className="font-display font-black text-2xl sm:text-3xl text-white uppercase mt-3 tracking-wide">
                  {soldCelebration.player.name}
                </h2>
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300 mt-0.5">
                  {soldCelebration.player.role}
                  {soldCelebration.player.villageName ? ` • ${soldCelebration.player.villageName}` : ''}
                </span>
              </div>

              {/* Step 2: Arrow & SOLD FOR Price */}
              <div className="flex flex-col items-center text-center px-4 py-5 rounded-3xl bg-slate-950/75 border border-amber-400/40 shadow-xl">
                <div className="text-xs sm:text-sm font-black uppercase tracking-widest text-emerald-300 flex items-center gap-1.5">
                  <span>SOLD FOR</span>
                  <ArrowRight className="w-5 h-5 text-amber-400 animate-pulse" />
                </div>
                <div className="font-display font-black text-4xl sm:text-6xl text-amber-300 tracking-tight mt-1">
                  {formatCurrency(soldCelebration.price)}
                </div>
              </div>

              {/* Step 3: Team Logo & Name */}
              <div
                className="flex flex-col items-center text-center p-6 rounded-3xl border-2 bg-slate-950/80 shadow-2xl min-w-[220px]"
                style={{ borderColor: soldCelebration.team.primaryColor || '#10b981' }}
              >
                {soldCelebration.team.logo ? (
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/10 border border-slate-700 p-2 flex items-center justify-center overflow-hidden shadow-lg">
                    <img
                      src={soldCelebration.team.logo}
                      alt={soldCelebration.team.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl flex items-center justify-center font-display font-black text-3xl text-white shadow-xl"
                    style={{ backgroundColor: soldCelebration.team.primaryColor || '#2563eb' }}
                  >
                    {soldCelebration.team.code}
                  </div>
                )}
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mt-3">
                  OFFICIALLY SOLD TO
                </div>
                <div className="font-display font-black text-2xl sm:text-3xl text-white mt-0.5 tracking-wide">
                  {soldCelebration.team.name}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
