import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import confetti from 'canvas-confetti';
import {
  LiveStateSnapshot,
  LiveBidDelta,
  BidLedgerEntry,
  Team,
  Player,
  BidIncrementSlab,
  AccessRole,
} from '../types';

import { ParsedCsvPlayerRow } from '../utils/csvExport';

interface AuctionContextType {
  snapshot: LiveStateSnapshot | null;
  isConnected: boolean;
  activeTeamId: string;
  setActiveTeamId: (id: string) => void;
  lastLatencyMs: number | null;
  hammerNotification: { phase: string; message: string } | null;
  // Actions
  placeBid: (
    playerId: string,
    teamId: string,
    amount: number
  ) => Promise<{ success: boolean; reason?: string; latencyMs?: number }>;
  selectPlayer: (playerId: string) => Promise<{ success: boolean; message: string }>;
  startBidding: (timerSeconds?: number) => Promise<{ success: boolean; message: string }>;
  hammerStrike: (
    action: 'GOING_1' | 'GOING_2' | 'SOLD' | 'UNSOLD'
  ) => Promise<{ success: boolean; message: string }>;
  togglePause: () => Promise<{ success: boolean }>;
  resetAuction: () => Promise<{ success: boolean }>;
  updateTeam: (
    teamId: string,
    updates: { name?: string; code?: string; logo?: string; totalPurse?: number; maxSlots?: number }
  ) => Promise<{ success: boolean; message: string }>;
  addNewTeam: (
    data: {
      name: string;
      code?: string;
      logo?: string;
      primaryColor?: string;
      secondaryColor?: string;
      totalPurse?: number;
      maxSlots?: number;
      tournamentId?: string;
    }
  ) => Promise<{ success: boolean; message: string; team?: Team }>;
  deleteTeam: (teamId: string) => Promise<{ success: boolean; message: string }>;
  updatePlayer: (
    playerId: string,
    updates: {
      name?: string;
      role?: any;
      basePrice?: number;
      country?: string;
      villageName?: string;
      contactNumber?: string;
      alternateNumber?: string;
      tournamentId?: string;
      tournamentName?: string;
      avatarUrl?: string;
    }
  ) => Promise<{ success: boolean; message: string }>;
  addNewPlayer: (
    data: {
      name: string;
      age?: number;
      contactNumber?: string;
      alternateNumber?: string;
      email?: string;
      city?: string;
      villageName?: string;
      tournamentId?: string;
      tournamentName?: string;
      role: any;
      country?: string;
      isOverseas?: boolean;
      basePrice: number;
      avatarUrl?: string;
      stats?: any;
      source?: 'registration' | 'admin';
      registrationStatus?: 'CONFIRMED' | 'WAITING';
    }
  ) => Promise<{ success: boolean; message: string; player?: Player; waitlistPosition?: number }>;
  deletePlayer: (playerId: string) => Promise<{ success: boolean; message: string; promotedPlayer?: Player | null }>;
  importPlayersCsv: (
    players: ParsedCsvPlayerRow[]
  ) => Promise<{
    success: boolean;
    importedCount?: number;
    skippedCount?: number;
    failedCount?: number;
    message: string;
  }>;
  promotePlayer: (playerId: string) => Promise<{ success: boolean; message: string; player?: Player }>;
  requeuePlayer: (playerId: string) => Promise<{ success: boolean; message: string; player?: Player }>;
  updatePlayerSale: (
    playerId: string,
    updates: { soldPrice?: number; winningTeamId?: string }
  ) => Promise<{ success: boolean; message: string; player?: Player }>;
  assignPlayerToTeam: (
    playerId: string,
    updates: { teamId: string; soldPrice?: number }
  ) => Promise<{ success: boolean; message: string; player?: Player }>;
  undoLastBid: () => Promise<{ success: boolean; message: string }>;
  editCurrentBid: (updates: { bidAmount?: number; teamId?: string }) => Promise<{ success: boolean; message: string }>;
  resetAuctionSalesOnly: (tournamentId?: string) => Promise<{ success: boolean; resetCount?: number; message: string }>;
  setActiveTournament: (
    tournamentId: string
  ) => Promise<{ success: boolean; activeTournamentId?: string; message: string }>;
  clearAllPlayers: () => Promise<{ success: boolean; message: string; removedCount?: number }>;
  setCommonMinBasePrice: (
    amount: number,
    applyToAll?: boolean,
    tournamentId?: string
  ) => Promise<{ success: boolean; message: string; minBasePrice: number; affectedCount: number }>;
  setMaxPursePerTeam: (
    amount: number,
    applyToAll?: boolean,
    tournamentId?: string
  ) => Promise<{ success: boolean; message: string; maxPursePerTeam: number; affectedCount: number }>;
  setTotalPlayersPerTeam: (
    slots: number,
    applyToAll?: boolean,
    tournamentId?: string
  ) => Promise<{ success: boolean; message: string; totalPlayersPerTeam: number; affectedCount: number }>;
  setIncrementSlabs: (
    slabs: BidIncrementSlab[],
    tournamentId?: string
  ) => Promise<{ success: boolean; message: string; incrementSlabs?: BidIncrementSlab[]; tournamentId?: string }>;
  setRegistrationOpen: (
    isOpen: boolean
  ) => Promise<{ success: boolean; isRegistrationOpen: boolean; message: string }>;
  formatCurrency: (amount: number) => string;
  isAdmin: boolean;
  setIsAdmin: (val: boolean) => void;
  adminRole: AccessRole;
  adminEmail: string | null;
  adminToken: string | null;
  setAdminAuth: (auth: {
    authenticated: boolean;
    role?: AccessRole;
    email?: string | null;
    token?: string | null;
  }) => void;
  adminPreviewAsPlayer: boolean;
  setAdminPreviewAsPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  isEffectiveAdmin: boolean;
}

const AuctionContext = createContext<AuctionContextType | null>(null);

// Web Audio API synthesizers for instant sound cues with 0 asset latency
class AudioEffects {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  // High ping tone for valid bids
  playBidBeep() {
    const ctx = this.getContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12); // E6
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  }

  // Wooden gavel strike resonance for hammer calls
  playGavelStrike() {
    const ctx = this.getContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  }

  // Celebratory fanfare for SOLD
  playSoldFanfare() {
    const ctx = this.getContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = ctx.currentTime + idx * 0.08;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.35);
    });
  }
}

const audioEffects = new AudioEffects();

const getApiBase = () => {
  if (typeof window === 'undefined') return '';
  return window.location.port === '5173'
    ? `${window.location.protocol}//${window.location.hostname}:4000`
    : '';
};

export const AuctionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<LiveStateSnapshot | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [activeTeamId, setActiveTeamId] = useState<string>('team-mi');
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [hammerNotification, setHammerNotification] = useState<{
    phase: string;
    message: string;
  } | null>(null);

  // Admin authentication & preview state
  const [isAdmin, setIsAdminState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('auctioneer_authenticated') === 'true';
  });
  const [adminRole, setAdminRole] = useState<AccessRole>(() => {
    if (typeof window === 'undefined') return 'MASTER_ADMIN';
    return sessionStorage.getItem('auctioneer_role') === 'MANAGER' ? 'MANAGER' : 'MASTER_ADMIN';
  });
  const [adminEmail, setAdminEmail] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('auctioneer_email') || null;
  });
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('auctioneer_token') || null;
  });
  const [adminPreviewAsPlayer, setAdminPreviewAsPlayer] = useState<boolean>(false);

  const setAdminAuth = useCallback(
    (auth: {
      authenticated: boolean;
      role?: AccessRole;
      email?: string | null;
      token?: string | null;
    }) => {
      const nextRole: AccessRole = auth.role === 'MANAGER' ? 'MANAGER' : 'MASTER_ADMIN';
      const nextEmail = auth.email || null;
      const nextToken = auth.token || null;

      setIsAdminState(auth.authenticated);
      setAdminRole(auth.authenticated ? nextRole : 'MASTER_ADMIN');
      setAdminEmail(auth.authenticated ? nextEmail : null);
      setAdminToken(auth.authenticated ? nextToken : null);

      if (typeof window !== 'undefined') {
        if (auth.authenticated) {
          sessionStorage.setItem('auctioneer_authenticated', 'true');
          sessionStorage.setItem('auctioneer_role', nextRole);
          if (nextEmail) sessionStorage.setItem('auctioneer_email', nextEmail);
          else sessionStorage.removeItem('auctioneer_email');
          if (nextToken) sessionStorage.setItem('auctioneer_token', nextToken);
          else sessionStorage.removeItem('auctioneer_token');
        } else {
          sessionStorage.removeItem('auctioneer_authenticated');
          sessionStorage.removeItem('auctioneer_role');
          sessionStorage.removeItem('auctioneer_email');
          sessionStorage.removeItem('auctioneer_token');
        }
      }
    },
    []
  );

  const setIsAdmin = useCallback(
    (val: boolean) => {
      if (!val) {
        setAdminAuth({ authenticated: false });
      } else {
        setAdminAuth({ authenticated: true, role: adminRole, email: adminEmail, token: adminToken });
      }
    },
    [adminEmail, adminRole, adminToken, setAdminAuth]
  );

  useEffect(() => {
    if (!isAdmin) return;
    if (!adminToken) {
      // Clear legacy tokenless sessions from before Access Control so user gets a signed token
      setAdminAuth({ authenticated: false });
      return;
    }
    fetch(`${getApiBase()}/api/admin/session`, {
      headers: { 'x-admin-token': adminToken },
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          setAdminAuth({ authenticated: false });
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data?.valid && data.role) {
            setAdminAuth({
              authenticated: true,
              role: data.role,
              email: data.email || null,
              token: adminToken,
            });
          }
        }
      })
      .catch(() => {});
  }, [isAdmin, adminToken, setAdminAuth]);

  const isEffectiveAdmin = isAdmin && !adminPreviewAsPlayer;

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let isDisposed = false;
    let receivedSocketSnapshot = false;
    let currentPlayerIdOnClient: string | null = null;

    const applySnapshot = (nextSnapshot: LiveStateSnapshot) => {
      currentPlayerIdOnClient = nextSnapshot.currentPlayer?.id ?? null;
      setSnapshot(nextSnapshot);
      if (nextSnapshot.teams && nextSnapshot.teams.length > 0) {
        setActiveTeamId((prev) => {
          const exists = nextSnapshot.teams.some((t) => t.id === prev);
          return exists ? prev : nextSnapshot.teams[0].id;
        });
      }
    };

    // Fetch initial snapshot immediately over HTTP so views don't wait for Socket.IO handshake
    fetch(`${getApiBase()}/api/snapshot`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((initialSnapshot: LiveStateSnapshot | null) => {
        if (!isDisposed && initialSnapshot && !receivedSocketSnapshot) {
          applySnapshot(initialSnapshot);
        }
      })
      .catch(() => {});

    // Connect to backend (using proxy, dynamic hostname on LAN, or same-origin on port 4000)
    const backendUrl = window.location.port === '5173'
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : '/';
    const socket = io(backendUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('auction:state_update', (newSnapshot: LiveStateSnapshot) => {
      receivedSocketSnapshot = true;
      applySnapshot(newSnapshot);
    });

    socket.on('bid:accepted', (payload: { bid: BidLedgerEntry; snapshot: LiveStateSnapshot }) => {
      receivedSocketSnapshot = true;
      applySnapshot(payload.snapshot);
      audioEffects.playBidBeep();
    });

    socket.on('bid:delta', (delta: LiveBidDelta) => {
      receivedSocketSnapshot = true;
      if (currentPlayerIdOnClient !== delta.playerId) {
        fetch(`${getApiBase()}/api/snapshot`, { cache: 'no-store' })
          .then((res) => (res.ok ? res.json() : null))
          .then((fresh: LiveStateSnapshot | null) => {
            if (!isDisposed && fresh) {
              applySnapshot(fresh);
            }
          })
          .catch(() => {});
        return;
      }

      setSnapshot((prev) => {
        if (!prev || !prev.currentPlayer || prev.currentPlayer.id !== delta.playerId) {
          return prev;
        }
        const nextCurrentPlayer: Player = {
          ...prev.currentPlayer,
          currentBid: delta.currentBid,
          currentHighBidderId: delta.currentHighBidderId,
        };
        let nextBidHistory = prev.bidHistory;
        if (delta.bidHistory !== undefined) {
          nextBidHistory = delta.bidHistory;
        } else if (delta.bid) {
          const incomingBid = delta.bid;
          const alreadyExists = prev.bidHistory.some((b) => b.id === incomingBid.id);
          nextBidHistory = alreadyExists ? prev.bidHistory : [...prev.bidHistory, incomingBid];
        }
        return {
          ...prev,
          session: {
            ...prev.session,
            ...delta.sessionPatch,
          },
          currentPlayer: nextCurrentPlayer,
          currentHighBid: delta.sessionPatch.lastHighBid,
          nextMinimumBid: delta.nextMinimumBid,
          nextIncrement: delta.nextIncrement,
          bidHistory: nextBidHistory,
        };
      });

      if (delta.bid) {
        audioEffects.playBidBeep();
      }
    });

    socket.on(
      'hammer:tick',
      (payload: { phase: string; message: string; timestamp: number }) => {
        setHammerNotification({ phase: payload.phase, message: payload.message });
        audioEffects.playGavelStrike();

        if (payload.phase === 'SOLD') {
          audioEffects.playSoldFanfare();
          try {
            confetti({
              particleCount: 120,
              spread: 80,
              origin: { y: 0.6 },
              colors: ['#fbbf24', '#38bdf8', '#10b981', '#f43f5e'],
            });
          } catch {
            // Confetti optional
          }
        }

        setTimeout(() => {
          setHammerNotification(null);
        }, 4000);
      }
    );

    return () => {
      isDisposed = true;
      socket.disconnect();
    };
  }, []);

  // Format INR Currency nicely (₹ Crores & Lakhs)
  const formatCurrency = useCallback((amount: number): string => {
    if (amount >= 10000000) {
      const cr = amount / 10000000;
      return `₹${cr.toFixed(2)} Cr`;
    } else if (amount >= 100000) {
      const lk = amount / 100000;
      return `₹${lk.toFixed(2)} Lakh`;
    }
    return `₹${amount.toLocaleString('en-IN')}`;
  }, []);

  const placeBid = useCallback(
    async (playerId: string, teamId: string, amount: number) => {
      if (!socketRef.current) return { success: false, reason: 'Socket not connected' };
      const start = performance.now();

      return new Promise<{ success: boolean; reason?: string; latencyMs?: number }>((resolve) => {
        socketRef.current?.emit(
          'franchise:place_bid',
          { playerId, teamId, bidAmount: amount },
          (response: any) => {
            const clientLatency = Math.round(performance.now() - start);
            setLastLatencyMs(clientLatency);
            resolve({ ...response, latencyMs: clientLatency });
          }
        );
      });
    },
    []
  );

  const selectPlayer = useCallback(async (playerId: string) => {
    if (!socketRef.current) return { success: false, message: 'Socket not connected' };
    return new Promise<{ success: boolean; message: string }>((resolve) => {
      socketRef.current?.emit('auctioneer:select_player', { playerId }, resolve);
    });
  }, []);

  const startBidding = useCallback(async (timerSeconds: number = 20) => {
    if (!socketRef.current) return { success: false, message: 'Socket not connected' };
    return new Promise<{ success: boolean; message: string }>((resolve) => {
      socketRef.current?.emit('auctioneer:start_bidding', { timerSeconds }, resolve);
    });
  }, []);

  const hammerStrike = useCallback(
    async (action: 'GOING_1' | 'GOING_2' | 'SOLD' | 'UNSOLD') => {
      if (!socketRef.current) return { success: false, message: 'Socket not connected' };
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        socketRef.current?.emit('auctioneer:hammer_strike', { action }, resolve);
      });
    },
    []
  );

  const togglePause = useCallback(async () => {
    if (!socketRef.current) return { success: false };
    return new Promise<{ success: boolean }>((resolve) => {
      socketRef.current?.emit('auctioneer:toggle_pause', {}, resolve);
    });
  }, []);

  const resetAuction = useCallback(async () => {
    if (!socketRef.current) return { success: false };
    return new Promise<{ success: boolean }>((resolve) => {
      socketRef.current?.emit('auctioneer:reset', {}, resolve);
    });
  }, []);

  const updateTeam = useCallback(
    async (
      teamId: string,
      updates: { name?: string; code?: string; logo?: string; totalPurse?: number; maxSlots?: number }
    ) => {
      if (!socketRef.current) return { success: false, message: 'Socket not connected' };
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        socketRef.current?.emit(
          'auctioneer:update_team',
          { teamId, ...updates },
          resolve
        );
      });
    },
    []
  );

  const addNewTeam = useCallback(
    async (data: {
      name: string;
      code?: string;
      logo?: string;
      primaryColor?: string;
      secondaryColor?: string;
      totalPurse?: number;
      maxSlots?: number;
      tournamentId?: string;
    }) => {
      if (!socketRef.current) return { success: false, message: 'Socket not connected' };
      return new Promise<{ success: boolean; message: string; team?: Team }>((resolve) => {
        socketRef.current?.emit('auctioneer:add_team', data, resolve);
      });
    },
    []
  );

  const deleteTeam = useCallback(
    async (teamId: string) => {
      if (!socketRef.current) return { success: false, message: 'Socket not connected' };
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        socketRef.current?.emit('auctioneer:delete_team', { teamId }, resolve);
      });
    },
    []
  );

  const updatePlayer = useCallback(
    async (
      playerId: string,
      updates: {
        name?: string;
        role?: any;
        basePrice?: number;
        country?: string;
        villageName?: string;
        contactNumber?: string;
        alternateNumber?: string;
        tournamentId?: string;
        tournamentName?: string;
        avatarUrl?: string;
      }
    ) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(`${getApiBase()}/api/players/${encodeURIComponent(playerId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
          signal: controller.signal,
        });
        const data = await res.json();
        return data;
      } catch (err: any) {
        return {
          success: false,
          message:
            err?.name === 'AbortError'
              ? 'Request timed out. Please check your connection and try again.'
              : err?.message || 'Failed to update player',
        };
      } finally {
        clearTimeout(timer);
      }
    },
    []
  );

  const addNewPlayer = useCallback(
    async (data: {
      name: string;
      age?: number;
      contactNumber?: string;
      alternateNumber?: string;
      email?: string;
      city?: string;
      villageName?: string;
      tournamentId?: string;
      tournamentName?: string;
      role: any;
      country?: string;
      isOverseas?: boolean;
      basePrice: number;
      avatarUrl?: string;
      stats?: any;
      source?: 'registration' | 'admin';
      registrationStatus?: 'CONFIRMED' | 'WAITING';
    }) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(`${getApiBase()}/api/players`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          signal: controller.signal,
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          return {
            success: false,
            message: `Server error (${res.status}): ${text || 'Please try again.'}`,
          };
        }
        return await res.json();
      } catch (err: any) {
        return {
          success: false,
          message:
            err?.name === 'AbortError'
              ? 'Registration timed out. If uploading a large photo, please try again.'
              : err?.message || 'Unable to connect to server. Please try again.',
        };
      } finally {
        clearTimeout(timer);
      }
    },
    []
  );

  const importPlayersCsv = useCallback(async (players: ParsedCsvPlayerRow[]) => {
    try {
      const res = await fetch(`${getApiBase()}/api/players/import-csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ players }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return { success: false, message: `Import failed (${res.status}): ${text || 'Server error'}` };
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to connect to server for CSV import.' };
    }
  }, []);

  const deletePlayer = useCallback(
    async (playerId: string) => {
      if (!socketRef.current) {
        return { success: false, message: 'Socket not connected' };
      }
      return new Promise<{ success: boolean; message: string; promotedPlayer?: Player | null }>((resolve) => {
        socketRef.current?.emit('auctioneer:delete_player', { playerId }, resolve);
      });
    },
    []
  );

  const promotePlayer = useCallback(async (playerId: string) => {
    if (socketRef.current?.connected) {
      return new Promise<{ success: boolean; message: string; player?: Player }>((resolve) => {
        socketRef.current?.emit('auctioneer:promote_player', { playerId }, resolve);
      });
    }
    try {
      const res = await fetch(`${getApiBase()}/api/players/${encodeURIComponent(playerId)}/promote`, {
        method: 'POST',
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to promote player' };
    }
  }, []);

  const requeuePlayer = useCallback(async (playerId: string) => {
    try {
      const res = await fetch(`${getApiBase()}/api/players/${encodeURIComponent(playerId)}/requeue`, {
        method: 'POST',
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to revert player back to queue.' };
    }
  }, []);

  const updatePlayerSale = useCallback(
    async (playerId: string, updates: { soldPrice?: number; winningTeamId?: string }) => {
      try {
        const res = await fetch(`${getApiBase()}/api/players/${encodeURIComponent(playerId)}/sale`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
        });
        return await res.json();
      } catch (err: any) {
        return { success: false, message: err?.message || 'Failed to update player sale details.' };
      }
    },
    []
  );

  const assignPlayerToTeam = useCallback(
    async (playerId: string, updates: { teamId: string; soldPrice?: number }) => {
      try {
        const res = await fetch(`${getApiBase()}/api/players/${encodeURIComponent(playerId)}/assign-team`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
        });
        return await res.json();
      } catch (err: any) {
        return { success: false, message: err?.message || 'Failed to assign player to team.' };
      }
    },
    []
  );

  const undoLastBid = useCallback(async () => {
    if (socketRef.current?.connected) {
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        socketRef.current?.emit('auctioneer:undo_bid', {}, resolve);
      });
    }
    try {
      const res = await fetch(`${getApiBase()}/api/auction/undo-bid`, { method: 'POST' });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to undo last bid.' };
    }
  }, []);

  const editCurrentBid = useCallback(async (updates: { bidAmount?: number; teamId?: string }) => {
    if (socketRef.current?.connected) {
      return new Promise<{ success: boolean; message: string }>((resolve) => {
        socketRef.current?.emit('auctioneer:edit_bid', updates, resolve);
      });
    }
    try {
      const res = await fetch(`${getApiBase()}/api/auction/current-bid`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to update live bid.' };
    }
  }, []);

  const resetAuctionSalesOnly = useCallback(async (tournamentId?: string) => {
    try {
      const res = await fetch(`${getApiBase()}/api/auction/reset-sales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to clear auction sales.' };
    }
  }, []);

  const setActiveTournament = useCallback(async (tournamentId: string) => {
    try {
      const res = await fetch(`${getApiBase()}/api/auction/active-tournament`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to switch tournament.' };
    }
  }, []);

  const clearAllPlayers = useCallback(async () => {
    if (!socketRef.current) {
      return { success: false, message: 'Socket not connected' };
    }
    return new Promise<{ success: boolean; message: string; removedCount?: number }>((resolve) => {
      socketRef.current?.emit('auctioneer:clear_players', {}, resolve);
    });
  }, []);

  const setCommonMinBasePrice = useCallback(
    async (amount: number, applyToAll: boolean = true, tournamentId?: string) => {
      if (!socketRef.current) {
        return { success: false, message: 'Socket not connected', minBasePrice: 0, affectedCount: 0 };
      }
      return new Promise<{
        success: boolean;
        message: string;
        minBasePrice: number;
        affectedCount: number;
      }>((resolve) => {
        socketRef.current?.emit('auctioneer:set_min_base_price', { amount, applyToAll, tournamentId }, resolve);
      });
    },
    []
  );

  const setMaxPursePerTeam = useCallback(
    async (amount: number, applyToAll: boolean = true, tournamentId?: string) => {
      if (!socketRef.current) {
        return { success: false, message: 'Socket not connected', maxPursePerTeam: 0, affectedCount: 0 };
      }
      return new Promise<{
        success: boolean;
        message: string;
        maxPursePerTeam: number;
        affectedCount: number;
      }>((resolve) => {
        socketRef.current?.emit('auctioneer:set_max_purse', { amount, applyToAll, tournamentId }, resolve);
      });
    },
    []
  );

  const setTotalPlayersPerTeam = useCallback(
    async (slots: number, applyToAll: boolean = true, tournamentId?: string) => {
      if (!socketRef.current) {
        return { success: false, message: 'Socket not connected', totalPlayersPerTeam: 0, affectedCount: 0 };
      }
      return new Promise<{
        success: boolean;
        message: string;
        totalPlayersPerTeam: number;
        affectedCount: number;
      }>((resolve) => {
        socketRef.current?.emit('auctioneer:set_total_players', { slots, applyToAll, tournamentId }, resolve);
      });
    },
    []
  );

  const setIncrementSlabs = useCallback(
    async (slabs: BidIncrementSlab[], tournamentId?: string) => {
      if (socketRef.current?.connected) {
        return new Promise<{
          success: boolean;
          message: string;
          incrementSlabs?: BidIncrementSlab[];
          tournamentId?: string;
        }>((resolve) => {
          socketRef.current?.emit('auctioneer:set_increment_slabs', { slabs, tournamentId }, resolve);
        });
      }
      try {
        const res = await fetch(`${getApiBase()}/api/settings/increment-slabs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slabs, tournamentId }),
        });
        return await res.json();
      } catch (err: any) {
        return { success: false, message: err?.message || 'Unable to update increment slabs.' };
      }
    },
    []
  );

  const setRegistrationOpen = useCallback(async (isOpen: boolean) => {
    const applyLocalFlag = (nextOpen: boolean) => {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              session: {
                ...prev.session,
                isRegistrationOpen: nextOpen,
              },
            }
          : prev
      );
    };

    if (socketRef.current?.connected) {
      return new Promise<{ success: boolean; isRegistrationOpen: boolean; message: string }>((resolve) => {
        socketRef.current?.emit(
          'auctioneer:set_registration_open',
          { isOpen },
          (resp: { success: boolean; isRegistrationOpen: boolean; message: string }) => {
            if (resp?.success) applyLocalFlag(resp.isRegistrationOpen);
            resolve(resp);
          }
        );
      });
    }
    try {
      const res = await fetch(`${getApiBase()}/api/settings/registration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOpen }),
      });
      if (!res.ok) {
        return { success: false, isRegistrationOpen: isOpen, message: `Server error (${res.status})` };
      }
      const data = await res.json();
      if (data?.success) applyLocalFlag(data.isRegistrationOpen);
      return data;
    } catch (err: any) {
      return { success: false, isRegistrationOpen: isOpen, message: err?.message || 'Unable to update registration status.' };
    }
  }, []);

  return (
    <AuctionContext.Provider
      value={{
        snapshot,
        isConnected,
        activeTeamId,
        setActiveTeamId,
        lastLatencyMs,
        hammerNotification,
        placeBid,
        selectPlayer,
        startBidding,
        hammerStrike,
        togglePause,
        resetAuction,
        updateTeam,
        addNewTeam,
        deleteTeam,
        updatePlayer,
        addNewPlayer,
        importPlayersCsv,
        deletePlayer,
        promotePlayer,
        requeuePlayer,
        updatePlayerSale,
        assignPlayerToTeam,
        undoLastBid,
        editCurrentBid,
        resetAuctionSalesOnly,
        setActiveTournament,
        clearAllPlayers,
        setCommonMinBasePrice,
        setMaxPursePerTeam,
        setTotalPlayersPerTeam,
        setIncrementSlabs,
        setRegistrationOpen,
        formatCurrency,
        isAdmin,
        setIsAdmin,
        adminRole,
        adminEmail,
        adminToken,
        setAdminAuth,
        adminPreviewAsPlayer,
        setAdminPreviewAsPlayer,
        isEffectiveAdmin,
      }}
    >
      {children}
    </AuctionContext.Provider>
  );
};

export const useAuction = () => {
  const context = useContext(AuctionContext);
  if (!context) {
    throw new Error('useAuction must be used within an AuctionProvider');
  }
  return context;
};
