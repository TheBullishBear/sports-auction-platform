import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Gavel,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  ChevronRight,
  KeyRound,
  Lock,
  LogOut,
  Sparkles,
  Edit3,
  Save,
  X,
  Users,
  Check,
  Upload,
  Image as ImageIcon,
  UserPlus,
  Search,
  Filter,
  LayoutGrid,
  Table as TableIcon,
  Plus,
  Plane,
  Tag,
  Sliders,
  Wallet,
  Coins,
  Database,
  Share2,
  Trash2,
  Trophy,
  Flame,
  Radio,
  Power,
  Download,
  ArrowUpCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Mail,
  Shield,
} from 'lucide-react';
import { useAuction } from '../context/AuctionContext';
import { useCricket } from '../context/CricketContext';
import { Player, Team, BidIncrementSlab, AccessRole, PublicAccessAccount } from '../types';
import { PlayerHeroCard } from '../components/PlayerHeroCard';
import { CountdownTimer } from '../components/CountdownTimer';
import { BiddingTicker } from '../components/BiddingTicker';
import { compressImageFile } from '../utils/imageUtils';
import { formatTournamentName, getTournamentCapacityStats } from '../utils/tournamentUtils';
import { downloadPlayersCsv, parsePlayersCsvText } from '../utils/csvExport';
import { getTeamBidEligibility } from '../utils/auctionUtils';
import { TeamRosterModal } from '../components/TeamRosterModal';

export const AdminConsole: React.FC = () => {
  const {
    snapshot,
    placeBid,
    selectPlayer,
    startBidding,
    hammerStrike,
    undoLastBid,
    editCurrentBid,
    togglePause,
    updateTeam,
    addNewTeam,
    deleteTeam,
    updatePlayer,
    addNewPlayer,
    importPlayersCsv,
    deletePlayer,
    promotePlayer,
    requeuePlayer,
    resetAuctionSalesOnly,
    clearAllPlayers,
    setActiveTournament,
    setCommonMinBasePrice,
    setMaxPursePerTeam,
    setTotalPlayersPerTeam,
    setIncrementSlabs,
    setRegistrationOpen,
    formatCurrency,
    isAdmin,
    adminRole,
    adminEmail,
    adminToken,
    setAdminAuth,
  } = useAuction();
  const { tournaments, updateTournamentLimits } = useCricket();
  const isMasterAdmin = adminRole === 'MASTER_ADMIN';

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('auctioneer_authenticated') === 'true';
  });
  const [loginMethod, setLoginMethod] = useState<'passcode' | 'email'>('passcode');
  const [passcode, setPasscode] = useState<string>('');
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifyingAuth, setIsVerifyingAuth] = useState<boolean>(false);

  // Access Control Modal State (Master Admin only)
  const [isAccessModalOpen, setIsAccessModalOpen] = useState<boolean>(false);
  const [accessAccounts, setAccessAccounts] = useState<PublicAccessAccount[]>([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState<boolean>(false);
  const [accessFormEmail, setAccessFormEmail] = useState<string>('');
  const [accessFormName, setAccessFormName] = useState<string>('');
  const [accessFormRole, setAccessFormRole] = useState<AccessRole>('MANAGER');
  const [accessFormPassword, setAccessFormPassword] = useState<string>('');
  const [isSavingAccount, setIsSavingAccount] = useState<boolean>(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [needsMasterReauth, setNeedsMasterReauth] = useState<boolean>(false);
  const [inlineMasterPasscode, setInlineMasterPasscode] = useState<string>('');
  const [isVerifyingInlineMaster, setIsVerifyingInlineMaster] = useState<boolean>(false);
  const [resettingPasswordId, setResettingPasswordId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState<string>('');

  useEffect(() => {
    setIsAuthenticated(isAdmin);
  }, [isAdmin]);

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Common Minimum Base Price State
  const defaultFloor = snapshot?.session.minBasePrice || 20000000;
  const [commonBasePriceInput, setCommonBasePriceInput] = useState<number>(defaultFloor);
  const [applyFloorToAll, setApplyFloorToAll] = useState<boolean>(true);
  const [isApplyingBasePrice, setIsApplyingBasePrice] = useState<boolean>(false);
  const [isMinPriceModalOpen, setIsMinPriceModalOpen] = useState<boolean>(false);

  // Maximum Purse Balance State
  const defaultMaxPurse = snapshot?.session.maxPursePerTeam || 1000000000;
  const [maxPurseInput, setMaxPurseInput] = useState<number>(defaultMaxPurse);
  const [applyPurseToAll, setApplyPurseToAll] = useState<boolean>(true);
  const [isApplyingPurse, setIsApplyingPurse] = useState<boolean>(false);
  const [isMaxPurseModalOpen, setIsMaxPurseModalOpen] = useState<boolean>(false);

  // Total Players Per Team State
  const defaultTotalPlayers = snapshot?.session.totalPlayersPerTeam || 11;
  const [totalPlayersInput, setTotalPlayersInput] = useState<number>(defaultTotalPlayers);
  const [applyPlayersToAll, setApplyPlayersToAll] = useState<boolean>(true);
  const [isApplyingTotalPlayers, setIsApplyingTotalPlayers] = useState<boolean>(false);
  const [isTotalPlayersModalOpen, setIsTotalPlayersModalOpen] = useState<boolean>(false);

  // Bid Increment Slabs State
  const [isSlabsModalOpen, setIsSlabsModalOpen] = useState<boolean>(false);
  const [slabsTargetTournamentId, setSlabsTargetTournamentId] = useState<string>('');
  const [draftBoundedSlabs, setDraftBoundedSlabs] = useState<Array<{ upTo: number; increment: number }>>([]);
  const [draftFinalIncrement, setDraftFinalIncrement] = useState<number>(50000);
  const [isSavingSlabs, setIsSavingSlabs] = useState<boolean>(false);
  const [slabsError, setSlabsError] = useState<string | null>(null);

  // Editing Teams & Players State
  const [isEditingTeams, setIsEditingTeams] = useState<boolean>(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);

  // Add New Team State
  const [isAddingTeam, setIsAddingTeam] = useState<boolean>(false);
  const [newTeamName, setNewTeamName] = useState<string>('');
  const [newTeamCode, setNewTeamCode] = useState<string>('');
  const [newTeamLogo, setNewTeamLogo] = useState<string>('');
  const [newTeamColor, setNewTeamColor] = useState<string>('#0284c7');
  const [newTeamPurse, setNewTeamPurse] = useState<number>(defaultMaxPurse);
  const [newTeamSlots, setNewTeamSlots] = useState<number>(defaultTotalPlayers);

  // Add New Player State
  const [isAddingPlayer, setIsAddingPlayer] = useState<boolean>(false);
  const [newPlayerName, setNewPlayerName] = useState<string>('');
  const [newPlayerRole, setNewPlayerRole] = useState<'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper'>('Batter');
  const [newPlayerBasePrice, setNewPlayerBasePrice] = useState<number>(20000000);
  const [newPlayerAvatarUrl, setNewPlayerAvatarUrl] = useState<string>('');
  const [newPlayerTournamentId, setNewPlayerTournamentId] = useState<string>('');
  const [newPlayerVillageName, setNewPlayerVillageName] = useState<string>('');
  const [newPlayerContactNumber, setNewPlayerContactNumber] = useState<string>('');
  const [newPlayerPlacement, setNewPlayerPlacement] = useState<'CONFIRMED' | 'AUTO'>('CONFIRMED');
  const [isCreatingPlayer, setIsCreatingPlayer] = useState<boolean>(false);
  const [createPlayerError, setCreatePlayerError] = useState<string | null>(null);
  const [isSavingPlayer, setIsSavingPlayer] = useState<boolean>(false);
  const [editPlayerError, setEditPlayerError] = useState<string | null>(null);

  // Player Catalogue Search & Filters
  const [playerSearchQuery, setPlayerSearchQuery] = useState<string>('');
  const [playerRoleFilter, setPlayerRoleFilter] = useState<string>('ALL');
  const [playerStatusFilter, setPlayerStatusFilter] = useState<'ALL' | 'UPCOMING' | 'SOLD' | 'UNSOLD'>('ALL');
  const [playerRegStatusFilter, setPlayerRegStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'WAITING'>('ALL');
  const [playerTournamentFilter, setPlayerTournamentFilter] = useState<string>('ALL');
  const [playerSortKey, setPlayerSortKey] = useState<'lot' | 'name' | 'role' | 'village' | 'status'>('lot');
  const [playerSortDir, setPlayerSortDir] = useState<'asc' | 'desc'>('asc');
  const [playerViewMode, setPlayerViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [copiedRegLink, setCopiedRegLink] = useState<boolean>(false);
  const [isTogglingRegistration, setIsTogglingRegistration] = useState<boolean>(false);
  const [isImportingCsv, setIsImportingCsv] = useState<boolean>(false);
  const [biddingTeamId, setBiddingTeamId] = useState<string | null>(null);
  const [viewingTeamId, setViewingTeamId] = useState<string | null>(null);
  const [isEditingLiveBid, setIsEditingLiveBid] = useState<boolean>(false);
  const [editBidAmountInput, setEditBidAmountInput] = useState<string>('');
  const [editBidTeamId, setEditBidTeamId] = useState<string>('');
  const [isSavingLiveBid, setIsSavingLiveBid] = useState<boolean>(false);
  const csvImportInputRef = useRef<HTMLInputElement>(null);
  const [storageMode, setStorageMode] = useState<'postgresql' | 'json-files' | null>(null);
  const hasSyncedTournamentFilterRef = useRef<boolean>(false);

  // Per-Tournament Limits Modal State
  const [isTournamentLimitsModalOpen, setIsTournamentLimitsModalOpen] = useState<boolean>(false);
  const [limitsTournamentId, setLimitsTournamentId] = useState<string>('');
  const [limitsMaxPlayers, setLimitsMaxPlayers] = useState<string>('');
  const [limitsLockInCount, setLimitsLockInCount] = useState<string>('');
  const [limitsWaitingListLimit, setLimitsWaitingListLimit] = useState<string>('');
  const [isSavingTournamentLimits, setIsSavingTournamentLimits] = useState<boolean>(false);

  useEffect(() => {
    const apiBase =
      window.location.port === '5173'
        ? `${window.location.protocol}//${window.location.hostname}:4000`
        : '';
    fetch(`${apiBase}/api/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.storage) setStorageMode(data.storage);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const activeId = snapshot?.session.activeTournamentId;
    if (activeId && !hasSyncedTournamentFilterRef.current) {
      hasSyncedTournamentFilterRef.current = true;
      setPlayerTournamentFilter(activeId);
    }
  }, [snapshot?.session.activeTournamentId]);

  const handleCopyRegistrationLink = () => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/#register` : 'http://localhost:4000/#register';
    navigator.clipboard.writeText(url);
    setCopiedRegLink(true);
    setTimeout(() => setCopiedRegLink(false), 2500);
  };

  // Edit Player Form
  const [playerName, setPlayerName] = useState<string>('');
  const [playerRole, setPlayerRole] = useState<string>('Batter');
  const [playerCountry, setPlayerCountry] = useState<string>('');
  const [playerVillageName, setPlayerVillageName] = useState<string>('');
  const [playerContactNumber, setPlayerContactNumber] = useState<string>('');
  const [playerAlternateNumber, setPlayerAlternateNumber] = useState<string>('');
  const [playerTournamentId, setPlayerTournamentId] = useState<string>('');
  const [playerAvatarUrl, setPlayerAvatarUrl] = useState<string>('');
  const [playerBasePrice, setPlayerBasePrice] = useState<number>(20000000);

  // Edit Teams Form
  const [teamsState, setTeamsState] = useState<{
    [id: string]: { name: string; code: string; logo: string; totalPurse: number; maxSlots: number };
  }>({});
  const [savedTeamId, setSavedTeamId] = useState<string | null>(null);

  const getApiBase = () =>
    window.location.port === '5173'
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : '';

  const getMasterAuthHeaders = (overrideToken?: string): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const tok = overrideToken || adminToken;
    if (tok) headers['x-admin-token'] = tok;
    return headers;
  };

  const loadAccessAccounts = async (overrideToken?: string) => {
    setIsLoadingAccounts(true);
    setAccessError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/accounts`, {
        headers: getMasterAuthHeaders(overrideToken),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAccessAccounts(data.accounts || []);
        setNeedsMasterReauth(false);
      } else {
        if (res.status === 401 || res.status === 403) {
          setNeedsMasterReauth(true);
        }
        setAccessError(data.message || 'Unable to load access accounts. Please re-verify Master Passcode.');
      }
    } catch {
      setAccessError('Failed to connect to server while loading access accounts.');
    } finally {
      setIsLoadingAccounts(false);
    }
  };

  const openAccessControlModal = () => {
    setIsAccessModalOpen(true);
    setAccessError(null);
    setNeedsMasterReauth(!adminToken);
    setInlineMasterPasscode('');
    setResettingPasswordId(null);
    setResetPasswordValue('');
    loadAccessAccounts();
  };

  const handleInlineMasterVerify = async () => {
    if (!inlineMasterPasscode.trim()) {
      setAccessError('Please enter your Master Passcode.');
      return;
    }
    setIsVerifyingInlineMaster(true);
    setAccessError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: inlineMasterPasscode.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setAdminAuth({
          authenticated: true,
          role: data.role || 'MASTER_ADMIN',
          email: data.email || null,
          token: data.token,
        });
        setPasscode(inlineMasterPasscode.trim());
        setNeedsMasterReauth(false);
        setInlineMasterPasscode('');
        await loadAccessAccounts(data.token);
        showFeedback('Master session verified. You can now save email accounts.');
      } else {
        setAccessError(data.message || 'Invalid Master Passcode.');
      }
    } catch {
      setAccessError('Unable to verify Master Passcode.');
    } finally {
      setIsVerifyingInlineMaster(false);
    }
  };

  const handleGrantEmailAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccessError(null);
    setIsSavingAccount(true);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/accounts`, {
        method: 'POST',
        headers: getMasterAuthHeaders(),
        body: JSON.stringify({
          email: accessFormEmail.trim(),
          name: accessFormName.trim() || undefined,
          role: accessFormRole,
          password: accessFormPassword,
          masterPasscode: (passcode || inlineMasterPasscode).trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 401 || res.status === 403) {
          setNeedsMasterReauth(true);
        }
        setAccessError(data.message || 'Failed to save email access.');
        return;
      }
      setNeedsMasterReauth(false);
      setAccessAccounts(data.accounts || []);
      setAccessFormEmail('');
      setAccessFormName('');
      setAccessFormPassword('');
      showFeedback(data.message);
    } catch {
      setAccessError('Failed to save account.');
    } finally {
      setIsSavingAccount(false);
    }
  };

  const handleUpdateAccount = async (
    accountId: string,
    updates: { isActive?: boolean; role?: AccessRole; password?: string }
  ) => {
    setAccessError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/accounts/${encodeURIComponent(accountId)}`, {
        method: 'PATCH',
        headers: getMasterAuthHeaders(),
        body: JSON.stringify({
          ...updates,
          masterPasscode: passcode.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAccessError(data.message || 'Failed to update account.');
        return;
      }
      setAccessAccounts(data.accounts || []);
      if (updates.password) {
        setResettingPasswordId(null);
        setResetPasswordValue('');
      }
      showFeedback(data.message);
    } catch {
      setAccessError('Failed to update account.');
    }
  };

  const handleDeleteAccessAccount = async (acc: PublicAccessAccount) => {
    if (!window.confirm(`Remove organizer access for ${acc.email}?`)) return;
    setAccessError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/admin/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'DELETE',
        headers: getMasterAuthHeaders(),
        body: JSON.stringify({ masterPasscode: passcode.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAccessError(data.message || 'Failed to delete account.');
        return;
      }
      setAccessAccounts(data.accounts || []);
      showFeedback(data.message);
    } catch {
      setAccessError('Failed to delete account.');
    }
  };

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loginMethod === 'passcode' && !passcode.trim()) {
      setAuthError('Please enter the authorized master key.');
      return;
    }
    if (loginMethod === 'email' && (!loginEmail.trim() || !loginPassword)) {
      setAuthError('Please enter both your email ID and password.');
      return;
    }

    setIsVerifyingAuth(true);
    setAuthError(null);

    try {
      const payload =
        loginMethod === 'email'
          ? { email: loginEmail.trim(), password: loginPassword }
          : { passcode: passcode.trim() };

      const response = await fetch(`${getApiBase()}/api/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setAdminAuth({
          authenticated: true,
          role: data.role || 'MASTER_ADMIN',
          email: data.email || null,
          token: data.token || null,
        });
        setIsAuthenticated(true);
        setAuthError(null);
      } else {
        setAuthError(
          data.message ||
            (loginMethod === 'email'
              ? 'Invalid email ID or password.'
              : 'Invalid Auctioneer Passcode. Please enter the authorized master key.')
        );
      }
    } catch {
      setAuthError('Unable to verify login credentials. Please check server connection and try again.');
    } finally {
      setIsVerifyingAuth(false);
    }
  };

  const handleLogout = () => {
    setAdminAuth({ authenticated: false });
    setIsAuthenticated(false);
    setPasscode('');
    setLoginPassword('');
  };

  const rawPlayersQueue = snapshot?.playersQueue;

  // Filtered & sorted players catalogue (must stay above early returns so hook order never changes)
  const filteredPlayers = useMemo(() => {
    const queue = rawPlayersQueue || [];
    return queue.filter((p) => {
      if (playerSearchQuery.trim()) {
        const q = playerSearchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchCountry = p.country.toLowerCase().includes(q);
        const matchVillage = (p.villageName || p.city || '').toLowerCase().includes(q);
        const matchRole = p.role.toLowerCase().includes(q);
        const matchPhone =
          (p.contactNumber || '').toLowerCase().includes(q) ||
          (p.alternateNumber || '').toLowerCase().includes(q);
        if (!matchName && !matchCountry && !matchVillage && !matchRole && !matchPhone) return false;
      }
      if (playerRoleFilter !== 'ALL' && p.role !== playerRoleFilter) {
        return false;
      }
      if (playerStatusFilter !== 'ALL') {
        if (playerStatusFilter === 'UPCOMING' && p.status !== 'UPCOMING') return false;
        if (playerStatusFilter === 'SOLD' && p.status !== 'SOLD') return false;
        if (playerStatusFilter === 'UNSOLD' && p.status !== 'UNSOLD') return false;
      }
      if (playerTournamentFilter !== 'ALL') {
        if (p.tournamentId !== playerTournamentFilter) return false;
      }
      if (playerRegStatusFilter !== 'ALL') {
        const regStatus = p.registrationStatus || 'CONFIRMED';
        if (regStatus !== playerRegStatusFilter) return false;
      }
      return true;
    });
  }, [
    rawPlayersQueue,
    playerSearchQuery,
    playerRoleFilter,
    playerStatusFilter,
    playerTournamentFilter,
    playerRegStatusFilter,
  ]);

  const sortedPlayers = useMemo(() => {
    return [...filteredPlayers].sort((a, b) => {
      const dir = playerSortDir === 'asc' ? 1 : -1;
      let cmp = 0;
      if (playerSortKey === 'lot') {
        cmp = a.orderIndex - b.orderIndex;
      } else if (playerSortKey === 'name') {
        cmp = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
      } else if (playerSortKey === 'role') {
        cmp = (a.role || '').localeCompare(b.role || '', undefined, { sensitivity: 'base' });
      } else if (playerSortKey === 'village') {
        const va = (a.villageName || a.city || a.country || '').trim();
        const vb = (b.villageName || b.city || b.country || '').trim();
        cmp = va.localeCompare(vb, undefined, { sensitivity: 'base' });
      } else if (playerSortKey === 'status') {
        const statusRank = (p: Player) => {
          if ((p.registrationStatus || 'CONFIRMED') === 'WAITING') return `2-WAITING`;
          if (p.status === 'SOLD') return `1-SOLD-${String(p.soldPrice || 0).padStart(12, '0')}`;
          if (p.status === 'UNSOLD') return `3-UNSOLD`;
          return `0-CONFIRMED`;
        };
        cmp = statusRank(a).localeCompare(statusRank(b));
      }
      if (cmp !== 0) return cmp * dir;
      return (a.orderIndex - b.orderIndex) * dir;
    });
  }, [filteredPlayers, playerSortKey, playerSortDir]);

  const queuePlayers = useMemo(
    () => sortedPlayers.filter((p) => p.status !== 'SOLD' && p.status !== 'UNSOLD'),
    [sortedPlayers]
  );

  const soldPlayers = useMemo(
    () => sortedPlayers.filter((p) => p.status === 'SOLD'),
    [sortedPlayers]
  );

  const unsoldPlayers = useMemo(
    () => sortedPlayers.filter((p) => p.status === 'UNSOLD'),
    [sortedPlayers]
  );

  // Compute waitlist position across all tournaments for badges
  const waitlistPositionById = useMemo(() => {
    const queue = rawPlayersQueue || [];
    const map = new Map<string, number>();
    tournaments.forEach((t) => {
      const tStats = getTournamentCapacityStats(queue, t);
      tStats.waitlistPositionMap.forEach((pos, id) => map.set(id, pos));
    });
    return map;
  }, [tournaments, rawPlayersQueue]);

  const selectedTournamentObj = useMemo(
    () => (playerTournamentFilter !== 'ALL' ? tournaments.find((t) => t.id === playerTournamentFilter) || null : null),
    [playerTournamentFilter, tournaments]
  );

  const selectedTournamentStats = useMemo(
    () =>
      selectedTournamentObj && rawPlayersQueue
        ? getTournamentCapacityStats(rawPlayersQueue, selectedTournamentObj)
        : null,
    [rawPlayersQueue, selectedTournamentObj]
  );

  if (!snapshot) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center text-slate-400">
          <Clock className="w-8 h-8 animate-spin mx-auto mb-2 text-amber-400" />
          <p>Connecting to Real-Time Auction Engine...</p>
        </div>
      </div>
    );
  }

  // Secure Authentication Gate Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md p-8 rounded-3xl bg-slate-900/90 border border-amber-500/30 shadow-2xl backdrop-blur-xl relative overflow-hidden">
          {/* Ambient Gold Glow */}
          <div className="absolute -right-20 -top-20 w-60 h-60 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

          <div className="text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto mb-3 shadow-lg">
              <Lock className="w-7 h-7" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-1">
              SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
            </p>
            <h2 className="font-display font-black text-2xl text-white tracking-wide">
              RAJHANS CUP 2027 — ORGANIZER CONSOLE
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Sign in with the Master Passcode or an authorized Master Admin / Manager Email ID.
            </p>
          </div>

          {/* Login Method Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-800/80 border border-slate-700 mb-4">
            <button
              type="button"
              onClick={() => {
                setLoginMethod('passcode');
                setAuthError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                loginMethod === 'passcode'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Master Passcode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMethod('email');
                setAuthError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                loginMethod === 'email'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email Sign-In</span>
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {loginMethod === 'passcode' ? (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Master Auctioneer Key / PIN
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      setAuthError(null);
                    }}
                    placeholder="Enter Master Passcode..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition-all font-mono"
                    autoFocus
                  />
                  <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Authorized Email ID
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => {
                        setLoginEmail(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="name@example.com"
                      className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition-all"
                      autoFocus
                    />
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="Enter account password..."
                      className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition-all"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/80 text-rose-300 text-xs font-medium">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifyingAuth}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-black text-sm uppercase tracking-wider transition-all shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Gavel className="w-4 h-4 fill-slate-950" />
              <span>{isVerifyingAuth ? 'Verifying...' : 'Verify & Access Console'}</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-center gap-2 text-xs">
            <a
              href="#register"
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold transition"
            >
              Player Registration
            </a>
            <a
              href="#cricket-tournament"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-semibold transition"
            >
              Tournament Schedule &amp; Stats
            </a>
          </div>
        </div>
      </div>
    );
  }

  const { session, currentPlayer, currentHighBid, nextMinimumBid, nextIncrement, bidHistory, playersQueue, teams } = snapshot;
  const highBidderTeam = teams.find((t) => t.id === currentPlayer?.currentHighBidderId) || null;

  const activeAuctionTournamentId =
    session.activeTournamentId || tournaments[0]?.id || 'rajhans-cup-2027-male';
  const activeAuctionTournament =
    tournaments.find((t) => t.id === activeAuctionTournamentId) || null;
  const activeConfig = session.tournamentConfigs?.[activeAuctionTournamentId];
  const activeMinBasePrice = activeConfig?.minBasePrice ?? session.minBasePrice ?? 20000000;
  const activeMaxPurse = activeConfig?.maxPursePerTeam ?? session.maxPursePerTeam ?? 1000000000;
  const activeTotalPlayers = activeConfig?.totalPlayersPerTeam ?? session.totalPlayersPerTeam ?? 11;
  const defaultSlabsFallback: BidIncrementSlab[] = [
    { upTo: 100000, increment: 10000 },
    { upTo: 500000, increment: 50000 },
    { upTo: 1000000, increment: 100000 },
    { upTo: 10000000, increment: 1000000 },
    { upTo: 50000000, increment: 2500000 },
    { upTo: 100000000, increment: 5000000 },
    { upTo: null, increment: 10000000 },
  ];
  const activeIncrementSlabs: BidIncrementSlab[] =
    activeConfig?.incrementSlabs && activeConfig.incrementSlabs.length > 0
      ? activeConfig.incrementSlabs
      : defaultSlabsFallback;
  const activeTournamentTeams = teams.filter(
    (t) => !t.tournamentId || t.tournamentId === activeAuctionTournamentId
  );
  const activeTournamentPlayers = playersQueue.filter(
    (p) => p.tournamentId === activeAuctionTournamentId
  );

  const showFeedback = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 3500);
  };

  const handleSwitchAuctionTournament = async (tournamentId: string) => {
    const res = await setActiveTournament(tournamentId);
    setPlayerTournamentFilter(tournamentId);
    showFeedback(res.message);
  };

  const handleSelectPlayer = async (playerId: string) => {
    const res = await selectPlayer(playerId);
    showFeedback(res.message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceTeamBid = async (team: Team) => {
    if (!currentPlayer) return;
    setBiddingTeamId(team.id);
    try {
      const res = await placeBid(currentPlayer.id, team.id, nextMinimumBid);
      if (!res.success) {
        showFeedback(res.reason || 'Bid rejected by rules engine.');
      }
    } finally {
      setBiddingTeamId(null);
    }
  };

  const handleStartBidding = async () => {
    const res = await startBidding();
    showFeedback(res.message);
  };

  const handleHammerStrike = async (action: 'GOING_1' | 'GOING_2' | 'SOLD' | 'UNSOLD') => {
    const res = await hammerStrike(action);
    showFeedback(res.message);
  };

  const handleTogglePause = async () => {
    await togglePause();
    showFeedback(session.isPaused ? 'Auction Resumed' : 'Auction Paused');
  };

  const openEditTeamsModal = () => {
    const initial: { [id: string]: { name: string; code: string; logo: string; totalPurse: number; maxSlots: number } } = {};
    teams.forEach((t) => {
      initial[t.id] = { name: t.name, code: t.code, logo: t.logo || '', totalPurse: t.totalPurse, maxSlots: t.maxSlots };
    });
    setTeamsState(initial);
    setIsEditingTeams(true);
  };

  const handleSaveTeam = async (teamId: string) => {
    const data = teamsState[teamId];
    if (!data || !data.name.trim()) return;
    const res = await updateTeam(teamId, {
      name: data.name,
      code: data.code,
      logo: data.logo,
      totalPurse: data.totalPurse,
      maxSlots: data.maxSlots,
    });
    setSavedTeamId(teamId);
    showFeedback(res.message);
    setTimeout(() => setSavedTeamId(null), 2500);
  };

  const handleFileUpload = (teamId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setTeamsState((prev) => ({
          ...prev,
          [teamId]: { ...prev[teamId], logo: base64 },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteTeam = async (teamId: string, teamName: string) => {
    if (activeTournamentTeams.length <= 1) {
      alert('Cannot delete the only remaining franchise team in this tournament. At least 1 team must exist.');
      return;
    }
    if (
      window.confirm(
        `Are you sure you want to delete "${teamName}"? Any players acquired by this franchise will be released back to the auction pool.`
      )
    ) {
      const res = await deleteTeam(teamId);
      if (res.success) {
        setTeamsState((prev) => {
          const copy = { ...prev };
          delete copy[teamId];
          return copy;
        });
        showFeedback(`🗑️ ${teamName} deleted successfully.`);
      } else {
        alert(res.message || 'Failed to delete team');
      }
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) {
      showFeedback('Please enter a franchise name');
      return;
    }

    const payload = {
      name: newTeamName.trim(),
      code: newTeamCode.trim().toUpperCase() || undefined,
      logo: newTeamLogo.trim() || undefined,
      primaryColor: newTeamColor,
      totalPurse: Number(newTeamPurse) || undefined,
      maxSlots: Number(newTeamSlots) || undefined,
      tournamentId: activeAuctionTournamentId,
    };

    const res = await addNewTeam(payload);
    if (res.success) {
      showFeedback(res.message);
      setIsAddingTeam(false);
      resetNewTeamForm();
    } else {
      alert(res.message || 'Failed to add team');
    }
  };

  const handleNewTeamLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setNewTeamLogo(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetNewTeamForm = () => {
    setNewTeamName('');
    setNewTeamCode('');
    setNewTeamLogo('');
    setNewTeamColor('#0284c7');
    setNewTeamPurse(activeMaxPurse);
    setNewTeamSlots(activeTotalPlayers);
  };

  const openEditPlayerModal = (p: Player) => {
    setEditingPlayer(p);
    setEditPlayerError(null);
    setPlayerName(p.name);
    setPlayerRole(p.role);
    setPlayerCountry(p.country);
    setPlayerVillageName(p.villageName || p.city || '');
    setPlayerContactNumber(p.contactNumber || '');
    setPlayerAlternateNumber(p.alternateNumber || '');
    setPlayerTournamentId(p.tournamentId || '');
    setPlayerAvatarUrl(p.avatarUrl || '');
    setPlayerBasePrice(p.basePrice);
  };

  const handleEditPlayerPhotoUpload = async (file: File) => {
    try {
      const compressed = await compressImageFile(file, 480, 0.82);
      setPlayerAvatarUrl(compressed);
    } catch {
      showFeedback('Failed to read selected photo');
    }
  };

  const handleSavePlayer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingPlayer) return;
    if (!playerName.trim()) {
      setEditPlayerError('Player name is required.');
      return;
    }
    const cleanContact = playerContactNumber.replace(/\D/g, '').trim();
    if (cleanContact && !/^\d{10}$/.test(cleanContact)) {
      setEditPlayerError('Contact Number must be exactly 10 digits.');
      return;
    }
    const cleanAlternate = playerAlternateNumber.replace(/\D/g, '').trim();
    if (cleanAlternate && !/^\d{10}$/.test(cleanAlternate)) {
      setEditPlayerError('Alternate Number must be exactly 10 digits.');
      return;
    }
    setEditPlayerError(null);
    setIsSavingPlayer(true);
    try {
      const selectedTourn = tournaments.find((t) => t.id === playerTournamentId);
      const res = await updatePlayer(editingPlayer.id, {
        name: playerName.trim(),
        role: playerRole,
        country: playerCountry.trim(),
        villageName: playerVillageName.trim(),
        contactNumber: cleanContact,
        alternateNumber: cleanAlternate,
        tournamentId: playerTournamentId,
        tournamentName: selectedTourn?.name ? formatTournamentName(selectedTourn.name) : '',
        avatarUrl: playerAvatarUrl.trim() || undefined,
        basePrice: Number(playerBasePrice),
      });
      if (res.success) {
        showFeedback(res.message);
        setEditingPlayer(null);
      } else {
        setEditPlayerError(res.message || 'Failed to save player details. Please try again.');
      }
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleDeletePlayer = async (id: string, name: string) => {
    if (window.confirm(`Remove "${name}" from the tournament pool? If Confirmed, #1 in Waiting List will automatically move into the Confirmed list.`)) {
      const res = await deletePlayer(id);
      if (res.success) {
        if (editingPlayer?.id === id) {
          setEditingPlayer(null);
        }
        showFeedback(res.message || `🗑️ ${name} deleted successfully.`);
      } else {
        alert(res.message || 'Failed to delete player');
      }
    }
  };

  const handlePromotePlayer = async (id: string) => {
    const res = await promotePlayer(id);
    if (res.success) {
      showFeedback(res.message);
    } else {
      alert(res.message || 'Failed to promote player');
    }
  };

  const handleRequeuePlayer = async (id: string, name: string) => {
    if (
      window.confirm(
        `Revert "${name}" back to In Queue and refund the team's spent purse & squad slot? (The player stays in your pool.)`
      )
    ) {
      const res = await requeuePlayer(id);
      if (res.success) {
        showFeedback(res.message);
      } else {
        alert(res.message || 'Failed to revert player.');
      }
    }
  };

  const handleResetSalesOnly = async () => {
    const tLabel = activeAuctionTournament ? formatTournamentName(activeAuctionTournament.name) : 'this tournament';
    if (
      window.confirm(
        `Clear dummy/test auction sales (SOLD / UNSOLD / ON BLOCK) for ${tLabel} and refund its team budgets back to 0? All players, photos, team names, and the other tournament stay 100% safe.`
      )
    ) {
      const res = await resetAuctionSalesOnly(activeAuctionTournamentId);
      if (res.success) {
        showFeedback(res.message);
      } else {
        alert(res.message || 'Failed to reset auction sales.');
      }
    }
  };

  const openTournamentLimitsModal = (preferredTournamentId?: string) => {
    const target =
      tournaments.find((t) => t.id === preferredTournamentId) ||
      (playerTournamentFilter !== 'ALL' ? tournaments.find((t) => t.id === playerTournamentFilter) : undefined) ||
      tournaments[0];
    if (!target) return;
    setLimitsTournamentId(target.id);
    setLimitsMaxPlayers(target.maxPlayers ? String(target.maxPlayers) : '');
    setLimitsLockInCount(target.lockInCount ? String(target.lockInCount) : '');
    setLimitsWaitingListLimit(target.waitingListLimit ? String(target.waitingListLimit) : '');
    setIsTournamentLimitsModalOpen(true);
  };

  const handleSelectLimitsTournament = (id: string) => {
    setLimitsTournamentId(id);
    const t = tournaments.find((x) => x.id === id);
    setLimitsMaxPlayers(t?.maxPlayers ? String(t.maxPlayers) : '');
    setLimitsLockInCount(t?.lockInCount ? String(t.lockInCount) : '');
    setLimitsWaitingListLimit(t?.waitingListLimit ? String(t.waitingListLimit) : '');
  };

  const handleSaveTournamentLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitsTournamentId) return;
    setIsSavingTournamentLimits(true);
    const parseInput = (raw: string): number | null => {
      const n = Number(raw);
      return raw.trim() && Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    };
    const res = await updateTournamentLimits(limitsTournamentId, {
      maxPlayers: parseInput(limitsMaxPlayers),
      lockInCount: parseInput(limitsLockInCount),
      waitingListLimit: parseInput(limitsWaitingListLimit),
    });
    setIsSavingTournamentLimits(false);
    if (res.success) {
      setIsTournamentLimitsModalOpen(false);
      showFeedback(
        res.promotedCount
          ? `Tournament limits saved & promoted ${res.promotedCount} waiting-list player(s) to Confirmed!`
          : 'Tournament limits updated!'
      );
    } else {
      showFeedback('Failed to update tournament limits.');
    }
  };

  const handleClearAllPlayers = async () => {
    if (playersQueue.length === 0) return;
    if (
      window.confirm(
        `Are you sure you want to clear all ${playersQueue.length} players from the auction pool? Any acquired players will also be refunded to team purses.`
      )
    ) {
      const res = await clearAllPlayers();
      if (res.success) {
        setEditingPlayer(null);
        showFeedback(`🗑️ Cleared all players (${res.removedCount ?? playersQueue.length} removed).`);
      } else {
        alert(res.message || 'Failed to clear players');
      }
    }
  };

  const handlePlayerPhotoUpload = async (file: File) => {
    try {
      const compressed = await compressImageFile(file, 480, 0.82);
      setNewPlayerAvatarUrl(compressed);
    } catch {
      showFeedback('Failed to read selected photo');
    }
  };

  const resetNewPlayerForm = () => {
    setNewPlayerName('');
    setNewPlayerRole('Batter');
    setNewPlayerBasePrice(activeMinBasePrice);
    setNewPlayerAvatarUrl('');
    setNewPlayerTournamentId(playerTournamentFilter !== 'ALL' ? playerTournamentFilter : activeAuctionTournamentId);
    setNewPlayerVillageName('');
    setNewPlayerContactNumber('');
    setNewPlayerPlacement('CONFIRMED');
    setCreatePlayerError(null);
  };

  const handleApplyCommonBasePrice = async (amount: number, applyToAll: boolean = true) => {
    setIsApplyingBasePrice(true);
    const res = await setCommonMinBasePrice(amount, applyToAll, activeAuctionTournamentId);
    setIsApplyingBasePrice(false);
    showFeedback(res.message);
    setIsMinPriceModalOpen(false);
  };

  const handleApplyMaxPurse = async (amount: number, applyToAll: boolean = true) => {
    setIsApplyingPurse(true);
    const res = await setMaxPursePerTeam(amount, applyToAll, activeAuctionTournamentId);
    setIsApplyingPurse(false);
    showFeedback(res.message);
    setIsMaxPurseModalOpen(false);
  };

  const handleApplyTotalPlayers = async (slots: number, applyToAll: boolean = true) => {
    setIsApplyingTotalPlayers(true);
    const res = await setTotalPlayersPerTeam(slots, applyToAll, activeAuctionTournamentId);
    setIsApplyingTotalPlayers(false);
    showFeedback(res.message);
    setIsTotalPlayersModalOpen(false);
  };

  const loadSlabsIntoDraft = (tid: string) => {
    const cfg = snapshot?.session.tournamentConfigs?.[tid];
    const sourceSlabs =
      cfg?.incrementSlabs && cfg.incrementSlabs.length > 0
        ? cfg.incrementSlabs
        : defaultSlabsFallback;
    const bounded = sourceSlabs
      .filter((s) => s.upTo !== null && s.upTo !== undefined && Number(s.upTo) > 0)
      .map((s) => ({ upTo: Number(s.upTo), increment: Number(s.increment) }))
      .sort((a, b) => a.upTo - b.upTo);
    const unlimited = sourceSlabs.find((s) => s.upTo === null || s.upTo === undefined);
    setDraftBoundedSlabs(bounded);
    setDraftFinalIncrement(unlimited ? Number(unlimited.increment) : bounded[bounded.length - 1]?.increment || 50000);
    setSlabsError(null);
  };

  const openSlabsModal = (preferredTournamentId?: string) => {
    const tid = preferredTournamentId || activeAuctionTournamentId;
    setSlabsTargetTournamentId(tid);
    loadSlabsIntoDraft(tid);
    setIsSlabsModalOpen(true);
  };

  const handleApplySlabPreset = async (slabs: BidIncrementSlab[], tournamentId: string = activeAuctionTournamentId) => {
    setIsSavingSlabs(true);
    const res = await setIncrementSlabs(slabs, tournamentId);
    setIsSavingSlabs(false);
    showFeedback(res.message);
  };

  const handleSaveIncrementSlabs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSlabsError(null);

    let prevBound = 0;
    for (let i = 0; i < draftBoundedSlabs.length; i++) {
      const row = draftBoundedSlabs[i];
      if (!row.upTo || row.upTo <= 0) {
        setSlabsError(`Row ${i + 1}: Upper threshold ("Up To") must be greater than ₹0.`);
        return;
      }
      if (row.upTo <= prevBound) {
        setSlabsError(`Row ${i + 1}: Upper threshold (${formatCurrency(row.upTo)}) must be higher than previous threshold (${formatCurrency(prevBound)}).`);
        return;
      }
      if (!row.increment || row.increment <= 0) {
        setSlabsError(`Row ${i + 1}: Bid increment must be greater than ₹0.`);
        return;
      }
      prevBound = row.upTo;
    }

    if (!draftFinalIncrement || draftFinalIncrement <= 0) {
      setSlabsError('Final catch-all bid increment must be greater than ₹0.');
      return;
    }

    const payload: BidIncrementSlab[] = [
      ...draftBoundedSlabs.map((r) => ({ upTo: Math.round(Number(r.upTo)), increment: Math.round(Number(r.increment)) })),
      { upTo: null, increment: Math.round(Number(draftFinalIncrement)) },
    ];

    setIsSavingSlabs(true);
    const res = await setIncrementSlabs(payload, slabsTargetTournamentId || activeAuctionTournamentId);
    setIsSavingSlabs(false);
    if (!res.success) {
      setSlabsError(res.message || 'Failed to save increment slabs.');
      return;
    }
    showFeedback(res.message);
    setIsSlabsModalOpen(false);
  };

  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) {
      setCreatePlayerError('Please enter a player name.');
      return;
    }

    setCreatePlayerError(null);
    setIsCreatingPlayer(true);
    try {
      const selectedTourn = tournaments.find((t) => t.id === newPlayerTournamentId);
      const payload = {
        name: newPlayerName.trim().toUpperCase(),
        role: newPlayerRole,
        basePrice: Number(newPlayerBasePrice),
        avatarUrl: newPlayerAvatarUrl.trim() || undefined,
        tournamentId: selectedTourn?.id || undefined,
        tournamentName: selectedTourn?.name ? formatTournamentName(selectedTourn.name) : undefined,
        villageName: newPlayerVillageName.trim() || undefined,
        city: newPlayerVillageName.trim() || undefined,
        contactNumber: newPlayerContactNumber.trim() || undefined,
        source: 'admin' as const,
        registrationStatus: newPlayerPlacement === 'CONFIRMED' ? ('CONFIRMED' as const) : undefined,
      };

      const res = await addNewPlayer(payload);
      if (res.success) {
        showFeedback(res.message);
        setIsAddingPlayer(false);
        resetNewPlayerForm();
      } else {
        setCreatePlayerError(res.message || 'Failed to add player. Please try again.');
      }
    } finally {
      setIsCreatingPlayer(false);
    }
  };

  const handleSortPlayers = (key: 'lot' | 'name' | 'role' | 'village' | 'status') => {
    if (playerSortKey === key) {
      setPlayerSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setPlayerSortKey(key);
      setPlayerSortDir('asc');
    }
  };

  const renderSortIcon = (key: 'lot' | 'name' | 'role' | 'village' | 'status') => {
    if (playerSortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-500 group-hover:text-slate-300 shrink-0" />;
    }
    return playerSortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-400 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-400 shrink-0" />
    );
  };

  const renderPlayersTable = (rows: Player[], options?: { borderClass?: string }) => (
    <div className={`overflow-x-auto rounded-2xl border ${options?.borderClass || 'border-slate-800'}`}>
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-800 bg-slate-800/60 text-slate-400 uppercase font-bold text-[10px] tracking-wider select-none">
            {(
              [
                { key: 'lot', label: 'Lot', align: 'center' },
                { key: 'name', label: 'Player', align: 'left' },
                { key: 'role', label: 'Category', align: 'left' },
                { key: 'village', label: 'Village / Origin', align: 'left' },
                { key: 'status', label: 'Status / Price', align: 'left' },
              ] as const
            ).map((col) => (
              <th key={col.key} className={`py-3 px-3.5 ${col.align === 'center' ? 'text-center' : ''}`}>
                <button
                  type="button"
                  onClick={() => handleSortPlayers(col.key)}
                  className={`group inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-white transition-colors ${
                    col.align === 'center' ? 'justify-center' : ''
                  } ${playerSortKey === col.key ? 'text-amber-300' : 'text-slate-400'}`}
                  title={`Sort by ${col.label}`}
                >
                  <span>{col.label}</span>
                  {renderSortIcon(col.key)}
                </button>
              </th>
            ))}
            <th className="py-3 px-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {rows.map((p) => {
            const isCurrent = p.id === currentPlayer?.id;
            const isSold = p.status === 'SOLD';
            const isUnsold = p.status === 'UNSOLD';
            const regStatus = p.registrationStatus || 'CONFIRMED';
            const waitlistPos = waitlistPositionById.get(p.id);
            const winningTeam = teams.find((t) => t.id === p.winningTeamId);

            return (
              <tr
                key={p.id}
                className={`transition-colors ${
                  isCurrent
                    ? 'bg-amber-500/10'
                    : isSold
                    ? 'bg-slate-900/40 hover:bg-slate-800/30'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                <td className="py-2.5 px-3.5 text-center font-mono font-bold text-slate-400 text-xs">
                  #{p.orderIndex}
                </td>
                <td className="py-2.5 px-3.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={p.avatarUrl}
                      alt={p.name}
                      className="w-9 h-9 rounded-xl object-cover bg-slate-800 border border-slate-700 shrink-0"
                    />
                    <div>
                      <div className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.age && (
                          <span className="text-[10px] text-amber-300 font-mono">({p.age}y)</span>
                        )}
                        {p.isOverseas && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-400 border border-sky-500/30 text-[9px] font-black uppercase">
                            OS
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-2 text-[10px] text-slate-400">
                        {p.tournamentName && (
                          <span className="text-sky-300 font-bold">🏆 {formatTournamentName(p.tournamentName)}</span>
                        )}
                        {(p.villageName || p.city) && (
                          <span className="text-amber-300 font-semibold">📍 {p.villageName || p.city}</span>
                        )}
                        {p.contactNumber && (
                          <span className="text-emerald-400 font-mono font-semibold">
                            📞 {p.contactNumber}
                            {p.alternateNumber ? ` / ${p.alternateNumber}` : ''}
                          </span>
                        )}
                        <span>• {p.stats.battingStyle || p.stats.highlights || `${p.stats.matches} Matches`}</span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3.5 font-semibold text-slate-300">{p.role}</td>
                <td className="py-2.5 px-3.5 text-slate-300">{p.villageName || p.city || p.country}</td>
                <td className="py-2.5 px-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {regStatus === 'WAITING' ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black text-[10px] uppercase">
                        WAITLIST #{waitlistPos || '?'}
                      </span>
                    ) : isSold ? (
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black text-[10px] uppercase">
                          SOLD {formatCurrency(p.soldPrice || 0)}
                        </span>
                        {winningTeam && (
                          <span className="text-[10px] font-bold text-slate-300">
                            to {winningTeam.name} ({winningTeam.code})
                          </span>
                        )}
                      </div>
                    ) : isUnsold ? (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 font-black text-[10px] uppercase">
                        UNSOLD
                      </span>
                    ) : isCurrent ? (
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px] uppercase">
                        ON BLOCK
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold uppercase">
                        Confirmed
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3.5 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {regStatus === 'WAITING' && (
                      <button
                        type="button"
                        onClick={() => handlePromotePlayer(p.id)}
                        title="Promote to Confirmed list"
                        className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        <span>Promote</span>
                      </button>
                    )}
                    {(isSold || isUnsold || isCurrent) && (
                      <button
                        type="button"
                        onClick={() => handleRequeuePlayer(p.id, p.name)}
                        title={`Revert ${p.name} back to In Queue & refund team purse`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/40 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isUnsold ? 'Re-queue' : 'Undo Sale'}</span>
                      </button>
                    )}
                    {!isSold && (
                      <button
                        type="button"
                        onClick={() => handleSelectPlayer(p.id)}
                        disabled={isCurrent || regStatus !== 'CONFIRMED'}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-amber-500/30 text-[11px] font-bold transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        {isCurrent ? 'Active' : 'Place on Block'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditPlayerModal(p)}
                      title={`Edit ${p.name}`}
                      className="p-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-400 border border-slate-700 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlayer(p.id, p.name)}
                      title={`Delete ${p.name}`}
                      className="p-1 rounded-lg bg-slate-800 hover:bg-rose-500 hover:text-white text-slate-400 border border-slate-700 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const isRegistrationOpen = session.isRegistrationOpen !== false;

  const handleToggleRegistration = async () => {
    setIsTogglingRegistration(true);
    const res = await setRegistrationOpen(!isRegistrationOpen);
    setIsTogglingRegistration(false);
    showFeedback(res.message);
  };

  const handleImportCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImportingCsv(true);
    try {
      const text = await file.text();
      const parsedRows = parsePlayersCsvText(text);
      if (parsedRows.length === 0) {
        showFeedback('No valid player rows found in that CSV file.');
        return;
      }
      const res = await importPlayersCsv(parsedRows);
      showFeedback(res.message);
    } catch (err: any) {
      showFeedback(err?.message || 'Failed to read CSV file.');
    } finally {
      setIsImportingCsv(false);
    }
  };

  const isBiddingActive =
    session.status === 'BIDDING_ACTIVE' ||
    session.status === 'HAMMER_GOING_1' ||
    session.status === 'HAMMER_GOING_2' ||
    session.status === 'HAMMER_FINAL_CALL';

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 lg:px-8 py-6">
      {/* Console Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold">
            <Gavel className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display font-black text-xl text-white">
                AUCTIONEER COMMAND DESK
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  isMasterAdmin
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                }`}
              >
                {isMasterAdmin
                  ? adminEmail
                    ? `Master Admin • ${adminEmail}`
                    : 'Master Admin'
                  : `Manager Access • ${adminEmail || 'Manager'}`}
              </span>
            </div>
            <p className="text-xs text-amber-300 font-medium">
              {isMasterAdmin
                ? 'Official Master Gavel Controls, Access Control & Real-Time Roster Manager'
                : 'Manager Operations: Player & Waitlist Management, CSV Export & Live Bidding'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {actionFeedback && (
            <div className="px-3.5 py-1.5 rounded-xl bg-slate-900 border border-amber-400 text-amber-300 text-xs font-semibold animate-pulse flex items-center gap-1.5 shadow-lg">
              <Sparkles className="w-3.5 h-3.5" />
              {actionFeedback}
            </div>
          )}

          {/* Master Admin Rule & Registration Controls */}
          {isMasterAdmin && (
            <>
              {/* Common Minimum Base Price Config Button */}
              <button
                onClick={() => {
                  setCommonBasePriceInput(activeMinBasePrice);
                  setIsMinPriceModalOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 hover:text-white text-xs font-bold transition-all shadow-sm"
                title="Set Common Minimum Base Price for Active Tournament Players"
              >
                <Tag className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Min Base:</span>
                <span className="font-mono font-black text-white">
                  {formatCurrency(activeMinBasePrice)}
                </span>
              </button>

              {/* Maximum Purse Balance Config Button */}
              <button
                onClick={() => {
                  setMaxPurseInput(activeMaxPurse);
                  setIsMaxPurseModalOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 hover:text-white text-xs font-bold transition-all shadow-sm"
                title="Set Maximum Purse Balance Per Team for Active Tournament"
              >
                <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Max Purse:</span>
                <span className="font-mono font-black text-white">
                  {formatCurrency(activeMaxPurse)}
                </span>
              </button>

              {/* Total Players per Team Config Button */}
              <button
                onClick={() => {
                  setTotalPlayersInput(activeTotalPlayers);
                  setIsTotalPlayersModalOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 hover:text-white text-xs font-bold transition-all shadow-sm"
                title="Set Total Players / Squad Limit Per Team for Active Tournament"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Squad Cap:</span>
                <span className="font-mono font-black text-white">
                  {activeTotalPlayers}P
                </span>
              </button>

              {/* Bid Increment Slabs Config Button */}
              <button
                onClick={() => openSlabsModal(activeAuctionTournamentId)}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-purple-300 hover:text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                title="Configure Bid Increment Slab Rules for Active Tournament"
              >
                <Coins className="w-3.5 h-3.5 text-purple-400" />
                <span className="hidden sm:inline">Slabs:</span>
                <span className="font-mono font-black text-white">
                  +{formatCurrency(activeIncrementSlabs[0]?.increment || 10000)}
                </span>
              </button>

              {/* Registration ON/OFF Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={isRegistrationOpen}
                disabled={isTogglingRegistration}
                onClick={handleToggleRegistration}
                title={
                  isRegistrationOpen
                    ? 'Player Registration is ON — click to turn OFF (existing links stay unchanged)'
                    : 'Player Registration is OFF — click to turn ON using the exact same links'
                }
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-60 ${
                  isRegistrationOpen
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300'
                }`}
              >
                <Power className={`w-3.5 h-3.5 ${isRegistrationOpen ? 'text-emerald-400' : 'text-rose-400'}`} />
                <span>Registration</span>
                <span
                  className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                    isRegistrationOpen ? 'bg-emerald-500' : 'bg-rose-500/70'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                      isRegistrationOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span className="font-mono font-black text-[11px]">
                  {isRegistrationOpen ? 'ON' : 'OFF'}
                </span>
              </button>
            </>
          )}

          {/* Add New Player Button */}
          <button
            onClick={() => {
              resetNewPlayerForm();
              setIsAddingPlayer(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-md shadow-amber-500/20"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Add Player</span>
          </button>

          {/* Quick Edit Teams Button (Master Admin Only) */}
          {isMasterAdmin && (
            <button
              onClick={openEditTeamsModal}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 border border-blue-400/50 text-blue-300 hover:text-white text-xs font-bold transition-all shadow-sm"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Edit Teams</span>
            </button>
          )}

          {/* Master Admin Access Control Button */}
          {isMasterAdmin && (
            <button
              type="button"
              onClick={openAccessControlModal}
              title="Grant or manage Master Admin and Manager access by Email ID"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 hover:text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-indigo-300" />
              <span>Access Control</span>
            </button>
          )}

          {/* Safe Reset Sales Only (Master Admin Only) */}
          {isMasterAdmin && activeTournamentPlayers.some((p) => p.status !== 'UPCOMING') && (
            <button
              type="button"
              onClick={handleResetSalesOnly}
              title="Clear dummy SOLD/UNSOLD auction outcomes and refund team purses for the active tournament only"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-950/50 hover:bg-amber-900/70 border border-amber-500/40 text-amber-300 hover:text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Sales (Keep Players)</span>
            </button>
          )}


          <button
            onClick={handleLogout}
            title="Lock Console / Sign Out"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-300 text-xs font-bold transition-all shadow-sm"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Console</span>
          </button>
        </div>
      </div>

      {/* Tournament Auction Switcher Bar (Independent Male / Female Auctions) */}
      {tournaments.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-display font-black uppercase tracking-wider text-white">
                Active Auction Tournament
              </div>
              <div className="text-[11px] text-slate-400">
                Separate rules, franchises &amp; rosters for each division
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tournaments.map((t) => {
              const isSelected = t.id === activeAuctionTournamentId;
              const tTeamsCount = teams.filter((tm) => tm.tournamentId === t.id).length;
              const tPlayersCount = playersQueue.filter((p) => p.tournamentId === t.id).length;
              const isFemale = t.id.toLowerCase().includes('female') || t.name.toLowerCase().includes('female');
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSwitchAuctionTournament(t.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-display font-black transition-all cursor-pointer ${
                    isSelected
                      ? isFemale
                        ? 'bg-pink-500/20 border-pink-400 text-pink-200 shadow-md shadow-pink-500/15'
                        : 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-md shadow-amber-500/15'
                      : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSelected ? (isFemale ? 'bg-pink-400' : 'bg-amber-400') : 'bg-slate-600'
                    }`}
                  />
                  <span>{formatTournamentName(t.name)}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/60 text-[10px] font-mono text-slate-300">
                    {tTeamsCount}T • {tPlayersCount}P
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tournament Control Banners: Minimum Base Price, Maximum Purse, Squad Cap & Bid Increment Slabs (Master Admin Only) */}
      {isMasterAdmin && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Banner 1: Tournament Common Minimum Base Price */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/20 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm text-white">
                  Minimum Base Price
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-mono font-black">
                  {formatCurrency(activeMinBasePrice)}
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  Floor
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Reserve floor for {activeAuctionTournament ? formatTournamentName(activeAuctionTournament.name) : 'active tournament'}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
              {[
                { label: '₹20 L', val: 2000000 },
                { label: '₹50 L', val: 5000000 },
                { label: '₹1.0 Cr', val: 10000000 },
                { label: '₹1.5 Cr', val: 15000000 },
                { label: '₹2.0 Cr', val: 20000000 },
              ].map((p) => {
                const isActive = activeMinBasePrice === p.val;
                return (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => handleApplyCommonBasePrice(p.val, true)}
                    disabled={isApplyingBasePrice}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                      isActive
                        ? 'bg-amber-400 text-slate-950 font-black shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/80'
                    }`}
                    title={`Set Common Base Price to ${p.label} for this tournament`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setCommonBasePriceInput(activeMinBasePrice);
                setIsMinPriceModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>Custom...</span>
            </button>
          </div>
        </div>

        {/* Banner 2: Tournament Maximum Purse Balance per Team */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 border border-emerald-500/20 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm text-white">
                  Max Purse Balance
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-black">
                  {formatCurrency(activeMaxPurse)}
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  Per Team Cap
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Max purse per team in {activeAuctionTournament ? formatTournamentName(activeAuctionTournament.name) : 'active tournament'}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
              {[
                { label: '₹80 Cr', val: 800000000 },
                { label: '₹90 Cr', val: 900000000 },
                { label: '₹100 Cr', val: 1000000000 },
                { label: '₹110 Cr', val: 1100000000 },
                { label: '₹120 Cr', val: 1200000000 },
              ].map((p) => {
                const isActive = activeMaxPurse === p.val;
                return (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => handleApplyMaxPurse(p.val, true)}
                    disabled={isApplyingPurse}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                      isActive
                        ? 'bg-emerald-400 text-slate-950 font-black shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/80'
                    }`}
                    title={`Set Max Purse to ${p.label} for teams in this tournament`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setMaxPurseInput(activeMaxPurse);
                setIsMaxPurseModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
            >
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Custom...</span>
            </button>
          </div>
        </div>

        {/* Banner 3: Tournament Total Players per Team */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950/30 border border-sky-500/20 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm text-white">
                  Total Squad Slots
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/40 text-xs font-mono font-black">
                  {activeTotalPlayers} Players
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  Roster Cap
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Max roster size for {activeAuctionTournament ? formatTournamentName(activeAuctionTournament.name) : 'active tournament'}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
              {[
                { label: '11', val: 11 },
                { label: '15', val: 15 },
                { label: '18', val: 18 },
                { label: '20', val: 20 },
                { label: '25', val: 25 },
              ].map((p) => {
                const isActive = activeTotalPlayers === p.val;
                return (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => handleApplyTotalPlayers(p.val, true)}
                    disabled={isApplyingTotalPlayers}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                      isActive
                        ? 'bg-sky-400 text-slate-950 font-black shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/80'
                    }`}
                    title={`Set Total Players to ${p.label} for teams in this tournament`}
                  >
                    {p.label}P
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setTotalPlayersInput(activeTotalPlayers);
                setIsTotalPlayersModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span>Custom...</span>
            </button>
          </div>
        </div>

        {/* Banner 4: Per-Tournament Bid Increment Slabs */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-purple-950/30 border border-purple-500/20 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display font-extrabold text-sm text-white">
                  Bid Increment Slabs
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-mono font-black">
                  {activeIncrementSlabs.length} {activeIncrementSlabs.length === 1 ? 'Rule' : 'Slabs'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeIncrementSlabs
                  .slice(0, 2)
                  .map((s) =>
                    s.upTo === null
                      ? `Above: +${formatCurrency(s.increment)}`
                      : `<${formatCurrency(s.upTo)}: +${formatCurrency(s.increment)}`
                  )
                  .join(' • ')}
                {activeIncrementSlabs.length > 2 ? ` • (+${activeIncrementSlabs.length - 2} more)` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
              <button
                type="button"
                onClick={() =>
                  handleApplySlabPreset([{ upTo: null, increment: 10000 }])
                }
                disabled={isSavingSlabs}
                className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-slate-300 hover:text-white hover:bg-purple-500/30 transition-all cursor-pointer"
                title="Always increment by +₹10,000 for all bids"
              >
                +₹10K Flat
              </button>
              <button
                type="button"
                onClick={() =>
                  handleApplySlabPreset([
                    { upTo: 100000, increment: 10000 },
                    { upTo: 500000, increment: 25000 },
                    { upTo: null, increment: 50000 },
                  ])
                }
                disabled={isSavingSlabs}
                className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-slate-300 hover:text-white hover:bg-purple-500/30 transition-all cursor-pointer"
                title="< ₹1L: +10K | ₹1L–5L: +25K | ₹5L+: +50K"
              >
                10K→25K→50K
              </button>
              <button
                type="button"
                onClick={() =>
                  handleApplySlabPreset([
                    { upTo: 100000, increment: 10000 },
                    { upTo: null, increment: 50000 },
                  ])
                }
                disabled={isSavingSlabs}
                className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-slate-300 hover:text-white hover:bg-purple-500/30 transition-all cursor-pointer"
                title="< ₹1L: +10K | ₹1L & above: +50K"
              >
                10K→50K
              </button>
            </div>

            <button
              type="button"
              onClick={() => openSlabsModal(activeAuctionTournamentId)}
              className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-xs font-bold transition-colors flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-purple-300" />
              <span>Edit Slabs...</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Main Grid: Player on Block & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Player Hero & Real-time Action Deck */}
        <div className="lg:col-span-2 space-y-6">
          <PlayerHeroCard player={currentPlayer} highBidderTeam={highBidderTeam} />

          {/* Unified Team Bidding & Hammer Control Panel */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl backdrop-blur-xl space-y-5">
            {/* Top Floor Bar: Open Bidding + Next Bid Price */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2.5">
                <Gavel className="w-4 h-4 text-amber-400" />
                <span className="font-display font-extrabold text-sm uppercase tracking-wider text-slate-200">
                  Live Bidding & Hammer Desk
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                    isBiddingActive
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {isBiddingActive ? 'Floor Open' : 'Floor Closed'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {currentPlayer && (
                  <div className="px-3 py-1 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs">
                    <span className="text-sky-400 font-bold uppercase mr-1.5">Next Bid:</span>
                    <span className="font-display font-black text-white">
                      {formatCurrency(nextMinimumBid)}
                    </span>
                    {currentPlayer.currentBid > 0 && (
                      <span className="text-slate-400 ml-1 text-[10px]">
                        (+{formatCurrency(nextIncrement)})
                      </span>
                    )}
                  </div>
                )}

                {currentPlayer && currentPlayer.status === 'ON_BLOCK' && (
                  <>
                    <button
                      type="button"
                      disabled={currentPlayer.currentBid === 0 && bidHistory.length === 0}
                      onClick={async () => {
                        const res = await undoLastBid();
                        showFeedback(res.message);
                        setIsEditingLiveBid(false);
                      }}
                      title="Undo the last punched bid (fixes misclicked team or step)"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 hover:text-white text-xs font-bold transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Undo Bid</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isEditingLiveBid) {
                          setEditBidAmountInput(String(currentPlayer.currentBid || currentPlayer.basePrice || 0));
                          setEditBidTeamId(
                            currentPlayer.currentHighBidderId || activeTournamentTeams[0]?.id || ''
                          );
                        }
                        setIsEditingLiveBid((prev) => !prev);
                      }}
                      title="Manually edit the current active bid amount or leading team"
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        isEditingLiveBid
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Bid</span>
                    </button>
                  </>
                )}

                {!isBiddingActive && (
                  <button
                    onClick={handleStartBidding}
                    disabled={!currentPlayer || currentPlayer.status === 'SOLD'}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-amber-500/20 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950" />
                    <span>Open Bidding</span>
                  </button>
                )}
              </div>
            </div>

            {/* Inline Live Bid Correction Panel */}
            {isEditingLiveBid && currentPlayer && currentPlayer.status === 'ON_BLOCK' && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-display font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Correct Active Bid for {currentPlayer.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSavingLiveBid(true);
                      const res = await editCurrentBid({ bidAmount: 0 });
                      setIsSavingLiveBid(false);
                      showFeedback(res.message);
                      if (res.success) setIsEditingLiveBid(false);
                    }}
                    disabled={isSavingLiveBid}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[11px] font-bold border border-rose-500/30 cursor-pointer"
                  >
                    Reset Bid to ₹0
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                      Leading Franchise Team
                    </label>
                    <select
                      value={editBidTeamId}
                      onChange={(e) => setEditBidTeamId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                    >
                      {activeTournamentTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                      Bid Amount (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={editBidAmountInput}
                      onChange={(e) => setEditBidAmountInput(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-amber-400"
                    />
                    <span className="text-[10px] text-amber-300 font-semibold mt-0.5 block">
                      Preview: {formatCurrency(Number(editBidAmountInput) || 0)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingLiveBid(false)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingLiveBid}
                      onClick={async () => {
                        const amt = Number(editBidAmountInput);
                        if (!Number.isFinite(amt) || amt < 0) {
                          showFeedback('Enter a valid non-negative bid amount.');
                          return;
                        }
                        setIsSavingLiveBid(true);
                        const res = await editCurrentBid({ bidAmount: amt, teamId: editBidTeamId });
                        setIsSavingLiveBid(false);
                        showFeedback(res.message);
                        if (res.success) setIsEditingLiveBid(false);
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingLiveBid ? 'Saving...' : 'Save Bid'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 1-Click Team Bid Grid (Same Screen Bidding) */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Team Bid Buttons — Click franchise to place bid directly
                </span>
                {!currentPlayer && (
                  <span className="text-[11px] text-amber-400/90 font-semibold">
                    Select a player from the roster below to start
                  </span>
                )}
                {currentPlayer && !isBiddingActive && currentPlayer.status !== 'SOLD' && (
                  <span className="text-[11px] text-amber-400/90 font-semibold">
                    Click &ldquo;Open Bidding&rdquo; above to unlock bids
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {activeTournamentTeams.map((team) => {
                  const {
                    isLeading,
                    canAfford,
                    isReserveLocked,
                    hasSlots,
                    hasOverseasSlots,
                    canBid,
                  } = getTeamBidEligibility(team, currentPlayer, session, nextMinimumBid, isBiddingActive);
                  const isSubmitting = biddingTeamId === team.id;

                  return (
                    <div
                      key={team.id}
                      className={`flex flex-col justify-between p-3 rounded-2xl border text-left transition-all ${
                        isLeading
                          ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-500/25 shadow-lg shadow-emerald-500/10'
                          : canBid
                          ? 'bg-slate-800/80 border-slate-700 hover:border-blue-400/70'
                          : 'bg-slate-900/60 border-slate-800/80 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: team.primaryColor }}
                          />
                          <span className="font-display font-black text-xs text-white truncate">
                            {team.code}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewingTeamId(team.id)}
                          title={`Click to view / edit ${team.name} squad`}
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-950/70 hover:bg-sky-500/20 text-sky-300 border border-slate-700 hover:border-sky-400/50 transition-colors cursor-pointer"
                        >
                          {team.currentSlots}/{team.maxSlots}P
                        </button>
                      </div>

                      <div className="text-[11px] font-medium text-slate-300 truncate mb-1">
                        {team.name}
                      </div>

                      <div className="text-[11px] font-mono font-bold text-emerald-400 mb-2">
                        {formatCurrency(team.remainingPurse)}
                      </div>

                      <button
                        type="button"
                        disabled={!canBid || isSubmitting}
                        onClick={() => handlePlaceTeamBid(team)}
                        className={`w-full py-1.5 px-2 rounded-xl text-center text-[11px] font-display font-black uppercase tracking-wider transition-all cursor-pointer disabled:cursor-not-allowed ${
                          isLeading
                            ? 'bg-emerald-500 text-slate-950'
                            : isSubmitting
                            ? 'bg-amber-400 text-slate-950'
                            : !isBiddingActive
                            ? 'bg-slate-800 text-slate-400'
                            : !hasSlots
                            ? 'bg-slate-800 text-slate-400'
                            : !hasOverseasSlots
                            ? 'bg-rose-950/60 text-rose-300'
                            : isReserveLocked || !canAfford
                            ? 'bg-amber-950/60 text-amber-300'
                            : 'bg-blue-600 hover:bg-blue-500 text-white shadow-sm active:scale-[0.98]'
                        }`}
                      >
                        {isLeading
                          ? '✓ Highest'
                          : isSubmitting
                          ? 'Bidding...'
                          : !isBiddingActive
                          ? 'Closed'
                          : !hasSlots
                          ? 'Squad Full'
                          : !hasOverseasSlots
                          ? 'OS Full'
                          : isReserveLocked
                          ? 'Reserve Lock'
                          : !canAfford
                          ? 'Low Purse'
                          : `Bid ${formatCurrency(nextMinimumBid)}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Hammer Action Buttons Directly Underneath */}
            <div className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Going Once */}
              <button
                onClick={() => handleHammerStrike('GOING_1')}
                disabled={!isBiddingActive}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/40 text-amber-300 transition-all disabled:opacity-30 disabled:cursor-not-allowed group shadow-lg cursor-pointer"
              >
                <span className="font-display font-black text-base group-hover:scale-105 transition-transform">
                  GOING 1
                </span>
                <span className="text-[10px] font-semibold uppercase text-amber-400/80 mt-0.5">
                  First Call
                </span>
              </button>

              {/* Going Twice */}
              <button
                onClick={() => handleHammerStrike('GOING_2')}
                disabled={!isBiddingActive}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-orange-950/40 hover:bg-orange-900/60 border border-orange-500/40 text-orange-300 transition-all disabled:opacity-30 disabled:cursor-not-allowed group shadow-lg cursor-pointer"
              >
                <span className="font-display font-black text-base group-hover:scale-105 transition-transform">
                  GOING 2
                </span>
                <span className="text-[10px] font-semibold uppercase text-orange-400/80 mt-0.5">
                  Fair Warning
                </span>
              </button>

              {/* SOLD - Drop Hammer */}
              <button
                onClick={() => handleHammerStrike('SOLD')}
                disabled={!currentPlayer || currentPlayer.currentBid === 0}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black transition-all shadow-xl shadow-emerald-600/30 disabled:opacity-30 disabled:cursor-not-allowed group cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5 mb-0.5 text-slate-950 stroke-[2.5] group-hover:scale-105 transition-transform" />
                <span className="font-display text-base tracking-wider">SOLD!</span>
                <span className="text-[9px] uppercase font-bold text-slate-900">
                  Drop Gavel
                </span>
              </button>

              {/* UNSOLD - Pass */}
              <button
                onClick={() => handleHammerStrike('UNSOLD')}
                disabled={!currentPlayer || currentPlayer.status === 'SOLD'}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 transition-all disabled:opacity-30 disabled:cursor-not-allowed group shadow-lg cursor-pointer"
              >
                <XCircle className="w-5 h-5 mb-0.5 text-rose-400 group-hover:scale-105 transition-transform" />
                <span className="font-display font-black text-base">UNSOLD</span>
                <span className="text-[9px] uppercase font-bold text-rose-400/80">
                  Pass Lot
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Col: Floor Status & Live Ticker */}
        <div className="space-y-6">
          <CountdownTimer status={session.status} />

          <BiddingTicker bids={bidHistory} maxHeight="max-h-[440px]" />
        </div>
      </div>

      {/* Marquee Player Queue & Comprehensive Roster Catalogue */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md space-y-4">
        {/* Catalogue Top Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="font-display font-black text-lg text-white">
                  Official Player Queue & Roster Catalogue
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-amber-400 text-xs font-mono font-bold">
                  {playersQueue.length} Total
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Browse, search, or add players to the live auction floor. Click any player to put them on the block.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* View Mode Toggle: Grid vs Table */}
            <div className="flex items-center p-1 rounded-xl bg-slate-800/80 border border-slate-700">
              <button
                type="button"
                onClick={() => setPlayerViewMode('GRID')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  playerViewMode === 'GRID'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Grid Card View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setPlayerViewMode('TABLE')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  playerViewMode === 'TABLE'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Table Spreadsheet View"
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>

            {/* Storage Mode Status Badge */}
            {storageMode && (
              <span
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                  storageMode === 'postgresql'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                }`}
                title={
                  storageMode === 'postgresql'
                    ? 'Connected to PostgreSQL — data persists across restarts and deploys'
                    : 'Using local JSON files — set DATABASE_URL on Render for cloud persistence'
                }
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    storageMode === 'postgresql' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{storageMode === 'postgresql' ? 'PostgreSQL DB' : 'Local JSON'}</span>
              </span>
            )}

            {/* Tournament Limits Button (Master Admin Only) */}
            {isMasterAdmin && tournaments.length > 0 && (
              <button
                type="button"
                onClick={() => openTournamentLimitsModal()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-xs transition-all border border-amber-500/30 shadow-sm cursor-pointer"
                title="Configure Total Players, Lock-in Count, and Waiting List Limit per Tournament"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>Tournament Limits</span>
              </button>
            )}

            {/* Download Players CSV Button */}
            <button
              type="button"
              onClick={() =>
                downloadPlayersCsv(
                  sortedPlayers,
                  teams,
                  selectedTournamentObj ? selectedTournamentObj.name : 'all-players'
                )
              }
              disabled={filteredPlayers.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 hover:text-white font-bold text-xs transition-all border border-sky-500/30 shadow-sm cursor-pointer disabled:opacity-40"
              title="Download displayed players' details as CSV"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Download CSV</span>
            </button>

            {/* Master Admin Only Catalogue Utilities (Import CSV, DB API, Reg ON/OFF, Share Link) */}
            {isMasterAdmin && (
              <>
                <input
                  ref={csvImportInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleImportCsvFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => csvImportInputRef.current?.click()}
                  disabled={isImportingCsv}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 hover:text-white font-bold text-xs transition-all border border-emerald-500/30 shadow-sm cursor-pointer disabled:opacity-50"
                  title="Upload a CSV file to merge new players (automatically skips duplicates already in DB)"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isImportingCsv ? 'Importing...' : 'Import CSV'}</span>
                </button>

                <a
                  href="/api/players"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs transition-all border border-slate-700 shadow-sm"
                  title="Open Raw JSON Players Database"
                >
                  <Database className="w-3.5 h-3.5 text-sky-400" />
                  <span>Database API</span>
                </a>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isRegistrationOpen}
                  disabled={isTogglingRegistration}
                  onClick={handleToggleRegistration}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-60 ${
                    isRegistrationOpen
                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300'
                  }`}
                  title="Switch public player registration ON or OFF (links stay unchanged)"
                >
                  <span
                    className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                      isRegistrationOpen ? 'bg-emerald-500' : 'bg-rose-500/70'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                        isRegistrationOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                  <span>Reg: {isRegistrationOpen ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyRegistrationLink}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 hover:text-emerald-200 font-bold text-xs transition-all border border-emerald-500/30 hover:border-emerald-500/50 shadow-sm cursor-pointer"
                  title="Copy Direct Registration Link for Players"
                >
                  {copiedRegLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                      <span>Copied Link!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Share Registration Link</span>
                    </>
                  )}
                </button>
              </>
            )}

            {/* Clear All Players Button (Master Admin Only) */}
            {isMasterAdmin && playersQueue.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllPlayers}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white font-bold text-xs transition-all border border-rose-500/30 shadow-sm cursor-pointer"
                title="Clear all players from the auction pool"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}

            {/* Prominent Add New Player Button */}
            <button
              onClick={() => {
                resetNewPlayerForm();
                setIsAddingPlayer(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-amber-500/25"
            >
              <UserPlus className="w-4 h-4 fill-slate-950" />
              <span>+ Add New Player</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Role Filters */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {['ALL', 'Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'].map((role) => (
                <button
                  key={role}
                  onClick={() => setPlayerRoleFilter(role)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-all ${
                    playerRoleFilter === role
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                      : 'bg-slate-800/40 text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {role === 'ALL' ? 'All Roles' : role}
                </button>
              ))}
            </div>

            {/* Status Filters */}
            <div className="flex items-center gap-1 pl-2 border-l border-slate-800">
              {(
                [
                  { id: 'ALL', label: 'All Status' },
                  { id: 'UPCOMING', label: 'In Queue' },
                  { id: 'SOLD', label: 'Sold' },
                  { id: 'UNSOLD', label: 'Unsold' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => setPlayerStatusFilter(st.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-all ${
                    playerStatusFilter === st.id
                      ? 'bg-slate-700 text-white border border-slate-600'
                      : 'bg-slate-800/40 text-slate-500 border border-slate-800 hover:text-slate-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Tournament Filter */}
            {tournaments.length > 0 && (
              <div className="pl-2 border-l border-slate-800">
                <select
                  value={playerTournamentFilter}
                  onChange={(e) => setPlayerTournamentFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-amber-300 text-[11px] font-bold focus:outline-none focus:border-amber-400"
                  title="Filter auction pool by tournament"
                >
                  <option value="ALL">All Tournaments</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {formatTournamentName(t.name)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Registration Status Filter */}
            <div className="flex items-center gap-1 pl-2 border-l border-slate-800">
              {(
                [
                  { id: 'ALL', label: 'All Reg' },
                  { id: 'CONFIRMED', label: 'Confirmed' },
                  { id: 'WAITING', label: 'Waitlist' },
                ] as const
              ).map((rs) => (
                <button
                  key={rs.id}
                  type="button"
                  onClick={() => setPlayerRegStatusFilter(rs.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-all ${
                    playerRegStatusFilter === rs.id
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800/40 text-slate-500 border border-slate-800 hover:text-slate-300'
                  }`}
                >
                  {rs.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Selected Tournament Capacity Strip */}
        {selectedTournamentObj && selectedTournamentStats && (
          <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-white">{formatTournamentName(selectedTournamentObj.name)}:</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                Confirmed: {selectedTournamentStats.confirmedCount}
                {selectedTournamentStats.confirmedCap ? ` / ${selectedTournamentStats.confirmedCap}` : ''}
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                Waiting List: {selectedTournamentStats.waitingCount}
                {selectedTournamentStats.waitingListLimit ? ` / ${selectedTournamentStats.waitingListLimit}` : ''}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 font-bold">
                Total Registered: {selectedTournamentStats.activeCount}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openTournamentLimitsModal(selectedTournamentObj.id)}
              className="text-amber-400 hover:underline font-bold text-xs cursor-pointer"
            >
              Edit Limits
            </button>
          </div>
        )}

        {/* Filtered Count Indicator & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              In Queue: <strong className="text-white">{queuePlayers.length}</strong> • Sold:{' '}
              <strong className="text-emerald-400">{soldPlayers.length}</strong> • Unsold:{' '}
              <strong className="text-rose-400">{unsoldPlayers.length}</strong>{' '}
              <span className="text-slate-500">({playersQueue.length} total)</span>
            </span>
            {(playerSearchQuery || playerRoleFilter !== 'ALL' || playerStatusFilter !== 'ALL' || playerTournamentFilter !== 'ALL' || playerRegStatusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setPlayerSearchQuery('');
                  setPlayerRoleFilter('ALL');
                  setPlayerStatusFilter('ALL');
                  setPlayerTournamentFilter('ALL');
                  setPlayerRegStatusFilter('ALL');
                }}
                className="text-amber-400 hover:underline font-semibold"
              >
                Reset Filters
              </button>
            )}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-96 md:w-[440px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={playerSearchQuery}
              onChange={(e) => setPlayerSearchQuery(e.target.value)}
              placeholder="Search players by name, phone, village, role..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder-slate-400 text-xs font-medium focus:outline-none focus:border-amber-400 transition-colors"
            />
            {playerSearchQuery && (
              <button
                onClick={() => setPlayerSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Main Queue Table / Grid (excludes SOLD & UNSOLD players) */}
        {(playerStatusFilter === 'ALL' || playerStatusFilter === 'UPCOMING') && (
          queuePlayers.length === 0 ? (
            <div className="py-10 text-center rounded-2xl bg-slate-800/30 border border-dashed border-slate-800">
              <UserCheck className="w-9 h-9 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">
                {filteredPlayers.length === 0
                  ? 'No players match the current filters'
                  : 'All matching players are in SOLD or Unsold tables below'}
              </p>
              {filteredPlayers.length === 0 && (
                <>
                  <p className="text-xs text-slate-500 mt-1">
                    Try adjusting your search terms or register a new player for the auction.
                  </p>
                  <button
                    onClick={() => setIsAddingPlayer(true)}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register New Player</span>
                  </button>
                </>
              )}
            </div>
          ) : playerViewMode === 'TABLE' ? (
            renderPlayersTable(queuePlayers)
          ) : (
            /* GRID VIEW (In Queue) */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {queuePlayers.map((p) => {
                const isCurrent = p.id === currentPlayer?.id;
                const isSold = p.status === 'SOLD';
                const isUnsold = p.status === 'UNSOLD';
                const regStatus = p.registrationStatus || 'CONFIRMED';
                const waitlistPos = waitlistPositionById.get(p.id);

                return (
                  <div
                    key={p.id}
                    className={`relative flex items-center gap-3 p-3 rounded-2xl border text-left transition-all ${
                      isCurrent
                        ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/50 shadow-lg'
                        : regStatus === 'WAITING'
                        ? 'bg-amber-950/20 border-amber-500/30'
                        : 'bg-slate-800/40 border-slate-800 hover:border-slate-700 hover:bg-slate-800/70'
                    }`}
                  >
                    {/* Clickable Area to Select Player onto Block */}
                    <button
                      onClick={() => handleSelectPlayer(p.id)}
                      disabled={isSold || regStatus !== 'CONFIRMED'}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:cursor-not-allowed"
                    >
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-800 border border-slate-700">
                        <img src={p.avatarUrl} alt={p.name} className="w-full h-full object-cover" />
                        <span className="absolute bottom-0 right-0 px-1 rounded-tl bg-slate-950/90 text-amber-300 text-[8px] font-mono font-bold">
                          #{p.orderIndex}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 pr-6">
                        <div className="font-display font-bold text-xs text-white truncate flex items-center gap-1">
                          <span>{p.name}</span>
                          {p.age && (
                            <span className="text-[9px] text-amber-300 font-mono">({p.age}y)</span>
                          )}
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
                        {(p.villageName || p.city) && (
                          <div className="text-[9px] text-amber-300 font-semibold truncate mt-0.5">
                            📍 {p.villageName || p.city}
                          </div>
                        )}
                        {p.tournamentName && (
                          <div className="text-[9px] text-sky-300 font-bold truncate mt-0.5">
                            🏆 {formatTournamentName(p.tournamentName)}
                          </div>
                        )}
                        {p.contactNumber && (
                          <div className="text-[9px] text-emerald-400 font-mono truncate mt-0.5">
                            📞 {p.contactNumber}
                          </div>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {regStatus === 'WAITING' ? (
                            <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              WAITLIST #{waitlistPos || '?'}
                            </span>
                          ) : isCurrent ? (
                            <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                              ON BLOCK
                            </span>
                          ) : (
                            <span className="text-[9px] uppercase font-bold text-emerald-400">
                              Confirmed • Lot #{p.orderIndex}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Action Buttons */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                      {(isSold || isUnsold || isCurrent) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequeuePlayer(p.id, p.name);
                          }}
                          title={`Undo Sale / Re-queue ${p.name}`}
                          className="p-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/40 transition-colors shadow-sm"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {regStatus === 'WAITING' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePromotePlayer(p.id);
                          }}
                          title="Promote to Confirmed"
                          className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 transition-colors shadow-sm"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditPlayerModal(p);
                        }}
                        title={`Edit ${p.name}`}
                        className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 text-slate-400 border border-slate-700 hover:border-amber-400 transition-colors shadow-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePlayer(p.id, p.name);
                        }}
                        title={`Delete ${p.name}`}
                        className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-rose-500 hover:text-white text-slate-400 border border-slate-700 hover:border-rose-400 transition-colors shadow-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* SOLD PLAYERS TABLE */}
        {(playerStatusFilter === 'ALL' || playerStatusFilter === 'SOLD') && (
          <div className="pt-4 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-display font-black text-sm text-white uppercase tracking-wide flex items-center gap-2">
                    <span>SOLD Players</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
                      {soldPlayers.length}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Completed sales — click Undo Sale to refund team purse and return a player to the main table
                  </p>
                </div>
              </div>
            </div>

            {soldPlayers.length === 0 ? (
              <div className="py-6 px-4 text-center rounded-2xl bg-emerald-950/10 border border-dashed border-emerald-500/25 text-xs text-slate-400">
                No SOLD players yet matching the current filters.
              </div>
            ) : (
              renderPlayersTable(soldPlayers, { borderClass: 'border-emerald-500/25' })
            )}
          </div>
        )}

        {/* UNSOLD PLAYERS TABLE */}
        {(playerStatusFilter === 'ALL' || playerStatusFilter === 'UNSOLD') && (
          <div className="pt-4 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
                  <XCircle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-display font-black text-sm text-white uppercase tracking-wide flex items-center gap-2">
                    <span>Unsold Players</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-mono">
                      {unsoldPlayers.length}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Players marked Unsold — click Place on Block to re-auction directly or Re-queue to return to the main table
                  </p>
                </div>
              </div>
            </div>

            {unsoldPlayers.length === 0 ? (
              <div className="py-6 px-4 text-center rounded-2xl bg-rose-950/10 border border-dashed border-rose-500/25 text-xs text-slate-400">
                No Unsold players matching the current filters.
              </div>
            ) : (
              renderPlayersTable(unsoldPlayers, { borderClass: 'border-rose-500/25' })
            )}
          </div>
        )}
      </div>

      {/* 
        ========================================================================
        MODAL 1: EDIT TEAMS / FRANCHISE NAMES & CODES
        ========================================================================
      */}
      {isEditingTeams && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-6 relative max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Edit Franchises — {activeAuctionTournament ? formatTournamentName(activeAuctionTournament.name) : 'Tournament'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Update franchise names, logos, purses &amp; slots for this tournament ({activeTournamentTeams.length} teams)
                  </p>
                  {tournaments.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {tournaments.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSwitchAuctionTournament(t.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            t.id === activeAuctionTournamentId
                              ? 'bg-blue-500/20 border-blue-400 text-blue-200'
                              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          {formatTournamentName(t.name)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => setIsEditingTeams(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Teams List */}
            <div className="overflow-y-auto py-4 space-y-3 flex-1 pr-1">
              {activeTournamentTeams.map((t, idx) => {
                const currentName = teamsState[t.id]?.name ?? t.name;
                const currentCode = teamsState[t.id]?.code ?? t.code;
                const currentLogo = teamsState[t.id]?.logo ?? t.logo;
                const isSaved = savedTeamId === t.id;

                return (
                  <div
                    key={t.id}
                    className="flex flex-col md:flex-row md:items-center gap-3 p-3.5 rounded-2xl bg-slate-800/40 border border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-display font-bold text-xs text-slate-500 w-14 shrink-0">
                        Team {idx + 1}
                      </span>

                      {/* Logo Thumbnail Preview */}
                      <div className="w-11 h-11 rounded-xl bg-amber-300/10 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                        {currentLogo ? (
                          <img
                            src={currentLogo}
                            alt="Logo"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-500" />
                        )}
                      </div>
                    </div>

                    {/* Team Name Input */}
                    <div className="flex-1 min-w-[140px]">
                      <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                        Franchise Name
                      </label>
                      <input
                        type="text"
                        value={currentName}
                        onChange={(e) =>
                          setTeamsState((prev) => ({
                            ...prev,
                            [t.id]: {
                              ...prev[t.id],
                              name: e.target.value,
                              code: prev[t.id]?.code ?? t.code,
                              logo: prev[t.id]?.logo ?? t.logo ?? '',
                            },
                          }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {/* Team Code Input */}
                    <div className="w-20 shrink-0">
                      <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                        Code
                      </label>
                      <input
                        type="text"
                        maxLength={5}
                        value={currentCode}
                        onChange={(e) =>
                          setTeamsState((prev) => ({
                            ...prev,
                            [t.id]: {
                              ...prev[t.id],
                              code: e.target.value.toUpperCase(),
                              name: prev[t.id]?.name ?? t.name,
                              logo: prev[t.id]?.logo ?? t.logo ?? '',
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono font-bold uppercase text-center focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {/* Team Logo URL / Upload */}
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                        Logo (URL or File)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Paste image URL..."
                          value={currentLogo.startsWith('data:') ? 'Local file uploaded' : currentLogo}
                          onChange={(e) =>
                            setTeamsState((prev) => ({
                              ...prev,
                              [t.id]: {
                                ...prev[t.id],
                                logo: e.target.value,
                                name: prev[t.id]?.name ?? t.name,
                                code: prev[t.id]?.code ?? t.code,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-amber-400 truncate font-mono text-[11px]"
                        />

                        {/* File Upload Button */}
                        <label className="cursor-pointer px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors">
                          <Upload className="w-3.5 h-3.5 text-amber-400" />
                          <span className="hidden sm:inline">Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload(t.id, file);
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {/* Max Total Purse */}
                    <div className="w-36 shrink-0">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] uppercase font-bold text-slate-400">
                          Max Purse
                        </label>
                        <span className="text-[10px] font-mono font-bold text-emerald-400">
                          {formatCurrency(teamsState[t.id]?.totalPurse ?? t.totalPurse)}
                        </span>
                      </div>
                      <input
                        type="number"
                        step="50000000"
                        min="10000000"
                        value={teamsState[t.id]?.totalPurse ?? t.totalPurse}
                        onChange={(e) =>
                          setTeamsState((prev) => ({
                            ...prev,
                            [t.id]: {
                              ...prev[t.id],
                              totalPurse: Number(e.target.value),
                              name: prev[t.id]?.name ?? t.name,
                              code: prev[t.id]?.code ?? t.code,
                              logo: prev[t.id]?.logo ?? t.logo ?? '',
                              maxSlots: prev[t.id]?.maxSlots ?? t.maxSlots,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono font-bold focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {/* Max Squad Slots */}
                    <div className="w-24 shrink-0">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] uppercase font-bold text-slate-400">
                          Slots
                        </label>
                        <span className="text-[10px] font-mono font-bold text-sky-400">
                          {teamsState[t.id]?.maxSlots ?? t.maxSlots}P
                        </span>
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="35"
                        value={teamsState[t.id]?.maxSlots ?? t.maxSlots}
                        onChange={(e) =>
                          setTeamsState((prev) => ({
                            ...prev,
                            [t.id]: {
                              ...prev[t.id],
                              maxSlots: Math.max(1, parseInt(e.target.value) || 1),
                              name: prev[t.id]?.name ?? t.name,
                              code: prev[t.id]?.code ?? t.code,
                              logo: prev[t.id]?.logo ?? t.logo ?? '',
                              totalPurse: prev[t.id]?.totalPurse ?? t.totalPurse,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-mono font-bold focus:outline-none focus:border-sky-400 text-center"
                      />
                    </div>

                    {/* Action Buttons: Save & Delete */}
                    <div className="pt-2 md:pt-4 shrink-0 flex items-center gap-1.5">
                      <button
                        onClick={() => handleSaveTeam(t.id)}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm ${
                          isSaved
                            ? 'bg-emerald-500 text-slate-950 font-black'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[3]" /> Saved
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" /> Save
                          </>
                        )}
                      </button>

                      {isMasterAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(t.id, currentName)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold transition-all shadow-sm cursor-pointer"
                          title={`Permanently delete franchise ${currentName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setNewTeamPurse(activeMaxPurse);
                  setNewTeamSlots(activeTotalPlayers);
                  setIsAddingTeam(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/25 active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Add New Team</span>
              </button>

              <button
                onClick={() => setIsEditingTeams(false)}
                className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close & Return
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 
        ========================================================================
        MODAL: CREATE NEW FRANCHISE TEAM
        ========================================================================
      */}
      {isAddingTeam && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-xl rounded-3xl bg-slate-900 border border-emerald-500/30 shadow-2xl p-6 relative max-h-[90vh] flex flex-col overflow-hidden">
            {/* Ambient Glow */}
            <div className="absolute -right-20 -top-20 w-60 h-60 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Add New Franchise Team
                  </h3>
                  <p className="text-xs text-slate-400">
                    Create a new bidding franchise for the live auction
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAddingTeam(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="space-y-4 py-4 overflow-y-auto flex-1 pr-1">
              {/* Team Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Franchise Name *
                </label>
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => {
                    setNewTeamName(e.target.value);
                    if (!newTeamCode && e.target.value.length >= 2) {
                      const words = e.target.value.trim().split(/\s+/);
                      const suggested = words.length > 1
                        ? words.map((w) => w[0]).join('').slice(0, 4).toUpperCase()
                        : e.target.value.slice(0, 3).toUpperCase();
                      setNewTeamCode(suggested);
                    }
                  }}
                  placeholder="e.g. Pune Warriors, Lucknow Super Giants"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-emerald-400"
                  required
                  autoFocus
                />
              </div>

              {/* Code */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Short Code / Abbreviation * (Max 5 Chars)
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={newTeamCode}
                  onChange={(e) => setNewTeamCode(e.target.value.toUpperCase())}
                  placeholder="e.g. PW, LSG"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm uppercase font-bold focus:outline-none focus:border-emerald-400"
                  required
                />
              </div>

              {/* Team Logo (URL or file upload) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Franchise Logo (URL or File Upload)
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {newTeamLogo ? (
                      <img src={newTeamLogo} alt="Logo preview" className="w-full h-full object-contain p-1" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="https://... or upload local file"
                    value={newTeamLogo.startsWith('data:') ? 'Local logo uploaded' : newTeamLogo}
                    onChange={(e) => setNewTeamLogo(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-emerald-400 truncate"
                  />
                  <label className="cursor-pointer px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors">
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleNewTeamLogoUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Theme Color Picker */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Franchise Primary Brand Color
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { label: 'Sky', hex: '#0284c7' },
                    { label: 'Gold', hex: '#f59e0b' },
                    { label: 'Red', hex: '#dc2626' },
                    { label: 'Purple', hex: '#7c3aed' },
                    { label: 'Emerald', hex: '#059669' },
                    { label: 'Pink', hex: '#db2777' },
                    { label: 'Indigo', hex: '#4f46e5' },
                    { label: 'Cyan', hex: '#0891b2' },
                  ].map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setNewTeamColor(c.hex)}
                      className={`w-8 h-8 rounded-xl border-2 transition-all flex items-center justify-center ${
                        newTeamColor === c.hex ? 'scale-110 border-white shadow-lg' : 'border-slate-700 opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                    >
                      {newTeamColor === c.hex && <Check className="w-4 h-4 text-white stroke-[3]" />}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={newTeamColor}
                    onChange={(e) => setNewTeamColor(e.target.value)}
                    className="w-8 h-8 rounded-xl cursor-pointer bg-transparent border-0"
                    title="Custom color"
                  />
                </div>
              </div>

              {/* Total Purse & Slots Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Purse */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Total Purse (INR)
                    </label>
                    <span className="text-[11px] font-mono font-bold text-emerald-400">
                      {formatCurrency(Number(newTeamPurse) || 0)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="50000000"
                    min="10000000"
                    value={newTeamPurse}
                    onChange={(e) => setNewTeamPurse(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-emerald-400"
                  />
                </div>

                {/* Slots */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Squad Slots Limit
                    </label>
                    <span className="text-[11px] font-mono font-bold text-sky-400">
                      {newTeamSlots} Players
                    </span>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="35"
                    value={newTeamSlots}
                    onChange={(e) => setNewTeamSlots(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingTeam(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/25 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>Create Franchise Team</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 
        ========================================================================
        MODAL 2: EDIT PLAYER DETAILS
        ========================================================================
      */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-6 relative max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Edit Player Details
                  </h3>
                  <p className="text-xs text-slate-400">
                    Modifying Lot #{editingPlayer.orderIndex} • {editingPlayer.name}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setEditingPlayer(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlayer} noValidate className="space-y-4 py-4 overflow-y-auto flex-1 pr-1">
              {editPlayerError && (
                <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs font-semibold">
                  {editPlayerError}
                </div>
              )}
              {/* Player Photo / Avatar (URL or File Upload) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Player Photo / Avatar (URL or File Upload)
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {playerAvatarUrl ? (
                      <img src={playerAvatarUrl} alt="Player Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Paste image URL (https://...)"
                    value={
                      playerAvatarUrl.startsWith('data:') || playerAvatarUrl.startsWith('/api/players/')
                        ? 'Stored photo (upload or paste URL to replace)'
                        : playerAvatarUrl
                    }
                    onChange={(e) => setPlayerAvatarUrl(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-amber-400 truncate"
                  />
                  <label className="cursor-pointer px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleEditPlayerPhotoUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Player Name
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="e.g. Rohit Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  required
                />
              </div>

              {/* Village Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Village Name
                </label>
                <input
                  type="text"
                  value={playerVillageName}
                  onChange={(e) => setPlayerVillageName(e.target.value)}
                  placeholder="e.g. Rampur, Kheda"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Contact & Alternate Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Contact Number (WhatsApp)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={playerContactNumber}
                    onChange={(e) => setPlayerContactNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit WhatsApp number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Alternate Number (WhatsApp)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={playerAlternateNumber}
                    onChange={(e) => setPlayerAlternateNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit alternate number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Tournament */}
              {tournaments.length > 0 && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Tournament
                  </label>
                  <select
                    value={playerTournamentId}
                    onChange={(e) => setPlayerTournamentId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  >
                    <option value="">Unassigned / General Pool</option>
                    {tournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTournamentName(t.name)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Category / Role */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Category / Role
                </label>
                <select
                  value={playerRole}
                  onChange={(e) => setPlayerRole(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                >
                  <option value="Batter">Batter</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-Rounder">All-Rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                </select>
              </div>

              {/* Base Price */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Base Reserve Price (INR)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={playerBasePrice}
                  onChange={(e) => setPlayerBasePrice(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm focus:outline-none focus:border-amber-400"
                  required
                />
                <p className="text-[11px] text-amber-400/80 mt-1">
                  Preview: {formatCurrency(Number(playerBasePrice) || 0)}
                </p>
              </div>

              {/* Form Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleDeletePlayer(editingPlayer.id, editingPlayer.name)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold transition-all shadow-sm cursor-pointer"
                  title={`Permanently delete ${editingPlayer.name} from the auction pool`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Player</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPlayer(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPlayer}
                    className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-md shadow-amber-500/20 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingPlayer ? 'Saving...' : 'Save Player'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 
        ========================================================================
        MODAL 3: REGISTER NEW PLAYER FOR AUCTION
        ========================================================================
      */}
      {isAddingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-xl rounded-3xl bg-slate-900 border border-amber-500/30 shadow-2xl p-6 relative max-h-[90vh] flex flex-col overflow-hidden">
            {/* Ambient Gold Glow */}
            <div className="absolute -right-20 -top-20 w-60 h-60 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Register New Player for Auction
                  </h3>
                  <p className="text-xs text-slate-400">
                    Add a player to the live pool as Lot #{playersQueue.length + 1}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAddingPlayer(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePlayer} noValidate className="space-y-4 py-4 overflow-y-auto flex-1 pr-1">
              {createPlayerError && (
                <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs font-semibold">
                  {createPlayerError}
                </div>
              )}
              {/* Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Player Full Name *
                </label>
                <input
                  type="text"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="e.g. Jasprit Bumrah, Shubman Gill"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  required
                  autoFocus
                />
              </div>

              {/* Category / Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Category / Role *
                  </label>
                  <select
                    value={newPlayerRole}
                    onChange={(e) => setNewPlayerRole(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  >
                    <option value="Batter">Batter</option>
                    <option value="Bowler">Bowler</option>
                    <option value="All-Rounder">All-Rounder</option>
                    <option value="Wicketkeeper">Wicketkeeper</option>
                  </select>
                </div>

                {tournaments.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Tournament
                    </label>
                    <select
                      value={newPlayerTournamentId}
                      onChange={(e) => setNewPlayerTournamentId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                    >
                      <option value="">Unassigned / General Pool</option>
                      {tournaments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {formatTournamentName(t.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Committee / Contact & Village (Optional) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    List Placement
                  </label>
                  <select
                    value={newPlayerPlacement}
                    onChange={(e) => setNewPlayerPlacement(e.target.value as 'CONFIRMED' | 'AUTO')}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-emerald-500/40 text-emerald-300 text-xs font-bold focus:outline-none focus:border-emerald-400"
                  >
                    <option value="CONFIRMED">Confirmed List (Direct / Committee)</option>
                    <option value="AUTO">Follow Lock-in Rule</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Contact Number (whatsapp number only)
                  </label>
                  <input
                    type="tel"
                    value={newPlayerContactNumber}
                    onChange={(e) => setNewPlayerContactNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit number"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Village Name
                  </label>
                  <input
                    type="text"
                    value={newPlayerVillageName}
                    onChange={(e) => setNewPlayerVillageName(e.target.value)}
                    placeholder="e.g. KODAY"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Base Reserve Price */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Base Reserve Price (INR) *
                    </label>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono font-bold">
                      Floor: {formatCurrency(activeMinBasePrice)}
                    </span>
                  </div>
                  <span className="font-display font-extrabold text-xs text-amber-400">
                    {formatCurrency(Number(newPlayerBasePrice) || 0)}
                  </span>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newPlayerBasePrice}
                  onChange={(e) => setNewPlayerBasePrice(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm focus:outline-none focus:border-amber-400"
                  required
                />
                {/* Quick Price Pickers */}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[10px] text-slate-500 font-semibold mr-1">Quick Select:</span>
                  <button
                    type="button"
                    onClick={() => setNewPlayerBasePrice(activeMinBasePrice)}
                    className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 transition-all mr-1"
                    title="Reset to Tournament Common Minimum Floor"
                  >
                    Use Floor ({formatCurrency(activeMinBasePrice)})
                  </button>
                  {[
                    { label: '₹20 L', val: 2000000 },
                    { label: '₹50 L', val: 5000000 },
                    { label: '₹1.0 Cr', val: 10000000 },
                    { label: '₹1.5 Cr', val: 15000000 },
                    { label: '₹2.0 Cr', val: 20000000 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setNewPlayerBasePrice(p.val)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                        newPlayerBasePrice === p.val
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 border border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Player Avatar / Photo */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Player Photo / Avatar (URL or File Upload)
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {newPlayerAvatarUrl ? (
                      <img src={newPlayerAvatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="https://... or choose local file"
                    value={newPlayerAvatarUrl.startsWith('data:') ? 'Local photo uploaded' : newPlayerAvatarUrl}
                    onChange={(e) => setNewPlayerAvatarUrl(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-amber-400 truncate"
                  />
                  <label className="cursor-pointer px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePlayerPhotoUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingPlayer(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingPlayer}
                  className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-amber-500/25 disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4 fill-slate-950" />
                  <span>{isCreatingPlayer ? 'Saving...' : 'Register & Add to Auction'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Tournament Minimum Base Price Setting */}
      {isMinPriceModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-500/40 p-6 shadow-2xl relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Set Common Minimum Base Price
                  </h3>
                  <p className="text-xs text-slate-400">
                    Configure tournament-wide reserve price floor for all players
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMinPriceModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5 py-4">
              {/* Current Value vs New Value Indicator */}
              <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Current Tournament Floor
                  </span>
                  <span className="font-display font-black text-sm text-slate-200">
                    {formatCurrency(activeMinBasePrice)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-amber-400 block">
                    Selected New Floor
                  </span>
                  <span className="font-display font-black text-lg text-amber-400">
                    {formatCurrency(Number(commonBasePriceInput) || 0)}
                  </span>
                </div>
              </div>

              {/* Price Input Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Reserve Price Floor (INR) *
                </label>
                <input
                  type="number"
                  step="500000"
                  min="500000"
                  value={commonBasePriceInput}
                  onChange={(e) => setCommonBasePriceInput(Number(e.target.value))}
                  placeholder="e.g. 20000000"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-base font-bold focus:outline-none focus:border-amber-400"
                  autoFocus
                />
              </div>

              {/* Preset Quick Buttons */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Quick Select Presets
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { label: '₹20 L', val: 2000000 },
                    { label: '₹50 L', val: 5000000 },
                    { label: '₹1.0 Cr', val: 10000000 },
                    { label: '₹1.5 Cr', val: 15000000 },
                    { label: '₹2.0 Cr', val: 20000000 },
                  ].map((p) => {
                    const isSelected = commonBasePriceInput === p.val;
                    return (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setCommonBasePriceInput(p.val)}
                        className={`py-2 rounded-xl text-xs font-mono font-bold transition-all border ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950 font-black border-amber-400 shadow-md shadow-amber-400/20'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Apply to All Upcoming Players Toggle */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/40 border border-slate-700/60 cursor-pointer hover:bg-slate-800/60 transition-colors">
                <input
                  type="checkbox"
                  checked={applyFloorToAll}
                  onChange={(e) => setApplyFloorToAll(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-slate-700 border-slate-600 accent-amber-500"
                />
                <div className="flex-1 text-xs">
                  <span className="font-bold text-slate-200 block">
                    Update all upcoming / unsold players in auction pool
                  </span>
                  <span className="text-slate-400 text-[11px] block mt-0.5">
                    When enabled, all players currently in the upcoming queue will immediately have their base price updated to this floor. Sold players and active bids will remain untouched.
                  </span>
                </div>
              </label>

              {/* Note */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-start gap-2">
                <Sliders className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  Any new players registered after this will also automatically default to this common minimum base price.
                </p>
              </div>

              {/* Form Actions */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsMinPriceModalOpen(false)}
                  disabled={isApplyingBasePrice}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyCommonBasePrice(Number(commonBasePriceInput), applyFloorToAll)}
                  disabled={isApplyingBasePrice || !commonBasePriceInput || commonBasePriceInput <= 0}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-amber-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Tag className="w-4 h-4 fill-slate-950" />
                  <span>{isApplyingBasePrice ? 'Applying...' : 'Apply Common Floor'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5: Tournament Maximum Purse Balance per Team Setting */}
      {isMaxPurseModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-emerald-500/40 p-6 shadow-2xl relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Set Maximum Purse Balance
                  </h3>
                  <p className="text-xs text-slate-400">
                    Configure tournament-wide maximum purse limit per team
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMaxPurseModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5 py-4">
              {/* Current Value vs New Value Indicator */}
              <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Current Team Max Purse
                  </span>
                  <span className="font-display font-black text-sm text-slate-200">
                    {formatCurrency(activeMaxPurse)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block">
                    Selected New Limit
                  </span>
                  <span className="font-display font-black text-lg text-emerald-400">
                    {formatCurrency(Number(maxPurseInput) || 0)}
                  </span>
                </div>
              </div>

              {/* Price Input Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Maximum Purse Balance (INR) *
                </label>
                <input
                  type="number"
                  step="50000000"
                  min="10000000"
                  value={maxPurseInput}
                  onChange={(e) => setMaxPurseInput(Number(e.target.value))}
                  placeholder="e.g. 1000000000"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-base font-bold focus:outline-none focus:border-emerald-400"
                  autoFocus
                />
              </div>

              {/* Preset Quick Buttons */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Quick Select Presets
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { label: '₹80 Cr', val: 800000000 },
                    { label: '₹90 Cr', val: 900000000 },
                    { label: '₹100 Cr', val: 1000000000 },
                    { label: '₹110 Cr', val: 1100000000 },
                    { label: '₹120 Cr', val: 1200000000 },
                  ].map((p) => {
                    const isSelected = maxPurseInput === p.val;
                    return (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setMaxPurseInput(p.val)}
                        className={`py-2 rounded-xl text-xs font-mono font-bold transition-all border ${
                          isSelected
                            ? 'bg-emerald-400 text-slate-950 font-black border-emerald-400 shadow-md shadow-emerald-400/20'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Apply to All Teams Toggle */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/40 border border-slate-700/60 cursor-pointer hover:bg-slate-800/60 transition-colors">
                <input
                  type="checkbox"
                  checked={applyPurseToAll}
                  onChange={(e) => setApplyPurseToAll(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-emerald-500 focus:ring-emerald-400 bg-slate-700 border-slate-600 accent-emerald-500"
                />
                <div className="flex-1 text-xs">
                  <span className="font-bold text-slate-200 block">
                    Update all franchise teams immediately
                  </span>
                  <span className="text-slate-400 text-[11px] block mt-0.5">
                    When enabled, all teams will have their total purse cap updated to this amount. Spent funds on acquired players will be preserved, and remaining purse balances will be automatically adjusted.
                  </span>
                </div>
              </label>

              {/* Note */}
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-start gap-2">
                <Sliders className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  You can also edit individual team purse caps anytime using the <strong>Edit Teams</strong> button in the header.
                </p>
              </div>

              {/* Form Actions */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsMaxPurseModalOpen(false)}
                  disabled={isApplyingPurse}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMaxPurse(Number(maxPurseInput), applyPurseToAll)}
                  disabled={isApplyingPurse || !maxPurseInput || maxPurseInput <= 0}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Wallet className="w-4 h-4 fill-slate-950" />
                  <span>{isApplyingPurse ? 'Applying...' : 'Apply Max Purse'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 6: Tournament Total Players Per Team Setting */}
      {isTotalPlayersModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-sky-500/40 p-6 shadow-2xl relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-500/40 text-sky-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Set Total Players Per Team
                  </h3>
                  <p className="text-xs text-slate-400">
                    Configure tournament-wide squad roster limit per team
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTotalPlayersModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5 py-4">
              {/* Current Value vs New Value Indicator */}
              <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Current Squad Limit
                  </span>
                  <span className="font-display font-black text-sm text-slate-200">
                    {activeTotalPlayers} Players
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-sky-400 block">
                    Selected New Limit
                  </span>
                  <span className="font-display font-black text-lg text-sky-400">
                    {Number(totalPlayersInput) || 0} Players
                  </span>
                </div>
              </div>

              {/* Slots Input Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Squad Size Limit (Players per Team) *
                </label>
                <input
                  type="number"
                  min="1"
                  max="35"
                  value={totalPlayersInput}
                  onChange={(e) => setTotalPlayersInput(Math.max(1, parseInt(e.target.value) || 1))}
                  placeholder="e.g. 11, 15, 18, 20"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-base font-bold focus:outline-none focus:border-sky-400"
                  autoFocus
                />
              </div>

              {/* Preset Quick Buttons */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Quick Select Presets
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { label: '11', val: 11 },
                    { label: '15', val: 15 },
                    { label: '18', val: 18 },
                    { label: '20', val: 20 },
                    { label: '25', val: 25 },
                  ].map((p) => {
                    const isSelected = totalPlayersInput === p.val;
                    return (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setTotalPlayersInput(p.val)}
                        className={`py-2 rounded-xl text-xs font-mono font-bold transition-all border ${
                          isSelected
                            ? 'bg-sky-400 text-slate-950 font-black border-sky-400 shadow-md shadow-sky-400/20'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {p.label}P
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Apply to All Teams Toggle */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/40 border border-slate-700/60 cursor-pointer hover:bg-slate-800/60 transition-colors">
                <input
                  type="checkbox"
                  checked={applyPlayersToAll}
                  onChange={(e) => setApplyPlayersToAll(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-sky-500 focus:ring-sky-400 bg-slate-700 border-slate-600 accent-sky-500"
                />
                <div className="flex-1 text-xs">
                  <span className="font-bold text-slate-200 block">
                    Update all franchise teams immediately
                  </span>
                  <span className="text-slate-400 text-[11px] block mt-0.5">
                    When enabled, all teams will have their squad limit updated to this amount. Existing acquired players are retained, and bidding eligibility will be locked once a team reaches this roster limit.
                  </span>
                </div>
              </label>

              {/* Note */}
              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-300 flex items-start gap-2">
                <Sliders className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  You can also edit individual team squad limits anytime using the <strong>Edit Teams</strong> button in the header.
                </p>
              </div>

              {/* Form Actions */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsTotalPlayersModalOpen(false)}
                  disabled={isApplyingTotalPlayers}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyTotalPlayers(Number(totalPlayersInput), applyPlayersToAll)}
                  disabled={isApplyingTotalPlayers || !totalPlayersInput || totalPlayersInput <= 0}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider transition-all shadow-lg shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Users className="w-4 h-4 fill-slate-950" />
                  <span>{isApplyingTotalPlayers ? 'Applying...' : 'Apply Squad Limit'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Per-Tournament Limits & Waiting List Modal */}
      {isTournamentLimitsModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base text-white">
                    Tournament Capacity &amp; Waiting List Limits
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Set Total Players, Lock-in Count (Confirmed), and Waiting List Limit per tournament
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTournamentLimitsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTournamentLimits} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Select Tournament
                </label>
                <select
                  value={limitsTournamentId}
                  onChange={(e) => handleSelectLimitsTournament(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {formatTournamentName(t.name)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Total Players
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 120"
                    value={limitsMaxPlayers}
                    onChange={(e) => setLimitsMaxPlayers(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-amber-400"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">Blank = unlimited</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1.5">
                    Lock-in Count
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 80"
                    value={limitsLockInCount}
                    onChange={(e) => setLimitsLockInCount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-emerald-400"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">Max confirmed slots</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                    Waiting List Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 40"
                    value={limitsWaitingListLimit}
                    onChange={(e) => setLimitsWaitingListLimit(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-amber-400"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">Blank = up to Total</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-300 leading-relaxed">
                Example: Set <strong>Lock-in Count = 80</strong>. First 80 players go into the <strong>Confirmed List</strong>; post that, all new players automatically go into the <strong>Waiting List</strong>. Leave Waiting List Limit blank for unlimited waitlist (or set a cap if desired). Deleting a Confirmed player automatically moves #1 from Waiting List into Confirmed.
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsTournamentLimitsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTournamentLimits}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-black uppercase tracking-wider shadow-lg shadow-amber-500/25 disabled:opacity-50"
                >
                  {isSavingTournamentLimits ? 'Saving...' : 'Save Limits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Team Purchased Squad & Sales Editor Modal */}
      <TeamRosterModal
        teamId={viewingTeamId}
        onClose={() => setViewingTeamId(null)}
        onFeedback={showFeedback}
      />

      {/* Modal 7: Per-Tournament Bid Increment Slab Rules */}
      {isSlabsModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-purple-500/40 shadow-2xl p-6 relative max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-800 gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/40 text-purple-400 flex items-center justify-center shrink-0">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Bid Increment Slab Rules
                  </h3>
                  <p className="text-xs text-slate-400">
                    Set custom bid step increases by price range for each tournament
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSlabsModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveIncrementSlabs} className="overflow-y-auto py-4 space-y-5 flex-1 pr-1">
              {/* Tournament Selector */}
              {tournaments.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Select Tournament to Configure
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {tournaments.map((t) => {
                      const isSel = t.id === (slabsTargetTournamentId || activeAuctionTournamentId);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSlabsTargetTournamentId(t.id);
                            loadSlabsIntoDraft(t.id);
                          }}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-display font-bold transition-all cursor-pointer ${
                            isSel
                              ? 'bg-purple-500/25 border-purple-400 text-white shadow-sm'
                              : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          {formatTournamentName(t.name)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Presets */}
              <div className="p-3.5 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-purple-300">
                  Quick Presets
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBoundedSlabs([]);
                      setDraftFinalIncrement(10000);
                      setSlabsError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-purple-500/25 border border-slate-700 hover:border-purple-400/50 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                  >
                    ₹10,000 Flat (All Bids)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBoundedSlabs([
                        { upTo: 100000, increment: 10000 },
                      ]);
                      setDraftFinalIncrement(25000);
                      setSlabsError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-purple-500/25 border border-slate-700 hover:border-purple-400/50 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                  >
                    &lt;₹1L: +₹10K • ₹1L+: +₹25K
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBoundedSlabs([
                        { upTo: 100000, increment: 10000 },
                        { upTo: 500000, increment: 25000 },
                      ]);
                      setDraftFinalIncrement(50000);
                      setSlabsError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-purple-500/25 border border-slate-700 hover:border-purple-400/50 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                  >
                    &lt;₹1L: +₹10K • ₹1L–5L: +₹25K • ₹5L+: +₹50K
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBoundedSlabs([
                        { upTo: 100000, increment: 10000 },
                      ]);
                      setDraftFinalIncrement(50000);
                      setSlabsError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-purple-500/25 border border-slate-700 hover:border-purple-400/50 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                  >
                    &lt;₹1L: +₹10K • ₹1L+: +₹50K
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBoundedSlabs(
                        defaultSlabsFallback
                          .filter((s) => s.upTo !== null)
                          .map((s) => ({ upTo: s.upTo as number, increment: s.increment }))
                      );
                      setDraftFinalIncrement(10000000);
                      setSlabsError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-purple-500/25 border border-slate-700 hover:border-purple-400/50 text-xs font-bold text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                  >
                    Restore System Defaults
                  </button>
                </div>
              </div>

              {/* Slab Rows Editor */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Price Range Tiers
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const lastBound = draftBoundedSlabs[draftBoundedSlabs.length - 1]?.upTo || 0;
                      const nextBound = lastBound === 0 ? 100000 : lastBound + 100000;
                      const nextStep = draftBoundedSlabs[draftBoundedSlabs.length - 1]?.increment || 10000;
                      setDraftBoundedSlabs((prev) => [...prev, { upTo: nextBound, increment: nextStep }]);
                      setSlabsError(null);
                    }}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Slab Tier</span>
                  </button>
                </div>

                {draftBoundedSlabs.map((row, idx) => {
                  const lowerBound = idx === 0 ? 0 : draftBoundedSlabs[idx - 1].upTo;
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-2xl bg-slate-800/50 border border-slate-700/80"
                    >
                      <div className="sm:col-span-3">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Range #{idx + 1}
                        </span>
                        <span className="text-xs font-mono font-bold text-slate-200">
                          {formatCurrency(lowerBound)} →
                        </span>
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                          When Bid Is Below (&lt; INR)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={row.upTo}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBoundedSlabs((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, upTo: val } : item))
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-purple-400"
                        />
                        <span className="text-[10px] text-purple-300 font-mono">
                          &lt; {formatCurrency(Number(row.upTo) || 0)}
                        </span>
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[10px] uppercase font-bold text-emerald-400 mb-1">
                          Increase Bid By (+ INR)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={row.increment}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBoundedSlabs((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, increment: val } : item))
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs font-bold focus:outline-none focus:border-emerald-400"
                        />
                        <span className="text-[10px] text-emerald-400 font-mono">
                          +{formatCurrency(Number(row.increment) || 0)}
                        </span>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBoundedSlabs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="Remove this price tier"
                          className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Final Unlimited Catch-All Tier */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-2xl bg-purple-950/25 border border-purple-500/40">
                  <div className="sm:col-span-7">
                    <span className="text-[10px] uppercase font-bold text-purple-300 block">
                      Final Tier (All Higher Bids)
                    </span>
                    <span className="text-xs font-mono font-bold text-white">
                      {draftBoundedSlabs.length > 0
                        ? `${formatCurrency(draftBoundedSlabs[draftBoundedSlabs.length - 1].upTo)} & Above`
                        : 'All Bid Amounts (Flat Increment)'}
                    </span>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-[10px] uppercase font-bold text-emerald-400 mb-1">
                      Increase Bid By (+ INR)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={draftFinalIncrement}
                      onChange={(e) => setDraftFinalIncrement(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs font-bold focus:outline-none focus:border-emerald-400"
                    />
                    <span className="text-[10px] text-emerald-400 font-mono">
                      +{formatCurrency(Number(draftFinalIncrement) || 0)}
                    </span>
                  </div>
                </div>
              </div>

              {slabsError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 font-semibold">
                  {slabsError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsSlabsModalOpen(false)}
                  disabled={isSavingSlabs}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSlabs}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-display font-black uppercase tracking-wider shadow-lg shadow-purple-500/25 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingSlabs ? 'Saving...' : 'Save Slab Rules'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 8: Master Admin & Manager Email Access Control */}
      {isAccessModalOpen && isMasterAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-indigo-500/40 shadow-2xl p-6 relative max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-800 gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-white">
                    Master Admin &amp; Manager Email Access
                  </h3>
                  <p className="text-xs text-slate-400">
                    Grant Email + Password access alongside the Master Passcode login
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAccessModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-5 flex-1 pr-1">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
                <strong>Dual Login Enabled:</strong> Your Master Passcode login always stays active. Any email added below can sign in on the <strong>Email Sign-In</strong> tab as either <strong>Master Admin</strong> (same full control as Master Passcode) or <strong>Manager</strong> (can manage players/waitlist, CSV download, and Franchise / Live Bidding only — without Reset Sales, Tournament Rules/Limits, or Edit Teams).
              </div>

              {/* Add / Update Email Account Form */}
              <form onSubmit={handleGrantEmailAccess} className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/80 space-y-3.5">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  Grant or Update Email Access
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Email ID *
                    </label>
                    <input
                      type="email"
                      required
                      value={accessFormEmail}
                      onChange={(e) => setAccessFormEmail(e.target.value)}
                      placeholder="manager@example.com"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={accessFormName}
                      onChange={(e) => setAccessFormName(e.target.value)}
                      placeholder="e.g. Rishi / Co-Organizer"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Access Level *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAccessFormRole('MASTER_ADMIN')}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                          accessFormRole === 'MASTER_ADMIN'
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        Master Admin
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccessFormRole('MANAGER')}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                          accessFormRole === 'MANAGER'
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        Manager
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Password (min 4 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={accessFormPassword}
                      onChange={(e) => setAccessFormPassword(e.target.value)}
                      placeholder="Set login password..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                {accessError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 font-semibold space-y-2.5">
                    <div>{accessError}</div>
                    {needsMasterReauth && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="password"
                          value={inlineMasterPasscode}
                          onChange={(e) => setInlineMasterPasscode(e.target.value)}
                          placeholder="Enter Master Passcode to unlock..."
                          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-400/50 text-white text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleInlineMasterVerify}
                          disabled={isVerifyingInlineMaster}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase cursor-pointer disabled:opacity-50"
                        >
                          {isVerifyingInlineMaster ? 'Verifying...' : 'Confirm Master Passcode'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingAccount}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-display font-black uppercase tracking-wider shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isSavingAccount ? 'Saving...' : 'Save Email Access'}</span>
                  </button>
                </div>
              </form>

              {/* Existing Email Accounts List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Authorized Email Accounts ({accessAccounts.length})
                  </span>
                </div>

                {isLoadingAccounts ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Loading authorized email accounts...
                  </div>
                ) : accessAccounts.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 rounded-2xl border border-dashed border-slate-800">
                    No email accounts added yet. Add a Master Admin or Manager email above.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {accessAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className={`p-3.5 rounded-2xl border space-y-2.5 ${
                          acc.isActive
                            ? 'bg-slate-800/50 border-slate-700'
                            : 'bg-slate-900/50 border-slate-800 opacity-70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-white truncate">
                                {acc.email}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                  acc.role === 'MASTER_ADMIN'
                                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                    : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                                }`}
                              >
                                {acc.role === 'MASTER_ADMIN' ? 'Master Admin' : 'Manager'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  acc.isActive
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {acc.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            {acc.name && (
                              <div className="text-[11px] text-slate-400 mt-0.5">{acc.name}</div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAccount(acc.id, {
                                  role: acc.role === 'MASTER_ADMIN' ? 'MANAGER' : 'MASTER_ADMIN',
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                            >
                              Make {acc.role === 'MASTER_ADMIN' ? 'Manager' : 'Master'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateAccount(acc.id, { isActive: !acc.isActive })}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                            >
                              {acc.isActive ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResettingPasswordId(resettingPasswordId === acc.id ? null : acc.id);
                                setResetPasswordValue('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer"
                            >
                              Password
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccessAccount(acc)}
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 cursor-pointer"
                              title="Remove account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {resettingPasswordId === acc.id && (
                          <div className="flex items-center gap-2 pt-2 border-t border-slate-700/60">
                            <input
                              type="password"
                              value={resetPasswordValue}
                              onChange={(e) => setResetPasswordValue(e.target.value)}
                              placeholder="New password (min 4 chars)..."
                              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAccount(acc.id, { password: resetPasswordValue })
                              }
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                            >
                              Update
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
