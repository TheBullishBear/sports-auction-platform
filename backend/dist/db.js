"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseManager = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const rulesEngine_1 = require("./rulesEngine");
const pgStore_1 = require("./pgStore");
// Mutex / Concurrency Lock for Row-Level atomic operations
class AsyncLock {
    locks = new Map();
    async acquire(key) {
        while (this.locks.has(key)) {
            await this.locks.get(key);
        }
        let release = () => { };
        const promise = new Promise((resolve) => {
            release = () => {
                this.locks.delete(key);
                resolve();
            };
        });
        this.locks.set(key, promise);
        return release;
    }
}
class DatabaseManager {
    static instance;
    teams = new Map();
    players = new Map();
    ledger = [];
    session;
    lock = new AsyncLock();
    ledgerFilePath;
    playersFilePath;
    teamsFilePath;
    sessionFilePath;
    pgStore = pgStore_1.PgStore.getInstance();
    playersWriteTimer = null;
    playersWriteInFlight = false;
    playersWritePending = false;
    sessionWriteTimer = null;
    sessionWriteInFlight = false;
    sessionWritePending = false;
    ledgerWriteChain = Promise.resolve();
    constructor() {
        const dataDir = path_1.default.join(__dirname, '..', 'data');
        if (!fs_1.default.existsSync(dataDir)) {
            fs_1.default.mkdirSync(dataDir, { recursive: true });
        }
        this.ledgerFilePath = path_1.default.join(dataDir, 'bidding_ledger.jsonl');
        this.playersFilePath = path_1.default.join(dataDir, 'players_database.json');
        this.teamsFilePath = path_1.default.join(dataDir, 'teams_database.json');
        this.sessionFilePath = path_1.default.join(dataDir, 'session_database.json');
        this.session = {
            id: 'AUCTION-SESSION-2026',
            status: 'IDLE',
            currentPlayerId: null,
            timerSeconds: 20,
            isPaused: false,
            hammerPhase: 0,
            lastBidTimestamp: null,
            lastHighBid: null,
            minBasePrice: 20000000,
            maxPursePerTeam: 1000000000, // Default 100 Cr
            totalPlayersPerTeam: 11, // Default 11 slots
            activeTournamentId: 'rajhans-cup-2027-male',
            tournamentConfigs: {},
            isRegistrationOpen: true,
        };
        this.loadOrSeedDatabase();
    }
    static getInstance() {
        if (!DatabaseManager.instance) {
            DatabaseManager.instance = new DatabaseManager();
        }
        return DatabaseManager.instance;
    }
    // Row-Level Locking on Player and Teams for atomic transactional updates
    async executeBidTransaction(playerId, teamId, operation) {
        // Acquire row-level locks on both the player entity and the team entity
        const releasePlayerLock = await this.lock.acquire(`player:${playerId}`);
        const releaseTeamLock = await this.lock.acquire(`team:${teamId}`);
        try {
            return await operation();
        }
        finally {
            releaseTeamLock();
            releasePlayerLock();
        }
    }
    // Strict Row Lock for Final Hammer Drop (Sold/Unsold)
    async executeHammerTransaction(playerId, operation) {
        const releasePlayerLock = await this.lock.acquire(`player:${playerId}`);
        try {
            return await operation();
        }
        finally {
            releasePlayerLock();
        }
    }
    getSession() {
        return { ...this.session };
    }
    updateSession(partial, fast = false) {
        this.session = { ...this.session, ...partial };
        if (fast) {
            this.scheduleSessionJsonWrite();
            this.pgStore.syncSession({ ...this.session });
        }
        else {
            this.persistSession();
        }
        return { ...this.session };
    }
    scheduleSessionJsonWrite() {
        if (this.sessionWriteTimer) {
            clearTimeout(this.sessionWriteTimer);
        }
        this.sessionWriteTimer = setTimeout(() => {
            this.sessionWriteTimer = null;
            this.flushSessionJsonAsync();
        }, 250);
        if (typeof this.sessionWriteTimer.unref === 'function') {
            this.sessionWriteTimer.unref();
        }
    }
    flushSessionJsonAsync() {
        if (this.sessionWriteInFlight) {
            this.sessionWritePending = true;
            return;
        }
        this.sessionWriteInFlight = true;
        const payload = JSON.stringify(this.session);
        fs_1.default.promises
            .writeFile(this.sessionFilePath, payload, 'utf8')
            .catch((err) => {
            console.error('Failed to write session database asynchronously:', err);
        })
            .finally(() => {
            this.sessionWriteInFlight = false;
            if (this.sessionWritePending) {
                this.sessionWritePending = false;
                this.flushSessionJsonAsync();
            }
        });
    }
    persistSession() {
        if (this.sessionWriteTimer) {
            clearTimeout(this.sessionWriteTimer);
            this.sessionWriteTimer = null;
        }
        try {
            fs_1.default.writeFileSync(this.sessionFilePath, JSON.stringify(this.session, null, 2), 'utf8');
        }
        catch (err) {
            console.error('Failed to write session database to disk:', err);
        }
        this.pgStore.syncSession({ ...this.session });
    }
    getTournamentConfig(tournamentId) {
        const tid = (tournamentId || this.session.activeTournamentId || '').trim();
        const cfg = tid ? this.session.tournamentConfigs?.[tid] : undefined;
        if (cfg) {
            return {
                ...cfg,
                incrementSlabs: cfg.incrementSlabs && cfg.incrementSlabs.length > 0
                    ? cfg.incrementSlabs.map((s) => ({ ...s }))
                    : rulesEngine_1.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s })),
            };
        }
        return {
            minBasePrice: this.session.minBasePrice || 20000000,
            maxPursePerTeam: this.session.maxPursePerTeam || 1000000000,
            totalPlayersPerTeam: this.session.totalPlayersPerTeam || 11,
            incrementSlabs: rulesEngine_1.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s })),
        };
    }
    upsertTournamentConfig(tournamentId, partial) {
        if (!this.session.tournamentConfigs) {
            this.session.tournamentConfigs = {};
        }
        const existing = this.getTournamentConfig(tournamentId);
        const next = { ...existing, ...partial };
        this.session.tournamentConfigs[tournamentId] = next;
        if (!this.session.activeTournamentId || this.session.activeTournamentId === tournamentId) {
            this.session.minBasePrice = next.minBasePrice;
            this.session.maxPursePerTeam = next.maxPursePerTeam;
            this.session.totalPlayersPerTeam = next.totalPlayersPerTeam;
        }
        return next;
    }
    setActiveTournament(tournamentId) {
        const tid = tournamentId.trim();
        const cfg = this.getTournamentConfig(tid);
        this.session.activeTournamentId = tid;
        this.session.minBasePrice = cfg.minBasePrice;
        this.session.maxPursePerTeam = cfg.maxPursePerTeam;
        this.session.totalPlayersPerTeam = cfg.totalPlayersPerTeam;
        this.persistSession();
        return { ...this.session };
    }
    async ensureTournamentTeamsAndConfigs(tournamentIds) {
        if (!Array.isArray(tournamentIds) || tournamentIds.length === 0)
            return;
        const primaryId = tournamentIds.includes('rajhans-cup-2027-male')
            ? 'rajhans-cup-2027-male'
            : tournamentIds[0];
        let teamsChanged = false;
        let sessionChanged = false;
        if (!this.session.tournamentConfigs) {
            this.session.tournamentConfigs = {};
            sessionChanged = true;
        }
        // 1. Migrate legacy untagged teams to the primary tournament (e.g. Male)
        for (const [id, team] of this.teams.entries()) {
            if (!team.tournamentId) {
                this.teams.set(id, { ...team, tournamentId: primaryId });
                teamsChanged = true;
            }
        }
        // 2. Ensure per-tournament configs exist (and backfill default increment slabs if absent)
        for (const tid of tournamentIds) {
            if (!this.session.tournamentConfigs[tid]) {
                this.session.tournamentConfigs[tid] = {
                    minBasePrice: this.session.minBasePrice || 2000000,
                    maxPursePerTeam: this.session.maxPursePerTeam || 1000000000,
                    totalPlayersPerTeam: this.session.totalPlayersPerTeam || 10,
                    incrementSlabs: rulesEngine_1.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s })),
                };
                sessionChanged = true;
            }
            else if (!this.session.tournamentConfigs[tid].incrementSlabs?.length) {
                this.session.tournamentConfigs[tid] = {
                    ...this.session.tournamentConfigs[tid],
                    incrementSlabs: rulesEngine_1.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s })),
                };
                sessionChanged = true;
            }
        }
        // 3. Ensure every tournament (e.g. Female) has its own 10 teams if currently empty
        const palette = [
            '#0284c7',
            '#7c3aed',
            '#db2777',
            '#059669',
            '#d97706',
            '#dc2626',
            '#4f46e5',
            '#0891b2',
            '#ca8a04',
            '#be185d',
        ];
        for (const tid of tournamentIds) {
            const existingForTourn = Array.from(this.teams.values()).filter((t) => t.tournamentId === tid);
            if (existingForTourn.length === 0) {
                const cfg = this.session.tournamentConfigs[tid];
                const codePrefix = tid.toLowerCase().includes('female')
                    ? 'FT'
                    : tid === primaryId
                        ? 'T'
                        : `${tid.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase()}`;
                for (let i = 1; i <= 10; i++) {
                    const teamId = `team-${tid}-${i}`;
                    const newTeam = {
                        id: teamId,
                        tournamentId: tid,
                        name: `Team ${i}`,
                        code: `${codePrefix}${i}`,
                        logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                        primaryColor: palette[(i - 1) % palette.length],
                        secondaryColor: '#ffffff',
                        totalPurse: cfg.maxPursePerTeam,
                        remainingPurse: cfg.maxPursePerTeam,
                        maxSlots: cfg.totalPlayersPerTeam,
                        minSlots: cfg.totalPlayersPerTeam,
                        currentSlots: 0,
                        maxOverseas: 4,
                        currentOverseas: 0,
                        playersAcquired: [],
                    };
                    this.teams.set(teamId, newTeam);
                    teamsChanged = true;
                }
            }
        }
        // 4. Ensure activeTournamentId is valid and active top-level rules reflect it
        if (!this.session.activeTournamentId || !tournamentIds.includes(this.session.activeTournamentId)) {
            this.session.activeTournamentId = primaryId;
            sessionChanged = true;
        }
        const activeCfg = this.session.tournamentConfigs[this.session.activeTournamentId];
        if (activeCfg &&
            (this.session.minBasePrice !== activeCfg.minBasePrice ||
                this.session.maxPursePerTeam !== activeCfg.maxPursePerTeam ||
                this.session.totalPlayersPerTeam !== activeCfg.totalPlayersPerTeam)) {
            this.session.minBasePrice = activeCfg.minBasePrice;
            this.session.maxPursePerTeam = activeCfg.maxPursePerTeam;
            this.session.totalPlayersPerTeam = activeCfg.totalPlayersPerTeam;
            sessionChanged = true;
        }
        if (this.reconcileTeamsFromPlayers()) {
            teamsChanged = true;
        }
        if (teamsChanged) {
            try {
                fs_1.default.writeFileSync(this.teamsFilePath, JSON.stringify(this.getAllTeams(), null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to write migrated teams to disk:', err);
            }
            if (this.pgStore.isEnabled()) {
                await this.pgStore.syncTeamsNow(this.getAllTeams());
            }
        }
        if (sessionChanged) {
            try {
                fs_1.default.writeFileSync(this.sessionFilePath, JSON.stringify(this.session, null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to write migrated session to disk:', err);
            }
            if (this.pgStore.isEnabled()) {
                await this.pgStore.saveSessionNow({ ...this.session });
            }
        }
    }
    setCommonMinBasePrice(amount, applyToAll = true, tournamentId) {
        const tid = (tournamentId || this.session.activeTournamentId || '').trim();
        if (tid) {
            this.upsertTournamentConfig(tid, { minBasePrice: amount });
        }
        else {
            this.session.minBasePrice = amount;
        }
        let count = 0;
        const updatedPlayers = [];
        if (applyToAll) {
            for (const [id, player] of this.players.entries()) {
                if (tid && player.tournamentId && player.tournamentId !== tid)
                    continue;
                if (tid && !player.tournamentId)
                    continue;
                if (player.status === 'UPCOMING' || (player.status === 'ON_BLOCK' && player.currentBid === 0)) {
                    const updated = { ...player, basePrice: amount };
                    this.players.set(id, updated);
                    updatedPlayers.push(updated);
                    count++;
                }
            }
        }
        if (count > 0) {
            this.writePlayersJsonOnly();
            this.pgStore.upsertPlayersBatch(updatedPlayers);
        }
        this.persistSession();
        return { count, minBasePrice: amount };
    }
    setMaxPursePerTeam(amount, applyToAll = true, tournamentId) {
        const tid = (tournamentId || this.session.activeTournamentId || '').trim();
        if (tid) {
            this.upsertTournamentConfig(tid, { maxPursePerTeam: amount });
        }
        else {
            this.session.maxPursePerTeam = amount;
        }
        let count = 0;
        if (applyToAll) {
            for (const [id, team] of this.teams.entries()) {
                if (tid && team.tournamentId !== tid)
                    continue;
                const spent = Math.max(0, team.totalPurse - team.remainingPurse);
                const newTotal = amount;
                const newRemaining = Math.max(0, newTotal - spent);
                this.teams.set(id, {
                    ...team,
                    totalPurse: newTotal,
                    remainingPurse: newRemaining,
                });
                count++;
            }
        }
        if (count > 0) {
            this.persistTeamsToDisk();
        }
        this.persistSession();
        return { count, maxPursePerTeam: amount };
    }
    setTotalPlayersPerTeam(slots, applyToAll = true, tournamentId) {
        const tid = (tournamentId || this.session.activeTournamentId || '').trim();
        if (tid) {
            this.upsertTournamentConfig(tid, { totalPlayersPerTeam: slots });
        }
        else {
            this.session.totalPlayersPerTeam = slots;
        }
        let count = 0;
        if (applyToAll) {
            for (const [id, team] of this.teams.entries()) {
                if (tid && team.tournamentId !== tid)
                    continue;
                this.teams.set(id, {
                    ...team,
                    maxSlots: slots,
                    minSlots: Math.min(team.minSlots, slots),
                });
                count++;
            }
        }
        if (count > 0) {
            this.persistTeamsToDisk();
        }
        this.persistSession();
        return { count, totalPlayersPerTeam: slots };
    }
    setIncrementSlabs(slabs, tournamentId) {
        const tid = (tournamentId || this.session.activeTournamentId || '').trim();
        const normalized = rulesEngine_1.BidRulesEngine.normalizeSlabs(slabs);
        if (tid) {
            this.upsertTournamentConfig(tid, { incrementSlabs: normalized });
        }
        this.persistSession();
        return { incrementSlabs: normalized, tournamentId: tid };
    }
    setRegistrationOpen(isOpen) {
        this.session.isRegistrationOpen = Boolean(isOpen);
        this.persistSession();
        return this.session.isRegistrationOpen;
    }
    getPlayer(id) {
        const p = this.players.get(id);
        return p ? { ...p } : undefined;
    }
    getAllPlayers() {
        return Array.from(this.players.values()).sort((a, b) => a.orderIndex - b.orderIndex);
    }
    writePlayersJsonOnly() {
        if (this.playersWriteTimer) {
            clearTimeout(this.playersWriteTimer);
            this.playersWriteTimer = null;
        }
        const allPlayers = this.getAllPlayers();
        try {
            fs_1.default.writeFileSync(this.playersFilePath, JSON.stringify(allPlayers, null, 2), 'utf8');
        }
        catch (err) {
            console.error('Failed to write players database to disk:', err);
        }
        return allPlayers;
    }
    schedulePlayersJsonWrite() {
        if (this.playersWriteTimer) {
            clearTimeout(this.playersWriteTimer);
        }
        this.playersWriteTimer = setTimeout(() => {
            this.playersWriteTimer = null;
            this.flushPlayersJsonAsync();
        }, 500);
        if (typeof this.playersWriteTimer.unref === 'function') {
            this.playersWriteTimer.unref();
        }
    }
    flushPlayersJsonAsync() {
        if (this.playersWriteInFlight) {
            this.playersWritePending = true;
            return;
        }
        this.playersWriteInFlight = true;
        const payload = JSON.stringify(this.getAllPlayers());
        fs_1.default.promises
            .writeFile(this.playersFilePath, payload, 'utf8')
            .catch((err) => {
            console.error('Failed to write players database asynchronously:', err);
        })
            .finally(() => {
            this.playersWriteInFlight = false;
            if (this.playersWritePending) {
                this.playersWritePending = false;
                this.flushPlayersJsonAsync();
            }
        });
    }
    persistPlayersToDisk() {
        const allPlayers = this.writePlayersJsonOnly();
        this.pgStore.syncPlayers(allPlayers);
    }
    persistSinglePlayer(player) {
        this.writePlayersJsonOnly();
        this.pgStore.upsertPlayer(player);
    }
    updatePlayer(id, partial, options) {
        const p = this.players.get(id);
        if (!p)
            throw new Error(`Player ${id} not found`);
        const updated = { ...p, ...partial };
        this.players.set(id, updated);
        if (options?.fast) {
            this.schedulePlayersJsonWrite();
            this.pgStore.upsertPlayer(updated);
        }
        else {
            this.persistSinglePlayer(updated);
        }
        return { ...updated };
    }
    buildPlayerRecord(nextIndex, data) {
        const id = `player-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const resolvedVillage = data.villageName ? data.villageName.trim() : undefined;
        const resolvedCity = data.city ? data.city.trim() : resolvedVillage;
        return {
            id,
            name: data.name.trim(),
            age: data.age ? Number(data.age) : undefined,
            contactNumber: data.contactNumber ? data.contactNumber.trim() : undefined,
            alternateNumber: data.alternateNumber ? data.alternateNumber.trim() : undefined,
            email: data.email ? data.email.trim() : undefined,
            city: resolvedCity,
            villageName: resolvedVillage,
            tournamentId: data.tournamentId ? data.tournamentId.trim() : undefined,
            tournamentName: data.tournamentName ? data.tournamentName.trim() : undefined,
            registrationStatus: data.registrationStatus || 'CONFIRMED',
            registeredAt: data.registeredAt || Date.now(),
            role: data.role || 'Batter',
            country: data.country ? data.country.trim() : 'India',
            isOverseas: !!data.isOverseas,
            basePrice: data.basePrice,
            currentBid: 0,
            currentHighBidderId: null,
            status: 'UPCOMING',
            soldPrice: null,
            winningTeamId: null,
            avatarUrl: data.avatarUrl && data.avatarUrl.trim()
                ? data.avatarUrl.trim()
                : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80',
            orderIndex: nextIndex,
            stats: {
                matches: data.stats?.matches || 0,
                runs: data.stats?.runs,
                strikeRate: data.stats?.strikeRate,
                wickets: data.stats?.wickets,
                economy: data.stats?.economy,
                battingStyle: data.stats?.battingStyle || 'Right-hand bat',
                bowlingStyle: data.stats?.bowlingStyle || 'None',
                highlights: data.stats?.highlights || 'Official registered auction entrant',
            },
        };
    }
    addPlayer(data) {
        let maxOrder = 0;
        for (const existing of this.players.values()) {
            if (existing.orderIndex > maxOrder)
                maxOrder = existing.orderIndex;
        }
        const newPlayer = this.buildPlayerRecord(maxOrder + 1, data);
        this.players.set(newPlayer.id, newPlayer);
        this.persistSinglePlayer(newPlayer);
        return { ...newPlayer };
    }
    async addPlayerStrict(data) {
        const release = await this.lock.acquire('players:add');
        try {
            let maxOrder = 0;
            for (const existing of this.players.values()) {
                if (existing.orderIndex > maxOrder)
                    maxOrder = existing.orderIndex;
            }
            const newPlayer = this.buildPlayerRecord(maxOrder + 1, data);
            this.players.set(newPlayer.id, newPlayer);
            try {
                await this.pgStore.upsertPlayerStrict(newPlayer);
            }
            catch (err) {
                // Roll back memory if PostgreSQL commit failed so UI never confirms an unsaved record
                this.players.delete(newPlayer.id);
                throw err;
            }
            this.writePlayersJsonOnly();
            return { ...newPlayer };
        }
        finally {
            release();
        }
    }
    addPlayersBatch(items) {
        if (items.length === 0)
            return [];
        let maxOrder = 0;
        for (const existing of this.players.values()) {
            if (existing.orderIndex > maxOrder)
                maxOrder = existing.orderIndex;
        }
        const created = items.map((item, idx) => {
            const player = this.buildPlayerRecord(maxOrder + 1 + idx, item);
            this.players.set(player.id, player);
            return player;
        });
        this.writePlayersJsonOnly();
        this.pgStore.upsertPlayersBatch(created);
        return created.map((p) => ({ ...p }));
    }
    deletePlayer(id) {
        const p = this.players.get(id);
        if (!p)
            throw new Error(`Player ${id} not found`);
        // If currently on block, clear session's current player
        if (this.session.currentPlayerId === id) {
            this.session.currentPlayerId = null;
            this.session.status = 'IDLE';
            this.session.lastHighBid = null;
            this.session.lastBidTimestamp = null;
            this.persistSession();
        }
        this.players.delete(id);
        // Reconcile every team's purse, slots, and acquired roster from remaining SOLD players
        if (this.reconcileTeamsFromPlayers()) {
            this.persistTeamsToDisk();
        }
        // Re-index remaining players orderIndex without wiping the PostgreSQL table
        const sorted = Array.from(this.players.values()).sort((a, b) => a.orderIndex - b.orderIndex);
        const changedOrderPlayers = [];
        sorted.forEach((pl, idx) => {
            const targetIndex = idx + 1;
            if (pl.orderIndex !== targetIndex) {
                pl.orderIndex = targetIndex;
                this.players.set(pl.id, pl);
                changedOrderPlayers.push(pl);
            }
        });
        this.writePlayersJsonOnly();
        this.pgStore.deletePlayerById(id, changedOrderPlayers);
        return { success: true, deletedPlayer: p };
    }
    getTournamentRegistrationBuckets(tournamentId) {
        const tournPlayers = this.getAllPlayers().filter((p) => p.tournamentId === tournamentId);
        const confirmed = tournPlayers.filter((p) => (p.registrationStatus || 'CONFIRMED') === 'CONFIRMED');
        const waiting = tournPlayers
            .filter((p) => p.registrationStatus === 'WAITING')
            .sort((a, b) => (a.registeredAt || a.orderIndex) - (b.registeredAt || b.orderIndex));
        return { confirmed, waiting };
    }
    promoteNextWaitlistedPlayer(tournamentId, confirmedCap) {
        if (!tournamentId)
            return null;
        const { confirmed, waiting } = this.getTournamentRegistrationBuckets(tournamentId);
        if (waiting.length === 0)
            return null;
        if (confirmedCap && confirmedCap > 0 && confirmed.length >= confirmedCap) {
            return null;
        }
        const nextCandidate = waiting[0];
        const promoted = { ...nextCandidate, registrationStatus: 'CONFIRMED' };
        this.players.set(promoted.id, promoted);
        this.persistSinglePlayer(promoted);
        return { ...promoted };
    }
    promotePlayer(id) {
        const p = this.players.get(id);
        if (!p)
            throw new Error(`Player ${id} not found`);
        const updated = { ...p, registrationStatus: 'CONFIRMED' };
        this.players.set(id, updated);
        this.persistSinglePlayer(updated);
        return { ...updated };
    }
    clearAllPlayers() {
        const removedCount = this.players.size;
        // Refund spent purses & clear acquired rosters across all teams
        let teamsUpdated = false;
        for (const [teamId, team] of this.teams.entries()) {
            if (team.playersAcquired.length > 0 || team.currentSlots > 0 || team.remainingPurse !== team.totalPurse) {
                this.teams.set(teamId, {
                    ...team,
                    remainingPurse: team.totalPurse,
                    currentSlots: 0,
                    currentOverseas: 0,
                    playersAcquired: [],
                });
                teamsUpdated = true;
            }
        }
        if (teamsUpdated) {
            this.persistTeamsToDisk();
        }
        // Clear active block state if a player was on the block
        this.session.currentPlayerId = null;
        this.session.status = 'IDLE';
        this.session.hammerPhase = 0;
        this.session.isPaused = false;
        this.session.lastHighBid = null;
        this.session.lastBidTimestamp = null;
        this.players.clear();
        this.persistPlayersToDisk();
        this.persistSession();
        return { success: true, removedCount };
    }
    /**
     * Reverts a single SOLD/UNSOLD/ON_BLOCK player back to UPCOMING in the queue
     * and refunds any spent purse / squad slot on the winning team without deleting the player.
     */
    requeuePlayer(id) {
        const p = this.players.get(id);
        if (!p)
            throw new Error(`Player ${id} not found`);
        const reverted = {
            ...p,
            status: 'UPCOMING',
            soldPrice: null,
            winningTeamId: null,
            currentBid: 0,
            currentHighBidderId: null,
        };
        this.players.set(id, reverted);
        this.persistSinglePlayer(reverted);
        if (this.session.currentPlayerId === id) {
            this.session.currentPlayerId = null;
            this.session.status = 'IDLE';
            this.session.hammerPhase = 0;
            this.session.isPaused = false;
            this.session.lastHighBid = null;
            this.session.lastBidTimestamp = null;
            this.persistSession();
        }
        this.ledger = this.ledger.filter((b) => b.playerId !== id);
        try {
            const lines = this.ledger.map((b) => JSON.stringify(b)).join('\n');
            fs_1.default.writeFileSync(this.ledgerFilePath, lines ? lines + '\n' : '', 'utf8');
        }
        catch (err) {
            console.error('Failed to update ledger log:', err);
        }
        if (this.reconcileTeamsFromPlayers()) {
            this.persistTeamsToDisk();
        }
        return { ...reverted };
    }
    /**
     * Clears all dummy/test auction outcomes (SOLD / UNSOLD / ON_BLOCK, bids, spent purses, squad counts)
     * back to UPCOMING while keeping every registered player, photo, tournament, and team name intact.
     */
    resetAuctionSalesOnly(tournamentId) {
        const tid = tournamentId?.trim();
        const changedPlayers = [];
        const revertedIds = new Set();
        for (const [id, p] of this.players.entries()) {
            if (tid && p.tournamentId !== tid)
                continue;
            if (p.status !== 'UPCOMING' ||
                p.soldPrice !== null ||
                p.winningTeamId !== null ||
                p.currentBid !== 0 ||
                p.currentHighBidderId !== null) {
                const reverted = {
                    ...p,
                    status: 'UPCOMING',
                    soldPrice: null,
                    winningTeamId: null,
                    currentBid: 0,
                    currentHighBidderId: null,
                };
                this.players.set(id, reverted);
                changedPlayers.push(reverted);
                revertedIds.add(id);
            }
        }
        if (changedPlayers.length > 0) {
            this.writePlayersJsonOnly();
            this.pgStore.upsertPlayersBatch(changedPlayers);
        }
        if (!tid) {
            this.ledger = [];
            try {
                fs_1.default.writeFileSync(this.ledgerFilePath, '', 'utf8');
            }
            catch (err) {
                console.error('Failed to clear ledger log:', err);
            }
            this.pgStore.clearLedger();
        }
        else if (revertedIds.size > 0) {
            this.ledger = this.ledger.filter((b) => !revertedIds.has(b.playerId));
            try {
                const lines = this.ledger.map((b) => JSON.stringify(b)).join('\n');
                fs_1.default.writeFileSync(this.ledgerFilePath, lines ? lines + '\n' : '', 'utf8');
            }
            catch (err) {
                console.error('Failed to update ledger log:', err);
            }
        }
        const activePlayer = this.session.currentPlayerId ? this.players.get(this.session.currentPlayerId) : undefined;
        if (!tid || !activePlayer || activePlayer.tournamentId === tid) {
            this.session.currentPlayerId = null;
            this.session.status = 'IDLE';
            this.session.hammerPhase = 0;
            this.session.isPaused = false;
            this.session.lastHighBid = null;
            this.session.lastBidTimestamp = null;
            this.persistSession();
        }
        if (this.reconcileTeamsFromPlayers()) {
            this.persistTeamsToDisk();
        }
        return { resetCount: changedPlayers.length };
    }
    getTeam(id) {
        const t = this.teams.get(id);
        return t ? { ...t, playersAcquired: [...t.playersAcquired] } : undefined;
    }
    getAllTeams() {
        return Array.from(this.teams.values());
    }
    /**
     * Recomputes every team's currentSlots, currentOverseas, playersAcquired, and
     * remainingPurse strictly from currently SOLD players in `this.players`.
     * Returns true if any team record changed.
     */
    reconcileTeamsFromPlayers() {
        const soldByTeam = new Map();
        for (const player of this.players.values()) {
            if (player.status === 'SOLD' && player.winningTeamId) {
                const list = soldByTeam.get(player.winningTeamId) || [];
                list.push(player);
                soldByTeam.set(player.winningTeamId, list);
            }
        }
        let changed = false;
        for (const [teamId, team] of this.teams.entries()) {
            const acquired = (soldByTeam.get(teamId) || []).sort((a, b) => a.orderIndex - b.orderIndex);
            const expectedAcquiredIds = acquired.map((p) => p.id);
            const expectedSlots = acquired.length;
            const expectedOverseas = acquired.filter((p) => p.isOverseas).length;
            const totalSpent = acquired.reduce((sum, p) => sum + (p.soldPrice || 0), 0);
            const expectedRemaining = Math.max(0, team.totalPurse - totalSpent);
            const idsMatch = team.playersAcquired.length === expectedAcquiredIds.length &&
                expectedAcquiredIds.every((id, idx) => team.playersAcquired[idx] === id);
            if (team.currentSlots !== expectedSlots ||
                team.currentOverseas !== expectedOverseas ||
                team.remainingPurse !== expectedRemaining ||
                !idsMatch) {
                this.teams.set(teamId, {
                    ...team,
                    currentSlots: expectedSlots,
                    currentOverseas: expectedOverseas,
                    remainingPurse: expectedRemaining,
                    playersAcquired: expectedAcquiredIds,
                });
                changed = true;
            }
        }
        return changed;
    }
    persistTeamsToDisk() {
        const allTeams = this.getAllTeams();
        try {
            fs_1.default.writeFileSync(this.teamsFilePath, JSON.stringify(allTeams, null, 2), 'utf8');
        }
        catch (err) {
            console.error('Failed to write teams database to disk:', err);
        }
        this.pgStore.syncTeams(allTeams);
    }
    addTeam(data) {
        const resolvedTournamentId = (data.tournamentId || this.session.activeTournamentId || '').trim() || undefined;
        const cfg = this.getTournamentConfig(resolvedTournamentId);
        const id = `team-${Date.now()}`;
        const code = (data.code && data.code.trim())
            ? data.code.trim().toUpperCase()
            : (data.name.trim().substring(0, 3).toUpperCase());
        const totalPurse = data.totalPurse || cfg.maxPursePerTeam || 1000000000;
        const maxSlots = data.maxSlots || cfg.totalPlayersPerTeam || 11;
        // Palette of vibrant sports franchise colors
        const colors = ['#0284c7', '#7c3aed', '#db2777', '#059669', '#d97706', '#dc2626', '#4f46e5', '#0891b2', '#f59e0b'];
        const assignedColor = data.primaryColor || colors[this.teams.size % colors.length];
        const newTeam = {
            id,
            tournamentId: resolvedTournamentId,
            name: data.name.trim(),
            code,
            logo: (data.logo && data.logo.trim())
                ? data.logo.trim()
                : 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
            primaryColor: assignedColor,
            secondaryColor: data.secondaryColor || '#ffffff',
            totalPurse,
            remainingPurse: totalPurse,
            maxSlots,
            minSlots: maxSlots,
            currentSlots: 0,
            maxOverseas: 4,
            currentOverseas: 0,
            playersAcquired: [],
        };
        this.teams.set(id, newTeam);
        this.persistTeamsToDisk();
        return { ...newTeam };
    }
    deleteTeam(id) {
        const team = this.teams.get(id);
        if (!team)
            throw new Error(`Team ${id} not found`);
        const sameTourCount = Array.from(this.teams.values()).filter((t) => (t.tournamentId || '') === (team.tournamentId || '')).length;
        if (sameTourCount <= 1) {
            throw new Error(`Cannot delete the only remaining franchise team in this tournament. At least 1 team must exist.`);
        }
        // Release any players won by this team back to the auction pool as upcoming
        let playersChanged = false;
        for (const [pId, p] of this.players.entries()) {
            if (p.winningTeamId === id) {
                this.players.set(pId, {
                    ...p,
                    status: 'UPCOMING',
                    winningTeamId: null,
                    soldPrice: null,
                    currentBid: 0,
                    currentHighBidderId: null,
                });
                playersChanged = true;
            }
        }
        if (playersChanged) {
            this.persistPlayersToDisk();
        }
        // If currently on block and this team is the current high bidder, clear high bidder
        if (this.session.currentPlayerId) {
            const activePlayer = this.players.get(this.session.currentPlayerId);
            if (activePlayer && activePlayer.currentHighBidderId === id) {
                this.players.set(activePlayer.id, {
                    ...activePlayer,
                    currentBid: 0,
                    currentHighBidderId: null,
                });
                this.session.lastHighBid = null;
                this.session.lastBidTimestamp = null;
                if (this.session.status === 'HAMMER_GOING_1' || this.session.status === 'HAMMER_GOING_2') {
                    this.session.status = 'BIDDING_ACTIVE';
                }
                this.persistSession();
            }
        }
        this.teams.delete(id);
        this.persistTeamsToDisk();
        return { success: true, deletedTeam: team };
    }
    updateTeam(id, partial) {
        const t = this.teams.get(id);
        if (!t)
            throw new Error(`Team ${id} not found`);
        // Strict purse constraint: DIGITAL PURSE CANNOT BE OVERDRAWN
        if (partial.remainingPurse !== undefined && partial.remainingPurse < 0) {
            throw new Error(`CRITICAL INTEGRITY VIOLATION: Team ${t.code} purse cannot be negative! (${partial.remainingPurse})`);
        }
        const updated = { ...t, ...partial };
        this.teams.set(id, updated);
        this.persistTeamsToDisk();
        return { ...updated };
    }
    appendLedgerEntry(entry) {
        this.ledger.push(entry);
        // Persist asynchronously via sequential chain so bids never block on disk I/O
        const line = JSON.stringify(entry) + '\n';
        this.ledgerWriteChain = this.ledgerWriteChain
            .then(() => fs_1.default.promises.appendFile(this.ledgerFilePath, line, 'utf8'))
            .catch((err) => {
            console.error('Failed to write to ledger log:', err);
        });
        this.pgStore.appendLedger(entry);
    }
    rewriteLedgerJsonOnly() {
        const lines = this.ledger.map((b) => JSON.stringify(b)).join('\n');
        const content = lines ? lines + '\n' : '';
        this.ledgerWriteChain = this.ledgerWriteChain
            .then(() => fs_1.default.promises.writeFile(this.ledgerFilePath, content, 'utf8'))
            .catch((err) => {
            console.error('Failed to rewrite ledger log:', err);
        });
    }
    updateLedgerEntry(id, updates) {
        const idx = this.ledger.findIndex((b) => b.id === id);
        if (idx < 0)
            return null;
        const updated = { ...this.ledger[idx], ...updates };
        this.ledger[idx] = updated;
        this.rewriteLedgerJsonOnly();
        this.pgStore.upsertLedgerEntry(updated);
        return { ...updated };
    }
    removeLedgerEntriesByIds(ids) {
        if (ids.length === 0)
            return;
        const idSet = new Set(ids);
        this.ledger = this.ledger.filter((b) => !idSet.has(b.id));
        this.rewriteLedgerJsonOnly();
        this.pgStore.deleteLedgerEntriesByIds(ids);
    }
    getLedger() {
        return [...this.ledger];
    }
    getBidsForPlayer(playerId) {
        return this.ledger.filter((b) => b.playerId === playerId);
    }
    async initPostgres() {
        if (!this.pgStore.isEnabled())
            return;
        const data = await this.pgStore.loadAuctionData();
        if (data.session) {
            this.session = { ...this.session, ...data.session };
        }
        else {
            await this.pgStore.saveSessionNow({ ...this.session });
        }
        if (data.teamsInitialized) {
            this.teams.clear();
            for (const team of data.teams) {
                this.teams.set(team.id, team);
            }
            try {
                fs_1.default.writeFileSync(this.teamsFilePath, JSON.stringify(this.getAllTeams(), null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to mirror teams to disk:', err);
            }
        }
        else {
            await this.pgStore.syncTeamsNow(this.getAllTeams());
        }
        if (data.playersInitialized) {
            this.players.clear();
            let normalizedAny = false;
            for (const player of data.players) {
                if (player.tournamentName && /rajhans cup/i.test(player.tournamentName)) {
                    const nextName = player.tournamentName.replace(/rajhans cup/gi, 'RAJHANS CUP');
                    if (nextName !== player.tournamentName) {
                        player.tournamentName = nextName;
                        normalizedAny = true;
                    }
                }
                this.players.set(player.id, player);
            }
            if (normalizedAny) {
                await this.pgStore.syncPlayersNow(this.getAllPlayers());
            }
            try {
                fs_1.default.writeFileSync(this.playersFilePath, JSON.stringify(this.getAllPlayers(), null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to mirror players to disk:', err);
            }
        }
        else {
            await this.pgStore.syncPlayersNow(this.getAllPlayers());
        }
        if (data.ledger.length > 0) {
            this.ledger = data.ledger;
        }
        if (this.reconcileTeamsFromPlayers()) {
            await this.pgStore.syncTeamsNow(this.getAllTeams());
            try {
                fs_1.default.writeFileSync(this.teamsFilePath, JSON.stringify(this.getAllTeams(), null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to mirror reconciled teams to disk:', err);
            }
        }
        console.log(`🐘 Hydrated Auction DB from PostgreSQL: ${this.teams.size} teams, ${this.players.size} players, ${this.ledger.length} ledger bids.`);
    }
    loadOrSeedDatabase() {
        this.teams.clear();
        this.players.clear();
        this.ledger = [];
        if (fs_1.default.existsSync(this.sessionFilePath)) {
            try {
                const raw = fs_1.default.readFileSync(this.sessionFilePath, 'utf8');
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    this.session = { ...this.session, ...parsed };
                }
            }
            catch (err) {
                console.error('Failed to load session from disk:', err);
            }
        }
        // 1. Restore teams from disk if available, otherwise seed default franchises
        if (fs_1.default.existsSync(this.teamsFilePath)) {
            try {
                const raw = fs_1.default.readFileSync(this.teamsFilePath, 'utf8');
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    for (const team of parsed) {
                        this.teams.set(team.id, team);
                    }
                }
            }
            catch (err) {
                console.error('Failed to load teams from disk:', err);
            }
        }
        if (this.teams.size === 0) {
            for (const team of this.getSeededTeams()) {
                this.teams.set(team.id, team);
            }
            this.persistTeamsToDisk();
        }
        // 2. Restore players from disk (even if empty []) so an intentionally cleared pool stays empty
        let playersLoadedFromDisk = false;
        if (fs_1.default.existsSync(this.playersFilePath)) {
            try {
                const raw = fs_1.default.readFileSync(this.playersFilePath, 'utf8');
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    for (const player of parsed) {
                        this.players.set(player.id, player);
                    }
                    playersLoadedFromDisk = true;
                }
            }
            catch (err) {
                console.error('Failed to load players from disk:', err);
            }
        }
        if (!playersLoadedFromDisk) {
            for (const player of this.getSeededPlayers()) {
                this.players.set(player.id, player);
            }
            this.persistPlayersToDisk();
        }
        if (this.reconcileTeamsFromPlayers()) {
            try {
                fs_1.default.writeFileSync(this.teamsFilePath, JSON.stringify(this.getAllTeams(), null, 2), 'utf8');
            }
            catch (err) {
                console.error('Failed to write reconciled teams to disk:', err);
            }
        }
    }
    seedDatabase() {
        this.teams.clear();
        this.players.clear();
        this.ledger = [];
        this.pgStore.clearLedger();
        for (const team of this.getSeededTeams()) {
            this.teams.set(team.id, team);
        }
        this.persistTeamsToDisk();
        for (const player of this.getSeededPlayers()) {
            this.players.set(player.id, player);
        }
        this.persistPlayersToDisk();
    }
    getSeededTeams() {
        return [
            {
                id: 'team-mi',
                name: 'Mumbai Indians',
                code: 'MI',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#004BA0',
                secondaryColor: '#D1AB3E',
                totalPurse: 1000000000, // 100 Cr
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-csk',
                name: 'Chennai Super Kings',
                code: 'CSK',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#FDB913',
                secondaryColor: '#0081E9',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-rcb',
                name: 'Royal Challengers Bengaluru',
                code: 'RCB',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#EC1C24',
                secondaryColor: '#000000',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-kkr',
                name: 'Kolkata Knight Riders',
                code: 'KKR',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#3A225D',
                secondaryColor: '#B3995D',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-gt',
                name: 'Gujarat Titans',
                code: 'GT',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#1B2133',
                secondaryColor: '#CCA04D',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-srh',
                name: 'Sunrisers Hyderabad',
                code: 'SRH',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#F26522',
                secondaryColor: '#000000',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-dc',
                name: 'Delhi Capitals',
                code: 'DC',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#004C97',
                secondaryColor: '#EF4123',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
            {
                id: 'team-rr',
                name: 'Rajasthan Royals',
                code: 'RR',
                logo: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=120&q=80',
                primaryColor: '#EA1A85',
                secondaryColor: '#004B8C',
                totalPurse: 1000000000,
                remainingPurse: 1000000000,
                maxSlots: 11,
                minSlots: 11,
                currentSlots: 0,
                maxOverseas: 4,
                currentOverseas: 0,
                playersAcquired: [],
            },
        ];
    }
    getSeededPlayers() {
        return [
            {
                id: 'player-1',
                name: 'Virat Kohli',
                country: 'India',
                role: 'Batter',
                isOverseas: false,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80',
                orderIndex: 1,
                stats: {
                    matches: 252,
                    runs: 8004,
                    strikeRate: 131.9,
                    highlights: 'Highest run scorer in IPL history with 8 centuries',
                },
            },
            {
                id: 'player-2',
                name: 'Jasprit Bumrah',
                country: 'India',
                role: 'Bowler',
                isOverseas: false,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80',
                orderIndex: 2,
                stats: {
                    matches: 133,
                    wickets: 165,
                    economy: 7.3,
                    highlights: 'World-renowned death-overs specialist and yorker maestro',
                },
            },
            {
                id: 'player-3',
                name: 'Travis Head',
                country: 'Australia',
                role: 'Batter',
                isOverseas: true,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80',
                orderIndex: 3,
                stats: {
                    matches: 65,
                    runs: 1980,
                    strikeRate: 174.5,
                    highlights: 'Explosive powerplay destructive opener with World Cup Final heroics',
                },
            },
            {
                id: 'player-4',
                name: 'Rashid Khan',
                country: 'Afghanistan',
                role: 'Bowler',
                isOverseas: true,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=240&q=80',
                orderIndex: 4,
                stats: {
                    matches: 121,
                    wickets: 149,
                    economy: 6.82,
                    highlights: 'Premier T20 leg spinner globally with deceptive quick googly',
                },
            },
            {
                id: 'player-5',
                name: 'Heinrich Klaasen',
                country: 'South Africa',
                role: 'Wicketkeeper',
                isOverseas: true,
                basePrice: 15000000, // 1.5 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=240&q=80',
                orderIndex: 5,
                stats: {
                    matches: 48,
                    runs: 1450,
                    strikeRate: 178.2,
                    highlights: 'Most lethal spin crusher in contemporary limited overs cricket',
                },
            },
            {
                id: 'player-6',
                name: 'Hardik Pandya',
                country: 'India',
                role: 'All-Rounder',
                isOverseas: false,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=240&q=80',
                orderIndex: 6,
                stats: {
                    matches: 137,
                    runs: 2525,
                    wickets: 64,
                    strikeRate: 146.0,
                    economy: 8.8,
                    highlights: 'Fast bowling all-rounder & clutch World Cup match winner',
                },
            },
            {
                id: 'player-7',
                name: 'Mitchell Starc',
                country: 'Australia',
                role: 'Bowler',
                isOverseas: true,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=240&q=80',
                orderIndex: 7,
                stats: {
                    matches: 42,
                    wickets: 51,
                    economy: 7.9,
                    highlights: 'Record-holding left-arm tearaway fast bowler in IPL history',
                },
            },
            {
                id: 'player-8',
                name: 'Rishabh Pant',
                country: 'India',
                role: 'Wicketkeeper',
                isOverseas: false,
                basePrice: 20000000, // 2 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=240&q=80',
                orderIndex: 8,
                stats: {
                    matches: 111,
                    runs: 3284,
                    strikeRate: 148.9,
                    highlights: 'Fearless match-winning wicketkeeper-batter with audacious strokeplay',
                },
            },
            {
                id: 'player-9',
                name: 'Sunil Narine',
                country: 'West Indies',
                role: 'All-Rounder',
                isOverseas: true,
                basePrice: 15000000, // 1.5 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&q=80',
                orderIndex: 9,
                stats: {
                    matches: 177,
                    runs: 1534,
                    wickets: 180,
                    strikeRate: 165.8,
                    economy: 6.73,
                    highlights: 'MVP 2024 champion with pinch-hitting blitzkrieg and mystery spin',
                },
            },
            {
                id: 'player-10',
                name: 'Rinku Singh',
                country: 'India',
                role: 'Batter',
                isOverseas: false,
                basePrice: 10000000, // 1 Cr
                currentBid: 0,
                currentHighBidderId: null,
                status: 'UPCOMING',
                soldPrice: null,
                winningTeamId: null,
                avatarUrl: 'https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&w=240&q=80',
                orderIndex: 10,
                stats: {
                    matches: 46,
                    runs: 893,
                    strikeRate: 143.3,
                    highlights: 'Iconic 5 consecutive sixes finisher with nerves of steel',
                },
            },
        ];
    }
}
exports.DatabaseManager = DatabaseManager;
