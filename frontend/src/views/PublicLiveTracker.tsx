import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Tv,
  TrendingUp,
  Clock,
  Sparkles,
  Plane,
  Shield,
  Flame,
  CheckCircle2,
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

export const PublicLiveTracker: React.FC = () => {
  const { snapshot, formatCurrency, hammerNotification } = useAuction();
  const { tournaments } = useCricket();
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
  const rawPlayersQueue = snapshot?.playersQueue;

  const displayedTeams = useMemo(
    () => (rawTeams || []).filter((t) => !t.tournamentId || t.tournamentId === effectiveTournamentId),
    [rawTeams, effectiveTournamentId]
  );
  const displayedPlayers = useMemo(
    () =>
      (rawPlayersQueue || []).filter(
        (p) => !p.tournamentId || p.tournamentId === effectiveTournamentId
      ),
    [rawPlayersQueue, effectiveTournamentId]
  );
  const auctionPoolPlayers = useMemo(
    () => displayedPlayers.filter((p) => (p.registrationStatus || 'CONFIRMED') !== 'WAITING'),
    [displayedPlayers]
  );
  const soldPlayersCount = useMemo(
    () => auctionPoolPlayers.filter((p) => p.status === 'SOLD').length,
    [auctionPoolPlayers]
  );
  const totalPoolPlayersCount = auctionPoolPlayers.length;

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

  const { session, currentPlayer, teams, bidHistory } = snapshot;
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

        {/* Prominent Center Players Sold / Total Counter (xx/xxx) */}
        <div
          className="flex items-center gap-3 px-6 py-2.5 rounded-2xl bg-slate-950/85 border-2 border-emerald-500/50 shadow-xl"
          style={{ boxShadow: '0 0 24px rgba(16, 185, 129, 0.18)' }}
          title={`${soldPlayersCount} players sold out of ${totalPoolPlayersCount} players in ${
            tournaments.find((t) => t.id === effectiveTournamentId)?.name || 'this tournament'
          }`}
        >
          <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
          <div className="flex flex-col leading-none">
            <span className="text-[11px] uppercase font-extrabold tracking-widest text-slate-400">
              Players Sold
            </span>
            <span className="font-mono font-black text-3xl sm:text-4xl text-emerald-300 tabular-nums tracking-tight mt-0.5">
              {String(soldPlayersCount).padStart(2, '0')}/{String(totalPoolPlayersCount).padStart(3, '0')}
            </span>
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
