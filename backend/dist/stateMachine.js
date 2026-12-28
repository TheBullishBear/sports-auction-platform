"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuctionStateMachine = void 0;
const db_1 = require("./db");
const cricketDb_1 = require("./cricketDb");
const rulesEngine_1 = require("./rulesEngine");
class AuctionStateMachine {
    db;
    cricketDb;
    timerInterval = null;
    onStateChange = null;
    onBidAccepted = null;
    onBidDelta = null;
    onHammerTick = null;
    recentSales = [];
    constructor() {
        this.db = db_1.DatabaseManager.getInstance();
        this.cricketDb = cricketDb_1.CricketDatabaseManager.getInstance();
    }
    subscribe(onStateChange, onBidAccepted, onHammerTick, onBidDelta) {
        this.onStateChange = onStateChange;
        this.onBidAccepted = onBidAccepted;
        this.onHammerTick = onHammerTick;
        this.onBidDelta = onBidDelta || null;
    }
    toLightweightPlayer(p) {
        if (p.avatarUrl && p.avatarUrl.startsWith('data:')) {
            return {
                ...p,
                avatarUrl: `/api/players/${encodeURIComponent(p.id)}/avatar?v=${p.avatarUrl.length}`,
            };
        }
        return p;
    }
    toLightweightTeam(t) {
        if (t.logo && t.logo.startsWith('data:')) {
            return {
                ...t,
                logo: `/api/teams/${encodeURIComponent(t.id)}/logo?v=${t.logo.length}`,
            };
        }
        return t;
    }
    getSnapshot() {
        const session = this.db.getSession();
        const rawCurrentPlayer = session.currentPlayerId ? this.db.getPlayer(session.currentPlayerId) || null : null;
        const currentPlayer = rawCurrentPlayer ? this.toLightweightPlayer(rawCurrentPlayer) : null;
        const currentHighBid = session.lastHighBid;
        const playerTournamentId = currentPlayer?.tournamentId || session.activeTournamentId;
        const activeSlabs = playerTournamentId
            ? this.db.getTournamentConfig(playerTournamentId).incrementSlabs
            : undefined;
        const nextMinimumBid = currentPlayer
            ? rulesEngine_1.BidRulesEngine.calculateNextMinimumBid(currentPlayer, activeSlabs)
            : 0;
        const nextIncrement = currentPlayer
            ? rulesEngine_1.BidRulesEngine.calculateIncrement(currentPlayer.currentBid, currentPlayer.basePrice, activeSlabs)
            : 0;
        const bidHistory = currentPlayer ? this.db.getBidsForPlayer(currentPlayer.id) : [];
        return {
            session,
            currentPlayer,
            currentHighBid,
            nextMinimumBid,
            nextIncrement,
            bidHistory,
            teams: this.db.getAllTeams().map((t) => this.toLightweightTeam(t)),
            playersQueue: this.db.getAllPlayers().map((p) => this.toLightweightPlayer(p)),
            recentSales: this.recentSales.map((s) => ({
                ...s,
                player: this.toLightweightPlayer(s.player),
                team: this.toLightweightTeam(s.team),
            })),
        };
    }
    buildBidDelta(player, options) {
        const session = this.db.getSession();
        const playerTournamentId = player.tournamentId || session.activeTournamentId;
        const activeSlabs = playerTournamentId
            ? this.db.getTournamentConfig(playerTournamentId).incrementSlabs
            : undefined;
        const nextMinimumBid = rulesEngine_1.BidRulesEngine.calculateNextMinimumBid(player, activeSlabs);
        const nextIncrement = rulesEngine_1.BidRulesEngine.calculateIncrement(player.currentBid, player.basePrice, activeSlabs);
        return {
            playerId: player.id,
            currentBid: player.currentBid,
            currentHighBidderId: player.currentHighBidderId,
            nextMinimumBid,
            nextIncrement,
            ...(options?.bid ? { bid: options.bid } : {}),
            ...(options?.includeBidHistory ? { bidHistory: this.db.getBidsForPlayer(player.id) } : {}),
            sessionPatch: {
                status: session.status,
                hammerPhase: session.hammerPhase,
                lastBidTimestamp: session.lastBidTimestamp,
                lastHighBid: session.lastHighBid,
            },
        };
    }
    notifyBidDelta(player, options) {
        if (this.onBidDelta) {
            this.onBidDelta(this.buildBidDelta(player, options));
        }
        else if (options?.bid && this.onBidAccepted) {
            this.onBidAccepted(options.bid, this.getSnapshot());
        }
        else {
            this.notifyStateChange();
        }
    }
    notifyStateChange() {
        if (this.onStateChange) {
            this.onStateChange(this.getSnapshot());
        }
    }
    // Action 1: Auctioneer selects next player to put on the block
    selectPlayer(playerId) {
        const player = this.db.getPlayer(playerId);
        if (!player) {
            return { success: false, message: `Player with id ${playerId} not found.` };
        }
        if (player.status === 'SOLD') {
            return { success: false, message: `Player ${player.name} has already been sold.` };
        }
        if (player.registrationStatus === 'WAITING') {
            return {
                success: false,
                message: `${player.name} is on the Waiting List. Promote to Confirmed before placing on the auction block.`,
            };
        }
        this.stopTimer();
        // Reset previous on-block player if any
        const currentSession = this.db.getSession();
        if (currentSession.currentPlayerId && currentSession.currentPlayerId !== playerId) {
            const prevPlayer = this.db.getPlayer(currentSession.currentPlayerId);
            if (prevPlayer && prevPlayer.status === 'ON_BLOCK') {
                this.db.updatePlayer(prevPlayer.id, { status: 'UPCOMING' });
            }
        }
        if (player.tournamentId && currentSession.activeTournamentId !== player.tournamentId) {
            this.db.setActiveTournament(player.tournamentId);
        }
        // Set new player on block
        this.db.updatePlayer(playerId, {
            status: 'ON_BLOCK',
            currentBid: 0,
            currentHighBidderId: null,
        });
        this.db.updateSession({
            status: 'BID_PENDING',
            currentPlayerId: playerId,
            timerSeconds: 0,
            isPaused: false,
            hammerPhase: 0,
            lastHighBid: null,
        });
        this.notifyStateChange();
        return { success: true, message: `${player.name} is now on the auction block.` };
    }
    // Action 2: Auctioneer starts bidding (manual floor control without automated timer)
    startBidding(_timerDuration) {
        const session = this.db.getSession();
        if (!session.currentPlayerId) {
            return { success: false, message: 'No player is currently selected on the block.' };
        }
        const player = this.db.getPlayer(session.currentPlayerId);
        if (!player) {
            return { success: false, message: 'Selected player does not exist.' };
        }
        this.stopTimer();
        this.db.updateSession({
            status: 'BIDDING_ACTIVE',
            timerSeconds: 0,
            isPaused: false,
            hammerPhase: 0,
        }, true);
        this.notifyBidDelta(player);
        return { success: true, message: `Bidding opened for ${player.name}.` };
    }
    // Action 3: Team places a bid with sub-50ms latency & atomic row lock
    async placeBid(playerId, teamId, bidAmount) {
        const startTime = Date.now();
        return await this.db.executeBidTransaction(playerId, teamId, async () => {
            const session = this.db.getSession();
            const player = this.db.getPlayer(playerId);
            const team = this.db.getTeam(teamId);
            if (!player) {
                return { success: false, reason: `Player ${playerId} not found.` };
            }
            if (!team) {
                return { success: false, reason: `Team ${teamId} not found.` };
            }
            // Strict validation through Rules Engine
            const validation = rulesEngine_1.BidRulesEngine.validateBid(player, team, session, bidAmount);
            if (!validation.valid) {
                return { success: false, reason: validation.reason };
            }
            // Successful Bid Commit
            const bidsForPlayer = this.db.getBidsForPlayer(playerId);
            const sequence = bidsForPlayer.length + 1;
            const ledgerEntry = {
                id: `bid-${Date.now()}-${sequence}`,
                auctionId: session.id,
                playerId: player.id,
                teamId: team.id,
                teamName: team.name,
                teamCode: team.code,
                teamColor: team.primaryColor,
                bidAmount,
                bidSequence: sequence,
                timestamp: Date.now(),
                serverLatencyMs: Date.now() - startTime,
            };
            // Atomic state updates (non-blocking disk persistence on hot bid path)
            this.db.appendLedgerEntry(ledgerEntry);
            const updatedPlayer = this.db.updatePlayer(playerId, {
                currentBid: bidAmount,
                currentHighBidderId: team.id,
            }, { fast: true });
            this.db.updateSession({
                status: 'BIDDING_ACTIVE',
                hammerPhase: 0,
                lastBidTimestamp: Date.now(),
                lastHighBid: ledgerEntry,
            }, true);
            if (this.onBidDelta) {
                this.onBidDelta(this.buildBidDelta(updatedPlayer, { bid: ledgerEntry }));
            }
            else if (this.onBidAccepted) {
                const snapshot = this.getSnapshot();
                this.onBidAccepted(ledgerEntry, snapshot);
            }
            return { success: true, bid: ledgerEntry };
        });
    }
    // Action 3B: Undo the latest active bid on the block (fixes misclicked team/amount immediately)
    async undoLastBid() {
        const session = this.db.getSession();
        if (!session.currentPlayerId) {
            return { success: false, message: 'No player is currently on the auction block.' };
        }
        const playerId = session.currentPlayerId;
        return await this.db.executeHammerTransaction(playerId, async () => {
            const player = this.db.getPlayer(playerId);
            if (!player || player.status !== 'ON_BLOCK') {
                return { success: false, message: 'Active player is not on the bidding block.' };
            }
            const bidsForPlayer = this.db.getBidsForPlayer(playerId);
            if (bidsForPlayer.length === 0 && player.currentBid === 0) {
                return { success: false, message: 'There are no bids on this player to undo.' };
            }
            const removed = bidsForPlayer[bidsForPlayer.length - 1];
            if (removed) {
                this.db.removeLedgerEntriesByIds([removed.id]);
            }
            const remaining = this.db.getBidsForPlayer(playerId);
            const prevBid = remaining.length > 0 ? remaining[remaining.length - 1] : null;
            const updatedPlayer = this.db.updatePlayer(playerId, {
                currentBid: prevBid ? prevBid.bidAmount : 0,
                currentHighBidderId: prevBid ? prevBid.teamId : null,
            }, { fast: true });
            this.db.updateSession({
                status: session.status === 'BID_PENDING' ? 'BID_PENDING' : 'BIDDING_ACTIVE',
                hammerPhase: 0,
                lastHighBid: prevBid,
                lastBidTimestamp: prevBid ? prevBid.timestamp : null,
            }, true);
            this.notifyBidDelta(updatedPlayer, { includeBidHistory: true });
            return {
                success: true,
                message: prevBid
                    ? `Undid last bid. Highest bid restored to ${prevBid.teamName} at ${rulesEngine_1.BidRulesEngine.formatINR(prevBid.bidAmount)}.`
                    : `Undid opening bid. ${player.name} is back to awaiting opening bid.`,
            };
        });
    }
    // Action 3C: Edit/correct the current active bid amount or leading team while on block
    async editCurrentBid(updates) {
        const session = this.db.getSession();
        if (!session.currentPlayerId) {
            return { success: false, message: 'No player is currently on the auction block.' };
        }
        const playerId = session.currentPlayerId;
        return await this.db.executeHammerTransaction(playerId, async () => {
            const currentSession = this.db.getSession();
            const player = this.db.getPlayer(playerId);
            if (!player || player.status !== 'ON_BLOCK') {
                return { success: false, message: 'Active player is not currently on the auction block.' };
            }
            const nextAmount = updates.bidAmount !== undefined ? Number(updates.bidAmount) : Number(player.currentBid || 0);
            if (!Number.isFinite(nextAmount) || nextAmount < 0) {
                return { success: false, message: 'Please enter a valid bid amount (0 or higher).' };
            }
            // Setting bidAmount to 0 clears active bids on this block cleanly
            if (nextAmount === 0) {
                const bidsForPlayer = this.db.getBidsForPlayer(playerId);
                if (bidsForPlayer.length > 0) {
                    this.db.removeLedgerEntriesByIds(bidsForPlayer.map((b) => b.id));
                }
                const clearedPlayer = this.db.updatePlayer(playerId, {
                    currentBid: 0,
                    currentHighBidderId: null,
                }, { fast: true });
                this.db.updateSession({
                    status: currentSession.status === 'BID_PENDING' ? 'BID_PENDING' : 'BIDDING_ACTIVE',
                    hammerPhase: 0,
                    lastHighBid: null,
                    lastBidTimestamp: null,
                }, true);
                this.notifyBidDelta(clearedPlayer, { includeBidHistory: true });
                return {
                    success: true,
                    message: `Cleared active bids for ${player.name}.`,
                };
            }
            const targetTeamId = (updates.teamId ?? player.currentHighBidderId ?? '').trim();
            const targetTeam = targetTeamId ? this.db.getTeam(targetTeamId) : undefined;
            if (!targetTeam) {
                return { success: false, message: 'Please select a franchise team for this bid.' };
            }
            if (player.tournamentId && targetTeam.tournamentId && player.tournamentId !== targetTeam.tournamentId) {
                return {
                    success: false,
                    message: `${targetTeam.name} belongs to a different tournament and cannot hold the bid on ${player.name}.`,
                };
            }
            if (targetTeam.currentSlots >= targetTeam.maxSlots) {
                return {
                    success: false,
                    message: `${targetTeam.name} has already reached its squad limit (${targetTeam.maxSlots}).`,
                };
            }
            const { maxAffordableBid } = rulesEngine_1.BidRulesEngine.calculatePurseReserve(targetTeam, currentSession);
            if (nextAmount > maxAffordableBid) {
                return {
                    success: false,
                    message: `${targetTeam.name} cannot bid ${rulesEngine_1.BidRulesEngine.formatINR(nextAmount)} (Max Bid Cap: ${rulesEngine_1.BidRulesEngine.formatINR(maxAffordableBid)}).`,
                };
            }
            const bidsForPlayer = this.db.getBidsForPlayer(playerId);
            let activeEntry;
            if (bidsForPlayer.length > 0) {
                const lastEntry = bidsForPlayer[bidsForPlayer.length - 1];
                activeEntry =
                    this.db.updateLedgerEntry(lastEntry.id, {
                        teamId: targetTeam.id,
                        teamName: targetTeam.name,
                        teamCode: targetTeam.code,
                        teamColor: targetTeam.primaryColor,
                        bidAmount: nextAmount,
                        timestamp: Date.now(),
                    }) || lastEntry;
            }
            else {
                activeEntry = {
                    id: `bid-${Date.now()}-1`,
                    auctionId: currentSession.id,
                    playerId: player.id,
                    teamId: targetTeam.id,
                    teamName: targetTeam.name,
                    teamCode: targetTeam.code,
                    teamColor: targetTeam.primaryColor,
                    bidAmount: nextAmount,
                    bidSequence: 1,
                    timestamp: Date.now(),
                    serverLatencyMs: 0,
                };
                this.db.appendLedgerEntry(activeEntry);
            }
            const updatedPlayer = this.db.updatePlayer(playerId, {
                currentBid: nextAmount,
                currentHighBidderId: targetTeam.id,
            }, { fast: true });
            this.db.updateSession({
                status: currentSession.status === 'BID_PENDING' ? 'BID_PENDING' : 'BIDDING_ACTIVE',
                hammerPhase: 0,
                lastHighBid: activeEntry,
                lastBidTimestamp: activeEntry.timestamp,
            }, true);
            this.notifyBidDelta(updatedPlayer, { includeBidHistory: true });
            return {
                success: true,
                message: `Updated live bid to ${rulesEngine_1.BidRulesEngine.formatINR(nextAmount)} by ${targetTeam.name} (${targetTeam.code}).`,
            };
        });
    }
    // Action 4: Hammer strikes ('GOING_1', 'GOING_2', 'SOLD', 'UNSOLD')
    async hammerStrike(action) {
        const session = this.db.getSession();
        if (!session.currentPlayerId) {
            return { success: false, message: 'No player on the auction block.' };
        }
        const playerId = session.currentPlayerId;
        return await this.db.executeHammerTransaction(playerId, async () => {
            const player = this.db.getPlayer(playerId);
            if (!player)
                return { success: false, message: 'Player not found.' };
            if (action === 'GOING_1') {
                this.db.updateSession({ status: 'HAMMER_GOING_1', hammerPhase: 1 }, true);
                if (this.onHammerTick)
                    this.onHammerTick('GOING_1', `Going Once for ₹${(player.currentBid / 10000000).toFixed(2)} Cr!`);
                this.notifyBidDelta(player);
                return { success: true, message: 'Going once.' };
            }
            if (action === 'GOING_2') {
                this.db.updateSession({ status: 'HAMMER_GOING_2', hammerPhase: 2 }, true);
                if (this.onHammerTick)
                    this.onHammerTick('GOING_2', `Going Twice for ₹${(player.currentBid / 10000000).toFixed(2)} Cr! Final Call!`);
                this.notifyBidDelta(player);
                return { success: true, message: 'Going twice.' };
            }
            if (action === 'SOLD') {
                if (!player.currentHighBidderId || player.currentBid === 0) {
                    return { success: false, message: 'Cannot mark as SOLD without any valid bids placed.' };
                }
                const winningTeam = this.db.getTeam(player.currentHighBidderId);
                if (!winningTeam) {
                    return { success: false, message: 'Winning team could not be resolved.' };
                }
                // ATOMIC SETTLEMENT & DIGITAL PURSE DEBIT
                const newPurse = winningTeam.remainingPurse - player.currentBid;
                if (newPurse < 0) {
                    return { success: false, message: 'PURSE OVERDRAFT PREVENTED: Transaction aborted.' };
                }
                const newSlots = winningTeam.currentSlots + 1;
                const newOverseas = player.isOverseas ? winningTeam.currentOverseas + 1 : winningTeam.currentOverseas;
                const acquired = [...winningTeam.playersAcquired, player.id];
                this.db.updateTeam(winningTeam.id, {
                    remainingPurse: newPurse,
                    currentSlots: newSlots,
                    currentOverseas: newOverseas,
                    playersAcquired: acquired,
                });
                const updatedPlayer = this.db.updatePlayer(player.id, {
                    status: 'SOLD',
                    soldPrice: player.currentBid,
                    winningTeamId: winningTeam.id,
                });
                this.stopTimer();
                this.db.updateSession({
                    status: 'SOLD',
                    hammerPhase: 3,
                });
                this.recentSales.unshift({
                    player: updatedPlayer,
                    team: winningTeam,
                    price: player.currentBid,
                    timestamp: Date.now(),
                });
                if (this.onHammerTick) {
                    this.onHammerTick('SOLD', `SOLD! ${player.name} joins ${winningTeam.name} for ₹${(player.currentBid / 10000000).toFixed(2)} Cr!`);
                }
                this.notifyStateChange();
                return { success: true, message: `${player.name} officially SOLD to ${winningTeam.name}.` };
            }
            if (action === 'UNSOLD') {
                const updatedPlayer = this.db.updatePlayer(player.id, {
                    status: 'UNSOLD',
                    soldPrice: null,
                    winningTeamId: null,
                });
                this.stopTimer();
                this.db.updateSession({
                    status: 'UNSOLD',
                    hammerPhase: 3,
                });
                if (this.onHammerTick) {
                    this.onHammerTick('UNSOLD', `${player.name} passes through UNSOLD.`);
                }
                this.notifyStateChange();
                return { success: true, message: `${player.name} marked as UNSOLD.` };
            }
            return { success: false, message: 'Unknown hammer action.' };
        });
    }
    // Action 5: Pause or Resume Countdown Timer
    togglePause() {
        const session = this.db.getSession();
        const newPaused = !session.isPaused;
        this.db.updateSession({ isPaused: newPaused });
        this.notifyStateChange();
        return { success: true, isPaused: newPaused };
    }
    // Action 6: Reset the entire auction to initial seed state
    resetAuction() {
        this.stopTimer();
        this.db.seedDatabase();
        this.recentSales = [];
        this.db.updateSession({
            status: 'IDLE',
            currentPlayerId: null,
            timerSeconds: 20,
            isPaused: false,
            hammerPhase: 0,
            lastHighBid: null,
            lastBidTimestamp: null,
        });
        this.notifyStateChange();
        return { success: true };
    }
    // Action 7: Auctioneer edits team name, code, and logo
    updateTeamDetails(teamId, updates) {
        const team = this.db.getTeam(teamId);
        if (!team) {
            return { success: false, message: `Team ${teamId} not found.` };
        }
        const partial = {};
        if (updates.name && updates.name.trim())
            partial.name = updates.name.trim();
        if (updates.code && updates.code.trim())
            partial.code = updates.code.trim().toUpperCase();
        if (updates.logo && updates.logo.trim())
            partial.logo = updates.logo.trim();
        if (updates.totalPurse !== undefined && updates.totalPurse > 0) {
            const diff = updates.totalPurse - team.totalPurse;
            partial.totalPurse = updates.totalPurse;
            partial.remainingPurse = Math.max(0, team.remainingPurse + diff);
        }
        if (updates.maxSlots !== undefined && updates.maxSlots > 0) {
            partial.maxSlots = updates.maxSlots;
            partial.minSlots = Math.min(team.minSlots, updates.maxSlots);
        }
        const updated = this.db.updateTeam(teamId, partial);
        this.notifyStateChange();
        return { success: true, message: `Team ${updated.name} updated successfully.`, team: updated };
    }
    // Action 1B: Switch the currently active auction tournament (Male / Female)
    setActiveTournament(tournamentId) {
        const tid = (tournamentId || '').trim();
        if (!tid) {
            return { success: false, activeTournamentId: '', message: 'Tournament ID is required.' };
        }
        const currentSession = this.db.getSession();
        if (currentSession.activeTournamentId === tid) {
            return {
                success: true,
                activeTournamentId: tid,
                message: 'Already viewing this tournament auction.',
            };
        }
        if (currentSession.currentPlayerId) {
            const activePlayer = this.db.getPlayer(currentSession.currentPlayerId);
            if (activePlayer &&
                activePlayer.status === 'ON_BLOCK' &&
                activePlayer.tournamentId !== tid) {
                if (activePlayer.currentBid > 0) {
                    return {
                        success: false,
                        activeTournamentId: currentSession.activeTournamentId || '',
                        message: `${activePlayer.name} currently has an active bid on the block. Mark SOLD, UNSOLD, or Undo Sale before switching tournaments.`,
                    };
                }
                this.stopTimer();
                this.db.updatePlayer(activePlayer.id, { status: 'UPCOMING', currentHighBidderId: null });
                this.db.updateSession({
                    status: 'IDLE',
                    currentPlayerId: null,
                    timerSeconds: 0,
                    isPaused: false,
                    hammerPhase: 0,
                    lastHighBid: null,
                });
            }
        }
        this.db.setActiveTournament(tid);
        const tName = this.cricketDb.getTournament(tid)?.name || tid;
        this.notifyStateChange();
        return {
            success: true,
            activeTournamentId: tid,
            message: `Switched live auction floor to ${tName}.`,
        };
    }
    // Action 7B: Auctioneer adds a new franchise team
    addNewTeam(data) {
        if (!data.name || !data.name.trim()) {
            return { success: false, message: 'Franchise team name is required.' };
        }
        const team = this.db.addTeam(data);
        this.notifyStateChange();
        return {
            success: true,
            message: `Franchise "${team.name}" (${team.code}) created successfully!`,
            team,
        };
    }
    // Action 7C: Auctioneer deletes a franchise team
    deleteTeam(teamId) {
        const existing = this.db.getTeam(teamId);
        if (!existing) {
            return { success: false, message: `Team ${teamId} not found.` };
        }
        try {
            const { deletedTeam } = this.db.deleteTeam(teamId);
            this.notifyStateChange();
            return {
                success: true,
                message: `Franchise "${deletedTeam.name}" deleted successfully.`,
                deletedTeam,
            };
        }
        catch (err) {
            return {
                success: false,
                message: err.message || `Failed to delete team ${teamId}`,
            };
        }
    }
    // Action 8: Auctioneer edits player name, role, basePrice, country, villageName, contactNumber, alternateNumber, tournament, photo
    updatePlayerDetails(playerId, updates) {
        const player = this.db.getPlayer(playerId);
        if (!player) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        const partial = {};
        if (updates.name && updates.name.trim())
            partial.name = updates.name.trim();
        if (updates.role)
            partial.role = updates.role;
        if (updates.country && updates.country.trim())
            partial.country = updates.country.trim();
        if (updates.villageName !== undefined) {
            const trimmed = updates.villageName.trim();
            partial.villageName = trimmed || undefined;
            if (trimmed)
                partial.city = trimmed;
        }
        if (updates.contactNumber !== undefined) {
            const digits = updates.contactNumber.replace(/\D/g, '').trim();
            if (digits && !/^\d{10}$/.test(digits)) {
                return { success: false, message: 'Contact Number must be exactly 10 digits.' };
            }
            partial.contactNumber = digits || undefined;
        }
        if (updates.alternateNumber !== undefined) {
            const digits = updates.alternateNumber.replace(/\D/g, '').trim();
            if (digits && !/^\d{10}$/.test(digits)) {
                return { success: false, message: 'Alternate Number must be exactly 10 digits.' };
            }
            partial.alternateNumber = digits || undefined;
        }
        if (updates.tournamentId !== undefined) {
            partial.tournamentId = updates.tournamentId.trim() || undefined;
        }
        if (updates.tournamentName !== undefined) {
            partial.tournamentName = updates.tournamentName.trim() || undefined;
        }
        if (updates.avatarUrl && updates.avatarUrl.trim() && !updates.avatarUrl.trim().startsWith('/api/players/')) {
            partial.avatarUrl = updates.avatarUrl.trim();
        }
        if (updates.basePrice !== undefined && updates.basePrice > 0)
            partial.basePrice = updates.basePrice;
        const updated = this.db.updatePlayer(playerId, partial);
        this.notifyStateChange();
        return {
            success: true,
            message: `Player ${updated.name} updated successfully.`,
            player: this.toLightweightPlayer(updated),
        };
    }
    findDuplicateRegistration(tournamentId, name, contactNumber) {
        return this.db
            .getAllPlayers()
            .find((existing) => this.isSameRegistrant(existing, tournamentId, name, contactNumber));
    }
    // Action 9: Auctioneer registers a new player into the auction
    async addNewPlayer(data) {
        if (!data.name || !data.name.trim()) {
            return { success: false, message: 'Player name is required.' };
        }
        const duplicate = this.findDuplicateRegistration(data.tournamentId, data.name, data.contactNumber);
        if (duplicate) {
            const statusText = duplicate.registrationStatus === 'WAITING' ? 'Waiting List' : `Confirmed Lot #${duplicate.orderIndex}`;
            return {
                success: false,
                message: `${duplicate.name} (${duplicate.contactNumber}) is already registered in ${duplicate.tournamentName || 'this tournament'} (${statusText}). Duplicate entry is not allowed.`,
            };
        }
        const session = this.db.getSession();
        if (data.source !== 'admin' && session.isRegistrationOpen === false) {
            return {
                success: false,
                message: 'Registration will open soon.',
            };
        }
        const tournament = data.tournamentId ? this.cricketDb.getTournament(data.tournamentId) : undefined;
        let resolvedRegistrationStatus = data.registrationStatus || 'CONFIRMED';
        let waitlistPosition;
        if (tournament) {
            const { confirmed, waiting } = this.db.getTournamentRegistrationBuckets(tournament.id);
            const maxPlayers = Number(tournament.maxPlayers) > 0 ? Number(tournament.maxPlayers) : null;
            const lockInCount = Number(tournament.lockInCount) > 0 ? Number(tournament.lockInCount) : null;
            const confirmedCap = lockInCount ?? maxPlayers;
            const waitingListLimit = Number(tournament.waitingListLimit) > 0 ? Number(tournament.waitingListLimit) : null;
            if (data.source !== 'admin' || !data.registrationStatus) {
                if (confirmedCap !== null && confirmed.length >= confirmedCap) {
                    if (waitingListLimit !== null && waiting.length >= waitingListLimit) {
                        return {
                            success: false,
                            message: `Both Confirmed (${confirmedCap}) and Waiting List (${waitingListLimit}) slots are full for ${tournament.name}.`,
                        };
                    }
                    resolvedRegistrationStatus = 'WAITING';
                    waitlistPosition = waiting.length + 1;
                }
                else {
                    resolvedRegistrationStatus = 'CONFIRMED';
                }
            }
        }
        const tournConfig = this.db.getTournamentConfig(tournament?.id);
        const resolvedBasePrice = data.basePrice && data.basePrice > 0
            ? data.basePrice
            : (tournConfig.minBasePrice || 20000000);
        let player;
        try {
            player = await this.db.addPlayerStrict({
                ...data,
                tournamentName: data.tournamentName || tournament?.name,
                registrationStatus: resolvedRegistrationStatus,
                registeredAt: Date.now(),
                basePrice: resolvedBasePrice,
            });
        }
        catch (err) {
            return {
                success: false,
                message: err?.message || 'Unable to save registration to the database. Please tap Submit again.',
            };
        }
        this.notifyStateChange();
        return {
            success: true,
            message: resolvedRegistrationStatus === 'WAITING'
                ? `${player.name} added to Waiting List (#${waitlistPosition}) for ${tournament?.name || 'the tournament'}.`
                : `${player.name} added to Confirmed List as Lot #${player.orderIndex}!`,
            player: this.toLightweightPlayer(player),
            waitlistPosition,
        };
    }
    isSameRegistrant(existing, tournamentId, name, contactNumber) {
        const targetTour = (tournamentId || '').trim();
        const existingTour = (existing.tournamentId || '').trim();
        if (existingTour !== targetTour)
            return false;
        const cleanPhone = String(contactNumber || '').replace(/\D/g, '').slice(-10);
        if (cleanPhone.length !== 10)
            return false;
        const existingPhone = String(existing.contactNumber || '').replace(/\D/g, '').slice(-10);
        if (existingPhone !== cleanPhone)
            return false;
        const norm = (val) => val.trim().toUpperCase().replace(/[^A-Z0-9\s]/g, '').replace(/\s+/g, ' ');
        const incomingName = norm(name);
        const incomingFirst = incomingName.split(' ')[0] || '';
        const existingName = norm(existing.name || '');
        const existingFirst = existingName.split(' ')[0] || '';
        return (existingName === incomingName ||
            (incomingFirst.length >= 3 && existingFirst === incomingFirst));
    }
    importPlayersBatch(rows) {
        if (!Array.isArray(rows) || rows.length === 0) {
            return {
                success: false,
                importedCount: 0,
                skippedCount: 0,
                failedCount: 0,
                skippedNames: [],
                message: 'No player rows found in CSV file.',
            };
        }
        const session = this.db.getSession();
        const tournaments = this.cricketDb.getAllTournaments();
        const normalizeLabel = (s) => (s || '').trim().toUpperCase().replace(/\s+/g, ' ');
        const validRoles = new Set(['Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper']);
        const existingPlayers = this.db.getAllPlayers();
        // Track bucket counts dynamically across existing players + accepted rows in this batch
        const countsByTournament = new Map();
        const getBucketCounts = (tid) => {
            if (!countsByTournament.has(tid)) {
                const b = this.db.getTournamentRegistrationBuckets(tid);
                countsByTournament.set(tid, { confirmed: b.confirmed.length, waiting: b.waiting.length });
            }
            return countsByTournament.get(tid);
        };
        const acceptedQueue = [];
        const skippedNames = [];
        let failedCount = 0;
        for (const row of rows) {
            const cleanName = (row.name || '').trim().toUpperCase();
            if (!cleanName) {
                failedCount++;
                continue;
            }
            const rawTournId = (row.tournamentId || '').trim();
            const rawTournName = normalizeLabel(row.tournamentName);
            const matchedTournament = (rawTournId ? this.cricketDb.getTournament(rawTournId) : undefined) ||
                tournaments.find((t) => normalizeLabel(t.name) === rawTournName) ||
                (tournaments.length === 1 ? tournaments[0] : undefined);
            const resolvedTournamentId = matchedTournament?.id || rawTournId || undefined;
            const resolvedTournamentName = matchedTournament?.name || (row.tournamentName ? row.tournamentName.trim() : undefined);
            const cleanPhone = String(row.contactNumber || '').replace(/\D/g, '').slice(-10);
            const isDuplicate = (cleanPhone.length === 10 &&
                existingPlayers.some((ex) => this.isSameRegistrant(ex, resolvedTournamentId, cleanName, cleanPhone))) ||
                (cleanPhone.length === 10 &&
                    acceptedQueue.some((ac) => this.isSameRegistrant(ac, resolvedTournamentId, cleanName, cleanPhone)));
            if (isDuplicate) {
                skippedNames.push(cleanName);
                continue;
            }
            let resolvedRegStatus = row.registrationStatus === 'WAITING' ? 'WAITING' : 'CONFIRMED';
            if (matchedTournament) {
                const counts = getBucketCounts(matchedTournament.id);
                const maxPlayers = Number(matchedTournament.maxPlayers) > 0 ? Number(matchedTournament.maxPlayers) : null;
                const lockInCount = Number(matchedTournament.lockInCount) > 0 ? Number(matchedTournament.lockInCount) : null;
                const confirmedCap = lockInCount ?? maxPlayers;
                const waitingLimit = Number(matchedTournament.waitingListLimit) > 0 ? Number(matchedTournament.waitingListLimit) : null;
                if (confirmedCap !== null && counts.confirmed >= confirmedCap) {
                    if (waitingLimit !== null && counts.waiting >= waitingLimit) {
                        failedCount++;
                        continue;
                    }
                    resolvedRegStatus = 'WAITING';
                    counts.waiting++;
                }
                else if (resolvedRegStatus === 'WAITING') {
                    if (waitingLimit !== null && counts.waiting >= waitingLimit) {
                        failedCount++;
                        continue;
                    }
                    counts.waiting++;
                }
                else {
                    resolvedRegStatus = 'CONFIRMED';
                    counts.confirmed++;
                }
            }
            const role = validRoles.has(row.role) ? row.role : 'All-Rounder';
            const bat = (row.battingStyle || '').trim() || 'Right handed';
            const bowl = (row.bowlingStyle || '').trim() || 'Right handed';
            const cleanAlt = String(row.alternateNumber || '').replace(/\D/g, '').slice(-10);
            const village = (row.villageName || '').trim() || undefined;
            const basePrice = row.basePrice && Number(row.basePrice) > 0 ? Number(row.basePrice) : session.minBasePrice || 2000000;
            acceptedQueue.push({
                name: cleanName,
                age: row.age && Number(row.age) > 0 ? Number(row.age) : undefined,
                contactNumber: cleanPhone || (row.contactNumber ? row.contactNumber.trim() : undefined),
                alternateNumber: cleanAlt || undefined,
                villageName: village,
                city: village,
                tournamentId: resolvedTournamentId,
                tournamentName: resolvedTournamentName,
                registrationStatus: resolvedRegStatus,
                registeredAt: Date.now(),
                role,
                country: 'India',
                isOverseas: false,
                basePrice,
                avatarUrl: row.avatarUrl?.trim() || undefined,
                stats: {
                    matches: 0,
                    battingStyle: bat,
                    bowlingStyle: bowl,
                    highlights: `${role} • ${bat} • ${bowl}`,
                },
            });
        }
        const created = this.db.addPlayersBatch(acceptedQueue);
        if (created.length > 0) {
            this.notifyStateChange();
        }
        const parts = [`Imported ${created.length} new player${created.length === 1 ? '' : 's'}`];
        if (skippedNames.length > 0) {
            parts.push(`skipped ${skippedNames.length} duplicate${skippedNames.length === 1 ? '' : 's'}`);
        }
        if (failedCount > 0) {
            parts.push(`${failedCount} skipped (invalid/full)`);
        }
        return {
            success: true,
            importedCount: created.length,
            skippedCount: skippedNames.length,
            failedCount,
            skippedNames,
            message: `${parts.join(', ')}.`,
        };
    }
    getConfirmedCapForTournament(tournamentId) {
        if (!tournamentId)
            return null;
        const tournament = this.cricketDb.getTournament(tournamentId);
        if (!tournament)
            return null;
        const lockIn = Number(tournament.lockInCount) > 0 ? Number(tournament.lockInCount) : null;
        const maxP = Number(tournament.maxPlayers) > 0 ? Number(tournament.maxPlayers) : null;
        return lockIn ?? maxP;
    }
    // Action 9B: Auctioneer deletes/cancels a player from the auction roster (auto-promotes next waitlisted player if Confirmed)
    deletePlayer(playerId) {
        const existing = this.db.getPlayer(playerId);
        if (!existing) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        const wasConfirmed = (existing.registrationStatus || 'CONFIRMED') === 'CONFIRMED';
        const { deletedPlayer } = this.db.deletePlayer(playerId);
        let promotedPlayer = null;
        if (wasConfirmed && existing.tournamentId) {
            const confirmedCap = this.getConfirmedCapForTournament(existing.tournamentId);
            promotedPlayer = this.db.promoteNextWaitlistedPlayer(existing.tournamentId, confirmedCap);
        }
        this.notifyStateChange();
        return {
            success: true,
            message: promotedPlayer
                ? `Player "${deletedPlayer.name}" removed. "${promotedPlayer.name}" was automatically promoted from Waiting List to Confirmed!`
                : `Player "${deletedPlayer.name}" removed from the roster.`,
            deletedPlayer,
            promotedPlayer,
        };
    }
    // Action 9C: Undo a player's SOLD/UNSOLD/ON_BLOCK state back to UPCOMING (refunding team purse & slot)
    requeuePlayer(playerId) {
        const existing = this.db.getPlayer(playerId);
        if (!existing) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        const reverted = this.db.requeuePlayer(playerId);
        this.recentSales = this.recentSales.filter((s) => s.player.id !== playerId);
        this.notifyStateChange();
        return {
            success: true,
            message: `${reverted.name} reverted back to queue (any spent purse & squad slot refunded).`,
            player: this.toLightweightPlayer(reverted),
        };
    }
    // Action 9F: Admin edits a SOLD player's sale price and/or transfers them to another team (auto-reconciles budgets)
    updatePlayerSale(playerId, updates) {
        const existing = this.db.getPlayer(playerId);
        if (!existing) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        if (existing.status !== 'SOLD') {
            return { success: false, message: `${existing.name} is not currently marked as SOLD.` };
        }
        const targetTeamId = (updates.winningTeamId ?? existing.winningTeamId ?? '').trim();
        const targetTeam = targetTeamId ? this.db.getTeam(targetTeamId) : undefined;
        if (!targetTeam) {
            return { success: false, message: 'Selected franchise team was not found.' };
        }
        if (existing.tournamentId && targetTeam.tournamentId && existing.tournamentId !== targetTeam.tournamentId) {
            return {
                success: false,
                message: `${targetTeam.name} belongs to a different tournament and cannot receive ${existing.name}.`,
            };
        }
        const nextSoldPrice = updates.soldPrice !== undefined ? Number(updates.soldPrice) : Number(existing.soldPrice ?? 0);
        if (!Number.isFinite(nextSoldPrice) || nextSoldPrice < 0) {
            return { success: false, message: 'Sold price must be zero or a positive amount.' };
        }
        const allPlayers = this.db.getAllPlayers();
        const otherAssigned = allPlayers.filter((p) => p.id !== playerId && p.status === 'SOLD' && p.winningTeamId === targetTeam.id);
        if (existing.winningTeamId !== targetTeam.id && otherAssigned.length >= targetTeam.maxSlots) {
            return {
                success: false,
                message: `${targetTeam.name} (${targetTeam.code}) squad is already full (${targetTeam.maxSlots}/${targetTeam.maxSlots}).`,
            };
        }
        const otherSpent = otherAssigned.reduce((sum, p) => sum + (p.soldPrice || 0), 0);
        if (otherSpent + nextSoldPrice > targetTeam.totalPurse) {
            return {
                success: false,
                message: `${targetTeam.name} only has ${rulesEngine_1.BidRulesEngine.formatINR(Math.max(0, targetTeam.totalPurse - otherSpent))} available before this purchase.`,
            };
        }
        const updated = this.db.updatePlayer(playerId, {
            status: 'SOLD',
            soldPrice: nextSoldPrice,
            winningTeamId: targetTeam.id,
            currentBid: nextSoldPrice,
            currentHighBidderId: targetTeam.id,
        });
        if (this.db.reconcileTeamsFromPlayers()) {
            this.db.persistTeamsToDisk();
        }
        const freshTeam = this.db.getTeam(targetTeam.id) || targetTeam;
        this.recentSales = this.recentSales.map((s) => s.player.id === playerId
            ? { ...s, player: this.toLightweightPlayer(updated), team: freshTeam, price: nextSoldPrice }
            : s);
        this.notifyStateChange();
        return {
            success: true,
            message: `Updated ${updated.name}: assigned to ${targetTeam.name} (${targetTeam.code}) at ${rulesEngine_1.BidRulesEngine.formatINR(nextSoldPrice)}. Team budgets updated.`,
            player: this.toLightweightPlayer(updated),
        };
    }
    // Action 9G: Manually assign/add any player directly into a franchise squad (works for UPCOMING, UNSOLD, or ON_BLOCK)
    assignPlayerToTeam(playerId, updates) {
        const existing = this.db.getPlayer(playerId);
        if (!existing) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        if (existing.status === 'SOLD' && existing.winningTeamId === updates.teamId) {
            return this.updatePlayerSale(playerId, {
                soldPrice: updates.soldPrice ?? (existing.soldPrice || 0),
                winningTeamId: updates.teamId,
            });
        }
        const targetTeam = (updates.teamId || '').trim() ? this.db.getTeam(updates.teamId.trim()) : undefined;
        if (!targetTeam) {
            return { success: false, message: 'Target franchise team not found.' };
        }
        if (existing.tournamentId && targetTeam.tournamentId && existing.tournamentId !== targetTeam.tournamentId) {
            return {
                success: false,
                message: `${targetTeam.name} belongs to a different tournament and cannot add ${existing.name}.`,
            };
        }
        const nextSoldPrice = updates.soldPrice !== undefined ? Number(updates.soldPrice) : Number(existing.basePrice || 0);
        if (!Number.isFinite(nextSoldPrice) || nextSoldPrice < 0) {
            return { success: false, message: 'Rate must be zero or a positive amount.' };
        }
        const allPlayers = this.db.getAllPlayers();
        const otherAssigned = allPlayers.filter((p) => p.id !== playerId && p.status === 'SOLD' && p.winningTeamId === targetTeam.id);
        if (otherAssigned.length >= targetTeam.maxSlots) {
            return {
                success: false,
                message: `${targetTeam.name} (${targetTeam.code}) squad is already full (${targetTeam.maxSlots}/${targetTeam.maxSlots}).`,
            };
        }
        const otherSpent = otherAssigned.reduce((sum, p) => sum + (p.soldPrice || 0), 0);
        if (otherSpent + nextSoldPrice > targetTeam.totalPurse) {
            return {
                success: false,
                message: `${targetTeam.name} only has ${rulesEngine_1.BidRulesEngine.formatINR(Math.max(0, targetTeam.totalPurse - otherSpent))} remaining purse.`,
            };
        }
        // If this player is currently on the live auction block, clear the block cleanly
        const currentSession = this.db.getSession();
        if (currentSession.currentPlayerId === playerId) {
            this.stopTimer();
            this.db.updateSession({
                currentPlayerId: null,
                status: 'IDLE',
                hammerPhase: 0,
                lastHighBid: null,
                lastBidTimestamp: null,
            });
        }
        const updated = this.db.updatePlayer(playerId, {
            registrationStatus: 'CONFIRMED',
            status: 'SOLD',
            soldPrice: nextSoldPrice,
            winningTeamId: targetTeam.id,
            currentBid: nextSoldPrice,
            currentHighBidderId: targetTeam.id,
        });
        if (this.db.reconcileTeamsFromPlayers()) {
            this.db.persistTeamsToDisk();
        }
        const freshTeam = this.db.getTeam(targetTeam.id) || targetTeam;
        this.recentSales = [
            { player: this.toLightweightPlayer(updated), team: freshTeam, price: nextSoldPrice, timestamp: Date.now() },
            ...this.recentSales.filter((s) => s.player.id !== playerId),
        ];
        this.notifyStateChange();
        return {
            success: true,
            message: `Added ${updated.name} to ${targetTeam.name} (${targetTeam.code}) at ${rulesEngine_1.BidRulesEngine.formatINR(nextSoldPrice)}.`,
            player: this.toLightweightPlayer(updated),
        };
    }
    // Action 9D: Reset all SOLD/UNSOLD/active bids while keeping ALL registered players, photos, and team names intact
    resetAuctionSalesOnly(tournamentId) {
        this.stopTimer();
        const tid = tournamentId?.trim();
        if (tid) {
            this.recentSales = this.recentSales.filter((s) => s.player.tournamentId !== tid);
        }
        else {
            this.recentSales = [];
        }
        const { resetCount } = this.db.resetAuctionSalesOnly(tid);
        this.notifyStateChange();
        return {
            success: true,
            resetCount,
            message: resetCount > 0
                ? `Cleared ${resetCount} auction outcome(s) & refunded team purses. All registered players and team names were preserved.`
                : 'All players in this tournament are already in queue and team purses are full.',
        };
    }
    // Action 9E: Manually promote a Waiting List player to Confirmed
    promotePlayer(playerId) {
        const existing = this.db.getPlayer(playerId);
        if (!existing) {
            return { success: false, message: `Player ${playerId} not found.` };
        }
        const player = this.db.promotePlayer(playerId);
        this.notifyStateChange();
        return {
            success: true,
            message: `"${player.name}" promoted to Confirmed List!`,
            player,
        };
    }
    // Action 9F: Auto-promote waiting list players if tournament confirmed limit was increased
    syncTournamentLimits(tournamentId) {
        const confirmedCap = this.getConfirmedCapForTournament(tournamentId);
        if (confirmedCap === null)
            return [];
        const promoted = [];
        while (true) {
            const next = this.db.promoteNextWaitlistedPlayer(tournamentId, confirmedCap);
            if (!next)
                break;
            promoted.push(next);
        }
        if (promoted.length > 0) {
            this.notifyStateChange();
        }
        return promoted;
    }
    // Action 9C: Auctioneer clears all players from the auction roster
    clearAllPlayers() {
        this.stopTimer();
        const { removedCount } = this.db.clearAllPlayers();
        this.recentSales = [];
        this.notifyStateChange();
        return {
            success: true,
            message: `Cleared all ${removedCount} players from the auction roster.`,
            removedCount,
        };
    }
    // Action 10: Set common minimum base price for players (scoped by tournament)
    setCommonMinBasePrice(amount, applyToAll = true, tournamentId) {
        if (!amount || amount <= 0) {
            return { success: false, message: 'Invalid minimum base price provided.', minBasePrice: 0, affectedCount: 0 };
        }
        const result = this.db.setCommonMinBasePrice(amount, applyToAll, tournamentId);
        this.notifyStateChange();
        const formatted = amount >= 10000000
            ? `₹${(amount / 10000000).toFixed(2)} Cr`
            : `₹${(amount / 100000).toFixed(2)} Lakh`;
        return {
            success: true,
            message: `Common minimum base price set to ${formatted}${applyToAll ? ` (${result.count} players updated)` : ''}.`,
            minBasePrice: result.minBasePrice,
            affectedCount: result.count,
        };
    }
    // Action 11: Set maximum purse balance per team (scoped by tournament)
    setMaxPursePerTeam(amount, applyToAll = true, tournamentId) {
        if (!amount || amount <= 0) {
            return { success: false, message: 'Invalid maximum purse balance provided.', maxPursePerTeam: 0, affectedCount: 0 };
        }
        const result = this.db.setMaxPursePerTeam(amount, applyToAll, tournamentId);
        this.notifyStateChange();
        const formatted = amount >= 10000000
            ? `₹${(amount / 10000000).toFixed(2)} Cr`
            : `₹${(amount / 100000).toFixed(2)} Lakh`;
        return {
            success: true,
            message: `Maximum purse balance per team set to ${formatted}${applyToAll ? ` (${result.count} teams updated)` : ''}.`,
            maxPursePerTeam: result.maxPursePerTeam,
            affectedCount: result.count,
        };
    }
    // Action 12: Set total players / squad slots per team (scoped by tournament)
    setTotalPlayersPerTeam(slots, applyToAll = true, tournamentId) {
        if (!slots || slots < 1) {
            return { success: false, message: 'Invalid total players count provided.', totalPlayersPerTeam: 0, affectedCount: 0 };
        }
        const result = this.db.setTotalPlayersPerTeam(slots, applyToAll, tournamentId);
        this.notifyStateChange();
        return {
            success: true,
            message: `Total players per team set to ${slots} players${applyToAll ? ` (${result.count} teams updated)` : ''}.`,
            totalPlayersPerTeam: result.totalPlayersPerTeam,
            affectedCount: result.count,
        };
    }
    // Action 12B: Set bid increment slabs per tournament
    setIncrementSlabs(slabs, tournamentId) {
        if (!Array.isArray(slabs) ||
            !slabs.some((s) => s && Number(s.increment) > 0)) {
            return {
                success: false,
                message: 'At least one increment slab with a positive increment step is required.',
                incrementSlabs: [],
                tournamentId: tournamentId || '',
            };
        }
        const result = this.db.setIncrementSlabs(slabs, tournamentId);
        this.notifyStateChange();
        const firstStep = rulesEngine_1.BidRulesEngine.formatINR(result.incrementSlabs[0].increment);
        return {
            success: true,
            message: `Saved ${result.incrementSlabs.length} bid increment slab(s) starting at +${firstStep}.`,
            incrementSlabs: result.incrementSlabs,
            tournamentId: result.tournamentId,
        };
    }
    // Action 13: Toggle player registration open/closed
    setRegistrationOpen(isOpen) {
        const updated = this.db.setRegistrationOpen(isOpen);
        this.notifyStateChange();
        return {
            success: true,
            isRegistrationOpen: updated,
            message: updated
                ? 'Player registration is now ON. Existing registration links remain active and unchanged.'
                : 'Player registration is now OFF. Existing registration links are preserved.',
        };
    }
    // Internal Countdown Timer (Disabled per user requirement)
    startTimerTicker() {
        // Timer feature disabled: auction is manually controlled by the auctioneer
        this.stopTimer();
    }
    handleTimerExpiry() {
        // Timer feature disabled
        this.stopTimer();
    }
    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }
}
exports.AuctionStateMachine = AuctionStateMachine;
