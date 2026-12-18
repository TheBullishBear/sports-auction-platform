import React, { useState } from 'react';
import {
  Trophy,
  Calendar,
  Flame,
  PlusCircle,
  Play,
  Eye,
  CheckCircle2,
  Clock,
  Sparkles,
  Download,
  Users,
  Gavel,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  UserPlus,
  MapPin,
  Phone,
  Sliders,
  Ban,
  ArrowUpCircle,
} from 'lucide-react';
import { useCricket } from '../context/CricketContext';
import { formatTournamentName, getTournamentCapacityStats } from '../utils/tournamentUtils';
import { downloadPlayersCsv } from '../utils/csvExport';
import { useAuction } from '../context/AuctionContext';
import { Tournament, TournamentTeam, MatchFixture } from '../cricketTypes';

interface TournamentHubProps {
  onNavigateToScorer: (matchId: string) => void;
  onNavigateToMatch: (matchId: string) => void;
}

export const TournamentHub: React.FC<TournamentHubProps> = ({ onNavigateToScorer, onNavigateToMatch }) => {
  const {
    tournaments,
    currentTournament,
    standings,
    selectTournament,
    selectMatch,
    createTournament,
    deleteTournament,
    updateTournamentLimits,
  } = useCricket();
  const { snapshot, formatCurrency, cancelPlayerRegistration, promotePlayer, deletePlayer } = useAuction();

  const [activeTab, setActiveTab] = useState<'STANDINGS' | 'FIXTURES' | 'PLAYERS' | 'CAPS' | 'CREATE'>('STANDINGS');

  // Create tournament wizard state
  const [tournName, setTournName] = useState<string>('');
  const [tournSeason, setTournSeason] = useState<string>('2027');
  const [tournCategory, setTournCategory] = useState<'Male' | 'Female' | 'Open'>('Male');
  const [tournOvers, setTournOvers] = useState<number>(10);
  const [tournMaxBowlerOvers, setTournMaxBowlerOvers] = useState<number>(2);
  const [tournMaxPlayers, setTournMaxPlayers] = useState<string>('');
  const [tournLockInCount, setTournLockInCount] = useState<string>('');
  const [tournWaitingListLimit, setTournWaitingListLimit] = useState<string>('');
  const [isCreatingTournament, setIsCreatingTournament] = useState<boolean>(false);
  const [isImportingFromAuction, setIsImportingFromAuction] = useState<boolean>(false);
  const [copiedTournamentId, setCopiedTournamentId] = useState<string | null>(null);
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);

  // Per-tournament capacity & waitlist controls state
  const [regStatusFilter, setRegStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'WAITING' | 'CANCELLED'>('ALL');
  const [playerActionFeedback, setPlayerActionFeedback] = useState<string | null>(null);
  const [editingLimitsId, setEditingLimitsId] = useState<string | null>(null);
  const [editMaxPlayers, setEditMaxPlayers] = useState<string>('');
  const [editLockInCount, setEditLockInCount] = useState<string>('');
  const [editWaitingListLimit, setEditWaitingListLimit] = useState<string>('');
  const [isSavingLimits, setIsSavingLimits] = useState<boolean>(false);

  const getRegistrationLink = (tournamentId: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000';
    return `${origin}/#register?tournament=${encodeURIComponent(tournamentId)}`;
  };

  const handleCopyRegistrationLink = (tournamentId: string) => {
    navigator.clipboard.writeText(getRegistrationLink(tournamentId));
    setCopiedTournamentId(tournamentId);
    setTimeout(() => setCopiedTournamentId(null), 2500);
  };

  const handleOpenRegistrationForm = (tournamentId: string) => {
    if (typeof window !== 'undefined') {
      window.location.hash = `register?tournament=${encodeURIComponent(tournamentId)}`;
    }
  };

  const buildTournamentSlugId = (name: string) => {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'tournament';
    const exists = tournaments.some((t) => t.id === base);
    return exists ? `${base}-${Date.now().toString().slice(-4)}` : base;
  };

  const handleCreateStandaloneTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournName.trim()) {
      setCreateFeedback('Please enter a tournament name.');
      return;
    }

    setIsCreatingTournament(true);
    setCreateFeedback(null);
    try {
      const id = buildTournamentSlugId(tournName.trim());
      const parseLimit = (raw: string): number | undefined => {
        const num = Number(raw);
        return raw.trim() && Number.isFinite(num) && num > 0 ? Math.floor(num) : undefined;
      };

      const newTournament: Tournament = {
        id,
        name: tournName.trim(),
        season: tournSeason.trim() || '2027',
        category: tournCategory,
        format: 'LEAGUE',
        totalOvers: tournOvers,
        maxOversPerBowler: tournMaxBowlerOvers,
        ballType: 'TENNIS_HARD',
        maxPlayers: parseLimit(tournMaxPlayers),
        lockInCount: parseLimit(tournLockInCount),
        waitingListLimit: parseLimit(tournWaitingListLimit),
        teams: [],
        fixtures: [],
        createdAt: Date.now(),
      };

      const ok = await createTournament(newTournament);
      if (ok) {
        setTournName('');
        setTournMaxPlayers('');
        setTournLockInCount('');
        setTournWaitingListLimit('');
        setCreateFeedback(`Created "${newTournament.name}" with its own unique registration link!`);
      } else {
        setCreateFeedback('Failed to create tournament. Please try again.');
      }
    } finally {
      setIsCreatingTournament(false);
    }
  };

  const handleDeleteTournament = async (t: Tournament) => {
    if (tournaments.length <= 1) {
      alert('At least 1 tournament must remain.');
      return;
    }
    if (window.confirm(`Delete tournament "${t.name}"? This will remove its fixtures and standings.`)) {
      await deleteTournament(t.id);
    }
  };

  if (!currentTournament) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 text-slate-400">
        <Trophy className="w-12 h-12 text-amber-500 animate-bounce mb-3" />
        <h2 className="text-xl font-bold text-white mb-2">Loading Tournaments...</h2>
      </div>
    );
  }

  // Import teams from Auction database
  const handleImportFromAuction = async () => {
    setIsImportingFromAuction(true);
    try {
      const [teamsRes, playersRes] = await Promise.all([
        fetch('/api/teams'),
        fetch('/api/players'),
      ]);

      if (teamsRes.ok && playersRes.ok) {
        const teamsData = await teamsRes.json();
        const playersData = await playersRes.json();

        const newTeams: TournamentTeam[] = teamsData.map((t: any) => {
          const teamRoster = playersData
            .filter((p: any) => p.winningTeamId === t.id)
            .map((p: any) => ({
              id: p.id,
              name: p.name,
              role: p.role,
              avatarUrl: p.avatarUrl,
            }));

          return {
            id: `tourn-${t.id}`,
            name: t.name,
            shortCode: t.code,
            color: '#0284c7',
            logoUrl: t.logo,
            players: teamRoster.length > 0 ? teamRoster : [
              { id: `p-${t.id}-1`, name: `${t.code} Player 1`, role: 'Batter' },
              { id: `p-${t.id}-2`, name: `${t.code} Player 2`, role: 'All-Rounder' },
              { id: `p-${t.id}-3`, name: `${t.code} Player 3`, role: 'Bowler' },
            ],
          };
        });

        const newTournament: Tournament = {
          id: `tourn-${Date.now()}`,
          name: tournName.trim() || 'Premier Auction Cricket League',
          season: tournSeason.trim() || '2026',
          format: 'LEAGUE',
          totalOvers: tournOvers,
          maxOversPerBowler: tournMaxBowlerOvers,
          ballType: 'TENNIS_HARD',
          teams: newTeams,
          fixtures: [],
          createdAt: Date.now(),
        };

        // Generate round-robin fixtures if at least 2 teams
        if (newTeams.length >= 2) {
          const generatedFixtures: MatchFixture[] = [];
          let matchNum = 1;
          for (let i = 0; i < newTeams.length; i++) {
            for (let j = i + 1; j < newTeams.length; j++) {
              generatedFixtures.push({
                id: `match-gen-${Date.now()}-${matchNum}`,
                tournamentId: newTournament.id,
                matchNumber: matchNum,
                title: `Match ${matchNum} - ${newTeams[i].name} vs ${newTeams[j].name}`,
                teamAId: newTeams[i].id,
                teamBId: newTeams[j].id,
                venue: 'Wankhede Community Stadium, Mumbai',
                dateTime: `Matchday ${matchNum}, 07:00 PM IST`,
                rules: {
                  totalOvers: tournOvers,
                  maxOversPerBowler: tournMaxBowlerOvers,
                  wideValue: 1,
                  noBallValue: 1,
                  freeHitOnNoBall: true,
                },
                status: 'UPCOMING',
                currentInningsNumber: 1,
                ballEvents: [],
                scorerPin: '1234',
              });
              matchNum++;
            }
          }
          newTournament.fixtures = generatedFixtures;
        }

        await createTournament(newTournament);
        setActiveTab('STANDINGS');
      }
    } catch (e) {
      console.error('Failed to import auction teams:', e);
    } finally {
      setIsImportingFromAuction(false);
    }
  };

  const allAuctionPlayers = snapshot?.playersQueue || [];
  const allTeams = snapshot?.teams || [];
  const registeredForCurrent = allAuctionPlayers.filter((p) => p.tournamentId === currentTournament.id);
  const currentCapacityStats = getTournamentCapacityStats(allAuctionPlayers, currentTournament);
  const filteredRegisteredForCurrent = registeredForCurrent.filter((p) => {
    const regStatus = p.registrationStatus || 'CONFIRMED';
    return regStatusFilter === 'ALL' || regStatus === regStatusFilter;
  });

  const openLimitsEditor = (t: Tournament) => {
    setEditingLimitsId(t.id);
    setEditMaxPlayers(t.maxPlayers ? String(t.maxPlayers) : '');
    setEditLockInCount(t.lockInCount ? String(t.lockInCount) : '');
    setEditWaitingListLimit(t.waitingListLimit ? String(t.waitingListLimit) : '');
  };

  const handleSaveTournamentLimits = async (e: React.FormEvent, tournamentId: string) => {
    e.preventDefault();
    setIsSavingLimits(true);
    const parseInput = (raw: string): number | null => {
      const n = Number(raw);
      return raw.trim() && Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    };
    const res = await updateTournamentLimits(tournamentId, {
      maxPlayers: parseInput(editMaxPlayers),
      lockInCount: parseInput(editLockInCount),
      waitingListLimit: parseInput(editWaitingListLimit),
    });
    setIsSavingLimits(false);
    if (res.success) {
      setEditingLimitsId(null);
      const msg = res.promotedCount
        ? `Saved limits & promoted ${res.promotedCount} waiting-list player(s) to Confirmed!`
        : 'Tournament player limits updated.';
      setPlayerActionFeedback(msg);
      setCreateFeedback(msg);
      setTimeout(() => {
        setPlayerActionFeedback(null);
        setCreateFeedback(null);
      }, 4000);
    }
  };

  const handleCancelPlayer = async (playerId: string, playerName: string) => {
    if (!window.confirm(`Cancel registration for "${playerName}"? If a Waiting List player exists, #1 in queue will be promoted automatically.`)) {
      return;
    }
    const res = await cancelPlayerRegistration(playerId);
    setPlayerActionFeedback(res.message);
    setTimeout(() => setPlayerActionFeedback(null), 4500);
  };

  const handlePromotePlayer = async (playerId: string) => {
    const res = await promotePlayer(playerId);
    setPlayerActionFeedback(res.message);
    setTimeout(() => setPlayerActionFeedback(null), 4000);
  };

  const handleDeleteRegisteredPlayer = async (playerId: string, playerName: string) => {
    if (!window.confirm(`Permanently delete "${playerName}"? If Confirmed, #1 in Waiting List will be promoted automatically.`)) {
      return;
    }
    const res = await deletePlayer(playerId);
    setPlayerActionFeedback(res.message);
    setTimeout(() => setPlayerActionFeedback(null), 4500);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">
      {/* Top Banner */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-5 shadow-lg">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center flex-wrap gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Trophy className="w-4 h-4" />
              <span>Cricket Tournament Hub</span>
              {currentTournament.category && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    currentTournament.category === 'Female'
                      ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                      : currentTournament.category === 'Male'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  {currentTournament.category}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">{formatTournamentName(currentTournament.name)}</h1>
            <p className="text-xs text-slate-400 mt-1">
              Season: {currentTournament.season} • Format: {currentTournament.format} • {currentTournament.totalOvers} Overs per Innings •{' '}
              {currentTournament.teams.length} Teams • {registeredForCurrent.length} Registered Players
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {/* Copy Unique Registration Form Link for Active Tournament */}
            <button
              type="button"
              onClick={() => handleCopyRegistrationLink(currentTournament.id)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-bold transition shadow-sm cursor-pointer"
              title={`Copy unique registration form link for ${currentTournament.name}`}
            >
              {copiedTournamentId === currentTournament.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                  <span>Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copy Registration Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleOpenRegistrationForm(currentTournament.id)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition shadow-sm cursor-pointer"
              title={`Open unique registration form for ${currentTournament.name}`}
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span>Open Form</span>
            </button>

            {/* Quick Link to Create New Tournament */}
            <button
              type="button"
              onClick={() => setActiveTab('CREATE')}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition shadow-sm cursor-pointer"
              title="Create a new tournament or manage all tournaments"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Tournament</span>
            </button>

            {/* Quick Link back to Auction */}
            <button
              onClick={() => {
                window.location.hash = 'admin';
              }}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-white border border-amber-500/30 text-xs font-bold transition shadow-sm"
              title="Return to Auctioneer Command Desk"
            >
              <Gavel className="w-3.5 h-3.5 text-amber-400" />
              <span>Auction Desk</span>
            </button>

            {/* Tournament Switcher */}
            {tournaments.length > 0 && (
              <div className="flex items-center space-x-2">
                <span className="text-xs text-slate-400">Switch:</span>
                <select
                  value={currentTournament.id}
                  onChange={(e) => selectTournament(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-white text-xs font-bold rounded-lg px-2.5 py-1.5"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {formatTournamentName(t.name)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap border-b border-slate-800 gap-2">
          {(['STANDINGS', 'FIXTURES', 'PLAYERS', 'CAPS', 'CREATE'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-3 px-3 text-sm font-bold border-b-2 transition flex items-center gap-1.5 ${
                activeTab === tab
                  ? 'border-amber-400 text-amber-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>
                {tab === 'STANDINGS'
                  ? 'Points Table'
                  : tab === 'FIXTURES'
                  ? 'Fixtures & Results'
                  : tab === 'PLAYERS'
                  ? 'Registered Players'
                  : tab === 'CAPS'
                  ? 'Caps & Stats'
                  : 'Tournaments & Setup'}
              </span>
              {tab === 'PLAYERS' && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-amber-300 border border-slate-700">
                  {registeredForCurrent.length}
                </span>
              )}
              {tab === 'CREATE' && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-emerald-300 border border-slate-700">
                  {tournaments.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* TAB 1: POINTS TABLE */}
        {activeTab === 'STANDINGS' && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-slate-800/80 border-b border-slate-700 font-bold text-base text-white flex justify-between items-center">
              <span>Points Table (ICC NRR Model)</span>
              <span className="text-xs font-normal text-slate-400">Win: 2 pts • Tie/NR: 1 pt</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-800/40 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Team</th>
                    <th className="py-3 px-3 text-center">P</th>
                    <th className="py-3 px-3 text-center">W</th>
                    <th className="py-3 px-3 text-center">L</th>
                    <th className="py-3 px-3 text-center">T/NR</th>
                    <th className="py-3 px-3 text-center font-bold text-white">PTS</th>
                    <th className="py-3 px-4 text-right">NRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {(standings?.pointsTable || []).map((row, idx) => (
                    <tr key={row.teamId} className="hover:bg-slate-800/30 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-400">
                        <span
                          className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-black ${
                            idx === 0
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                              : idx === 1
                              ? 'bg-slate-700 text-slate-200'
                              : 'text-slate-500'
                          }`}
                        >
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-white flex items-center space-x-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: row.color }}
                        ></span>
                        <span>{row.teamName}</span>
                      </td>
                      <td className="py-3.5 px-3 text-center text-slate-300">{row.played}</td>
                      <td className="py-3.5 px-3 text-center text-emerald-400 font-bold">{row.won}</td>
                      <td className="py-3.5 px-3 text-center text-rose-400 font-bold">{row.lost}</td>
                      <td className="py-3.5 px-3 text-center text-slate-400">{row.tied + row.noResult}</td>
                      <td className="py-3.5 px-3 text-center font-black text-amber-400 text-base">{row.points}</td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono font-bold ${
                          row.netRunRate > 0
                            ? 'text-emerald-400'
                            : row.netRunRate < 0
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.netRunRate > 0 ? `+${row.netRunRate.toFixed(3)}` : row.netRunRate.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                  {(!standings || standings.pointsTable.length === 0) && (
                    <tr>
                      <td colSpan={8} className="text-center text-slate-500 py-8">
                        No matches completed yet. Points table updates live once matches finish.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: FIXTURES & RESULTS */}
        {activeTab === 'FIXTURES' && (
          <div className="space-y-4">
            {currentTournament.fixtures.map((fixture) => {
              const team1 = currentTournament.teams.find((t) => t.id === fixture.teamAId);
              const team2 = currentTournament.teams.find((t) => t.id === fixture.teamBId);

              const isLive = fixture.status === 'LIVE' || fixture.status === 'INNINGS_BREAK';
              const isDone = fixture.status === 'COMPLETED';

              return (
                <div
                  key={fixture.id}
                  className={`p-5 rounded-2xl border transition shadow-lg ${
                    isLive
                      ? 'bg-slate-900 border-rose-500/50 shadow-rose-950/20'
                      : 'bg-slate-900/80 border-slate-800'
                  }`}
                >
                  <div className="flex justify-between items-center text-xs text-slate-400 pb-3 border-b border-slate-800">
                    <span className="font-semibold">{fixture.venue}</span>
                    <div className="flex items-center space-x-2">
                      {isLive && (
                        <span className="flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-bold border border-rose-500/30 text-xs animate-pulse">
                          <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                          <span>LIVE</span>
                        </span>
                      )}
                      {isDone && (
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-semibold text-xs">
                          Finished
                        </span>
                      )}
                      <span>{fixture.dateTime}</span>
                    </div>
                  </div>

                  {/* Team vs Team Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 items-center">
                    {/* Team 1 */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full inline-block"
                          style={{ backgroundColor: team1?.color || '#0284c7' }}
                        ></span>
                        <span className="font-bold text-white text-base">{team1?.name}</span>
                      </div>
                      {fixture.firstInnings && fixture.firstInnings.battingTeamId === team1?.id && (
                        <span className="font-mono text-base font-black text-white">
                          {fixture.firstInnings.totalRuns}/{fixture.firstInnings.wickets}{' '}
                          <span className="text-xs text-slate-400 font-normal">({fixture.firstInnings.oversDisplay} ov)</span>
                        </span>
                      )}
                    </div>

                    {/* Team 2 */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full inline-block"
                          style={{ backgroundColor: team2?.color || '#eab308' }}
                        ></span>
                        <span className="font-bold text-white text-base">{team2?.name}</span>
                      </div>
                      {fixture.secondInnings && fixture.secondInnings.battingTeamId === team2?.id && (
                        <span className="font-mono text-base font-black text-white">
                          {fixture.secondInnings.totalRuns}/{fixture.secondInnings.wickets}{' '}
                          <span className="text-xs text-slate-400 font-normal">({fixture.secondInnings.oversDisplay} ov)</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Match Result or Margin */}
                  {fixture.result && (
                    <div className="text-xs font-bold text-amber-400 pt-2 border-t border-slate-800/60">
                      🏆 {fixture.result.margin}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800/80 mt-2">
                    <button
                      onClick={() => {
                        selectMatch(fixture.id);
                        onNavigateToMatch(fixture.id);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center space-x-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                      <span>Spectator View</span>
                    </button>

                    <button
                      onClick={() => {
                        selectMatch(fixture.id);
                        onNavigateToScorer(fixture.id);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center space-x-1.5 shadow transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Live Scoring Desk</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2B: REGISTERED PLAYERS FOR ACTIVE TOURNAMENT */}
        {activeTab === 'PLAYERS' && (
          <div className="space-y-4">
            {/* Unique Registration Link Banner */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Unique Registration Form — {formatTournamentName(currentTournament.name)}</span>
                </h3>
                <p className="text-xs text-slate-400 font-mono mt-1 break-all">
                  {getRegistrationLink(currentTournament.id)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyRegistrationLink(currentTournament.id)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTournamentId === currentTournament.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayersCsv(
                      filteredRegisteredForCurrent,
                      allTeams,
                      `${currentTournament.name}-${regStatusFilter}`
                    )
                  }
                  disabled={filteredRegisteredForCurrent.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-xs flex items-center gap-1.5 border border-sky-500/40 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenRegistrationForm(currentTournament.id)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-slate-700 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                  <span>Open Form</span>
                </button>
              </div>
            </div>

            {/* Capacity & Waiting List Summary + Quick Limit Editor */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                    Confirmed: {currentCapacityStats.confirmedCount}
                    {currentCapacityStats.lockInCount ? ` / ${currentCapacityStats.lockInCount}` : ''}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                    Waiting List: {currentCapacityStats.waitingCount}
                    {currentCapacityStats.waitingListLimit ? ` / ${currentCapacityStats.waitingListLimit}` : ''}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 font-bold">
                    Total Active: {currentCapacityStats.activeCount}
                    {currentCapacityStats.maxPlayers ? ` / ${currentCapacityStats.maxPlayers}` : ' (No cap)'}
                  </span>
                  {currentCapacityStats.cancelledCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                      Cancelled: {currentCapacityStats.cancelledCount}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    editingLimitsId === currentTournament.id
                      ? setEditingLimitsId(null)
                      : openLimitsEditor(currentTournament)
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{editingLimitsId === currentTournament.id ? 'Close Limits' : 'Set Player Limits'}</span>
                </button>
              </div>

              {editingLimitsId === currentTournament.id && (
                <form
                  onSubmit={(e) => handleSaveTournamentLimits(e, currentTournament.id)}
                  className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">
                      Total Players Limit
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 120"
                      value={editMaxPlayers}
                      onChange={(e) => setEditMaxPlayers(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-emerald-300 block mb-1">
                      Lock-in Count (Confirmed)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 80"
                      value={editLockInCount}
                      onChange={(e) => setEditLockInCount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-amber-300 block mb-1">
                      Waiting List Limit (Optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 40"
                      value={editWaitingListLimit}
                      onChange={(e) => setEditWaitingListLimit(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingLimits}
                    className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer disabled:opacity-50"
                  >
                    {isSavingLimits ? 'Saving...' : 'Save Limits'}
                  </button>
                </form>
              )}

              {/* Registration Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/70">
                {(['ALL', 'CONFIRMED', 'WAITING', 'CANCELLED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRegStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      regStatusFilter === st
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800/70 text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'ALL'
                      ? `All (${registeredForCurrent.length})`
                      : st === 'CONFIRMED'
                      ? `Confirmed (${currentCapacityStats.confirmedCount})`
                      : st === 'WAITING'
                      ? `Waiting List (${currentCapacityStats.waitingCount})`
                      : `Cancelled (${currentCapacityStats.cancelledCount})`}
                  </button>
                ))}
              </div>
            </div>

            {playerActionFeedback && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                {playerActionFeedback}
              </div>
            )}

            {/* Players Grid */}
            {filteredRegisteredForCurrent.length === 0 ? (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center space-y-3">
                <Users className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-300">
                  No players found for {formatTournamentName(currentTournament.name)} under this filter.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Share the unique registration link above with players so their entries land directly in this tournament.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredRegisteredForCurrent.map((p) => {
                  const regStatus = p.registrationStatus || 'CONFIRMED';
                  const waitlistPos = currentCapacityStats.waitlistPositionMap.get(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 shadow ${
                        regStatus === 'CANCELLED'
                          ? 'bg-slate-900/50 border-rose-500/30 opacity-75'
                          : regStatus === 'WAITING'
                          ? 'bg-slate-900 border-amber-500/40'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={p.avatarUrl}
                          alt={p.name}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-white truncate">{p.name}</span>
                            <span className="text-[10px] font-mono text-amber-400 font-bold shrink-0">
                              #{p.orderIndex}
                            </span>
                          </div>
                          <div className="mt-1">
                            {regStatus === 'CONFIRMED' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">
                                Confirmed
                              </span>
                            ) : regStatus === 'WAITING' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
                                Waiting List #{waitlistPos || '?'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-black uppercase">
                                Cancelled
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            {p.role} {p.age ? `• ${p.age} yrs` : ''} • {formatCurrency(p.basePrice)}
                          </div>
                          {(p.villageName || p.city) && (
                            <div className="text-[11px] text-amber-300 flex items-center gap-1 mt-1 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>{p.villageName || p.city}</span>
                            </div>
                          )}
                          {p.contactNumber && (
                            <div className="text-[11px] text-emerald-400 font-mono flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>
                                {p.contactNumber}
                                {p.alternateNumber ? ` / ${p.alternateNumber}` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-end gap-1.5">
                        {(regStatus === 'WAITING' || regStatus === 'CANCELLED') && (
                          <button
                            type="button"
                            onClick={() => handlePromotePlayer(p.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            <span>Promote</span>
                          </button>
                        )}
                        {regStatus !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleCancelPlayer(p.id, p.name)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteRegisteredPlayer(p.id, p.name)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500 text-slate-400 hover:text-white border border-slate-700 cursor-pointer transition"
                          title={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CAPS & LEADERBOARDS */}
        {activeTab === 'CAPS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Orange Cap (Most Runs) */}
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-800">
                <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                  <Flame className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-black text-base text-white">Orange Cap (Most Runs)</h3>
                  <p className="text-xs text-slate-400">Leading run-scorers in the tournament</p>
                </div>
              </div>

              <div className="space-y-2">
                {(standings?.topBatters || []).map((b, idx) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/60 flex justify-between items-center"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="font-mono text-sm font-bold text-amber-400">#{idx + 1}</span>
                      <div>
                        <div className="font-bold text-sm text-white">{b.name}</div>
                        <div className="text-xs text-slate-400">
                          {b.teamCode} • {b.sixes} Sixes • SR: {b.strikeRate}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-black text-amber-400">{b.runs}</div>
                      <div className="text-xs text-slate-400">Runs</div>
                    </div>
                  </div>
                ))}
                {(!standings?.topBatters || standings.topBatters.length === 0) && (
                  <p className="text-xs text-slate-500 text-center py-4">Stats appear after match deliveries.</p>
                )}
              </div>
            </div>

            {/* Purple Cap (Most Wickets) */}
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-800">
                <span className="p-2 rounded-xl bg-purple-500/20 text-purple-400">
                  <Trophy className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-black text-base text-white">Purple Cap (Most Wickets)</h3>
                  <p className="text-xs text-slate-400">Leading wicket-takers in the tournament</p>
                </div>
              </div>

              <div className="space-y-2">
                {(standings?.topBowlers || []).map((bw, idx) => (
                  <div
                    key={bw.id}
                    className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/60 flex justify-between items-center"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="font-mono text-sm font-bold text-purple-400">#{idx + 1}</span>
                      <div>
                        <div className="font-bold text-sm text-white">{bw.name}</div>
                        <div className="text-xs text-slate-400">
                          {bw.teamCode} • Economy: {bw.economy}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-black text-purple-400">{bw.wickets}</div>
                      <div className="text-xs text-slate-400">Wickets</div>
                    </div>
                  </div>
                ))}
                {(!standings?.topBowlers || standings.topBowlers.length === 0) && (
                  <p className="text-xs text-slate-500 text-center py-4">Stats appear after match deliveries.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CREATE TOURNAMENT, UNIQUE REGISTRATION LINKS & IMPORT */}
        {activeTab === 'CREATE' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Create New Tournament Form */}
            <div className="lg:col-span-6 p-6 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl space-y-5">
              <div>
                <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                  <PlusCircle className="w-5 h-5 text-amber-400" />
                  <span>Create New Tournament</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Create multiple tournaments — each tournament automatically gets its own unique player registration form link.
                </p>
              </div>

              {createFeedback && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                  {createFeedback}
                </div>
              )}

              <form onSubmit={handleCreateStandaloneTournament} className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 font-semibold block mb-1">Tournament Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. RAJHANS CUP 2027 - MALE"
                    value={tournName}
                    onChange={(e) => setTournName(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium text-sm focus:border-amber-400 outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 font-semibold block mb-1">Category / Division</label>
                    <select
                      value={tournCategory}
                      onChange={(e) => setTournCategory(e.target.value as 'Male' | 'Female' | 'Open')}
                      className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium text-sm"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Open">Open / Mixed</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-semibold block mb-1">Season / Year</label>
                    <input
                      type="text"
                      placeholder="e.g. 2027"
                      value={tournSeason}
                      onChange={(e) => setTournSeason(e.target.value)}
                      className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 font-semibold block mb-1">Overs per Innings</label>
                    <select
                      value={tournOvers}
                      onChange={(e) => setTournOvers(Number(e.target.value))}
                      className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium text-sm"
                    >
                      <option value={5}>5 Overs (Blitz T5)</option>
                      <option value={6}>6 Overs</option>
                      <option value={8}>8 Overs</option>
                      <option value={10}>10 Overs (T10)</option>
                      <option value={15}>15 Overs</option>
                      <option value={20}>20 Overs (T20)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-semibold block mb-1">Max Overs / Bowler</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={tournMaxBowlerOvers}
                      onChange={(e) => setTournMaxBowlerOvers(Number(e.target.value))}
                      className="w-full p-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-medium text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 font-semibold block mb-1">Total Limit</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 120"
                      value={tournMaxPlayers}
                      onChange={(e) => setTournMaxPlayers(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-emerald-300 font-semibold block mb-1">Lock-in Count</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 80"
                      value={tournLockInCount}
                      onChange={(e) => setTournLockInCount(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-amber-300 font-semibold block mb-1">Waitlist Limit</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 40"
                      value={tournWaitingListLimit}
                      onChange={(e) => setTournWaitingListLimit(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isCreatingTournament}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl shadow-lg transition flex items-center justify-center space-x-2 text-sm disabled:opacity-50 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>
                    {isCreatingTournament
                      ? 'Creating Tournament...'
                      : 'Create Tournament & Generate Unique Registration Link'}
                  </span>
                </button>
              </form>

              {/* Optional 1-Click Import from Auction */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 to-emerald-500/10 border border-amber-500/30">
                  <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
                    Auction Software Integration (Optional)
                  </span>
                  <p className="text-xs text-slate-300 mt-1">
                    Or import auction teams and acquired players directly into a new tournament with auto-generated fixtures.
                  </p>

                  <button
                    type="button"
                    disabled={isImportingFromAuction}
                    onClick={handleImportFromAuction}
                    className="mt-3 w-full py-2.5 bg-slate-800 hover:bg-slate-700 border border-emerald-500/40 text-emerald-300 font-bold rounded-xl transition flex items-center justify-center space-x-2 text-xs disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {isImportingFromAuction
                        ? 'Importing Rosters from Auction...'
                        : 'Import Auction Rosters & Generate Fixtures'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: All Tournaments & Unique Registration Links */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-300">
                  All Tournaments ({tournaments.length})
                </h3>
                <span className="text-xs text-slate-500">Each has a unique registration link</span>
              </div>

              {tournaments.map((t) => {
                const isActive = t.id === currentTournament.id;
                const tStats = getTournamentCapacityStats(allAuctionPlayers, t);
                const link = getRegistrationLink(t.id);

                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-2xl border transition space-y-3 ${
                      isActive
                        ? 'bg-slate-900 border-amber-500/50 shadow-lg'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center flex-wrap gap-2">
                          <h4 className="font-bold text-base text-white">{formatTournamentName(t.name)}</h4>
                          {t.category && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                t.category === 'Female'
                                  ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                                  : t.category === 'Male'
                                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              }`}
                            >
                              {t.category}
                            </span>
                          )}
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Season {t.season} • {t.totalOvers} Overs •{' '}
                          <strong className="text-emerald-400">
                            {tStats.confirmedCount}{tStats.lockInCount ? `/${tStats.lockInCount}` : ''} Confirmed
                          </strong>
                          {' • '}
                          <strong className="text-amber-300">
                            {tStats.waitingCount}{tStats.waitingListLimit ? `/${tStats.waitingListLimit}` : ''} Waitlist
                          </strong>
                          {tStats.maxPlayers ? ` • Max ${tStats.maxPlayers}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => (editingLimitsId === t.id ? setEditingLimitsId(null) : openLimitsEditor(t))}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300 border border-slate-700 cursor-pointer"
                          title="Configure Total Players, Lock-in Count, and Waiting List Limit"
                        >
                          Limits
                        </button>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => selectTournament(t.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 border border-slate-700 cursor-pointer"
                          >
                            Select
                          </button>
                        )}
                        {tournaments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTournament(t)}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 transition cursor-pointer"
                            title={`Delete ${t.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {editingLimitsId === t.id && (
                      <form
                        onSubmit={(e) => handleSaveTournamentLimits(e, t.id)}
                        className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 grid grid-cols-3 gap-2 items-end"
                      >
                        <div>
                          <label className="text-[10px] text-slate-400 font-bold block mb-1">Total Limit</label>
                          <input
                            type="number"
                            min={0}
                            placeholder="120"
                            value={editMaxPlayers}
                            onChange={(e) => setEditMaxPlayers(e.target.value)}
                            className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-emerald-300 font-bold block mb-1">Lock-in</label>
                          <input
                            type="number"
                            min={0}
                            placeholder="80"
                            value={editLockInCount}
                            onChange={(e) => setEditLockInCount(e.target.value)}
                            className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-amber-300 font-bold block mb-1">Waitlist</label>
                          <input
                            type="number"
                            min={0}
                            placeholder="40"
                            value={editWaitingListLimit}
                            onChange={(e) => setEditWaitingListLimit(e.target.value)}
                            className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-mono"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={isSavingLimits}
                          className="col-span-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
                        >
                          {isSavingLimits ? 'Saving...' : 'Save Tournament Limits'}
                        </button>
                      </form>
                    )}

                    {/* Unique Registration Link Box */}
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-emerald-300 truncate select-all">
                        {link}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyRegistrationLink(t.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          {copiedTournamentId === t.id ? (
                            <>
                              <Check className="w-3 h-3 stroke-[3]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenRegistrationForm(t.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] flex items-center gap-1 border border-slate-700 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3 text-amber-400" />
                          <span>Open</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
