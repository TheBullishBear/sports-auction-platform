"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BidRulesEngine = exports.DEFAULT_INCREMENT_SLABS = void 0;
exports.DEFAULT_INCREMENT_SLABS = [
    { upTo: 100000, increment: 10000 }, // Under 1 Lakh: +10,000
    { upTo: 500000, increment: 50000 }, // 1 Lakh to < 5 Lakh: +50,000
    { upTo: 1000000, increment: 100000 }, // 5 Lakh to < 10 Lakh: +1 Lakh
    { upTo: 10000000, increment: 1000000 }, // 10 Lakh to < 1 Cr: +10 Lakhs
    { upTo: 50000000, increment: 2500000 }, // 1 Cr to < 5 Cr: +25 Lakhs
    { upTo: 100000000, increment: 5000000 }, // 5 Cr to < 10 Cr: +50 Lakhs
    { upTo: null, increment: 10000000 }, // 10 Cr and above: +1 Crore
];
class BidRulesEngine {
    /** Sort and sanitize increment slabs, keeping bounded tiers ascending and one catch-all tier at the end. */
    static normalizeSlabs(slabs) {
        if (!Array.isArray(slabs) || slabs.length === 0) {
            return exports.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s }));
        }
        const bounded = slabs
            .filter((s) => s && s.upTo !== null && s.upTo !== undefined && Number(s.upTo) > 0 && Number(s.increment) > 0)
            .map((s) => ({ upTo: Math.round(Number(s.upTo)), increment: Math.round(Number(s.increment)) }))
            .sort((a, b) => a.upTo - b.upTo);
        // Deduplicate identical thresholds (keep the later/explicit entry)
        const dedupedBounded = [];
        for (const tier of bounded) {
            const existingIdx = dedupedBounded.findIndex((t) => t.upTo === tier.upTo);
            if (existingIdx >= 0) {
                dedupedBounded[existingIdx] = tier;
            }
            else {
                dedupedBounded.push(tier);
            }
        }
        const unlimited = slabs.find((s) => s && (s.upTo === null || s.upTo === undefined) && Number(s.increment) > 0);
        if (unlimited) {
            return [...dedupedBounded, { upTo: null, increment: Math.round(Number(unlimited.increment)) }];
        }
        if (dedupedBounded.length === 0) {
            return exports.DEFAULT_INCREMENT_SLABS.map((s) => ({ ...s }));
        }
        // Ensure a catch-all final tier exists so bids above the top finite bound still advance cleanly
        const lastIncrement = dedupedBounded[dedupedBounded.length - 1].increment;
        if (dedupedBounded.length === 1) {
            return [{ upTo: null, increment: lastIncrement }];
        }
        return dedupedBounded;
    }
    // Dynamic increment slabs based on current bid, base price, and tournament slab config
    static calculateIncrement(currentBid, basePrice, slabs) {
        if (currentBid === 0) {
            return basePrice; // Opening bid is the base price
        }
        const activeSlabs = this.normalizeSlabs(slabs);
        for (const slab of activeSlabs) {
            if (slab.upTo === null || currentBid < slab.upTo) {
                return slab.increment;
            }
        }
        return activeSlabs[activeSlabs.length - 1].increment;
    }
    static calculateNextMinimumBid(player, slabs) {
        if (player.currentBid === 0) {
            return player.basePrice;
        }
        const increment = this.calculateIncrement(player.currentBid, player.basePrice, slabs);
        return player.currentBid + increment;
    }
    // Helper to format currency in INR Crores or Lakhs
    static formatINR(amount) {
        if (amount >= 10000000) {
            const cr = amount / 10000000;
            return cr % 1 === 0 ? `₹${cr} Cr` : `₹${cr.toFixed(2)} Cr`;
        }
        else if (amount >= 100000) {
            const lakh = amount / 100000;
            return lakh % 1 === 0 ? `₹${lakh} Lakh` : `₹${lakh.toFixed(2)} Lakh`;
        }
        return `₹${amount.toLocaleString('en-IN')}`;
    }
    // Calculate required reserve and maximum allowable bid for a franchise
    static calculatePurseReserve(team, session) {
        const teamConfig = team.tournamentId && session.tournamentConfigs?.[team.tournamentId]
            ? session.tournamentConfigs[team.tournamentId]
            : undefined;
        const targetSlots = teamConfig?.totalPlayersPerTeam || session.totalPlayersPerTeam || team.maxSlots || team.minSlots || 11;
        // Slots remaining to be acquired after winning the current player lot
        const remainingSlotsNeeded = Math.max(0, targetSlots - team.currentSlots - 1);
        const basePriceReserve = teamConfig?.minBasePrice || session.minBasePrice || 20000000;
        const requiredReserve = remainingSlotsNeeded * basePriceReserve;
        const maxAffordableBid = Math.max(0, team.remainingPurse - requiredReserve);
        return {
            targetSlots,
            remainingSlotsNeeded,
            basePriceReserve,
            requiredReserve,
            maxAffordableBid,
        };
    }
    static validateBid(player, team, session, bidAmount) {
        // 1. Auction State Constraint
        if (session.status !== 'BIDDING_ACTIVE' &&
            session.status !== 'HAMMER_GOING_1' &&
            session.status !== 'HAMMER_GOING_2' &&
            session.status !== 'HAMMER_FINAL_CALL') {
            return {
                valid: false,
                errorCode: 'AUCTION_NOT_ACTIVE',
                reason: `Bidding is not currently active (Current State: ${session.status})`,
            };
        }
        if (session.currentPlayerId !== player.id || player.status !== 'ON_BLOCK') {
            return {
                valid: false,
                errorCode: 'PLAYER_NOT_ON_BLOCK',
                reason: `Player ${player.name} is not currently on the auction block`,
            };
        }
        if (player.tournamentId && team.tournamentId && player.tournamentId !== team.tournamentId) {
            return {
                valid: false,
                errorCode: 'PLAYER_NOT_ON_BLOCK',
                reason: `${team.name} (${team.code}) belongs to a different tournament and cannot bid on ${player.name}.`,
            };
        }
        // 2. Self-Bid Constraint
        if (player.currentHighBidderId === team.id) {
            return {
                valid: false,
                errorCode: 'ALREADY_HIGHEST_BIDDER',
                reason: `${team.name} already holds the highest active bid for ${player.name}`,
            };
        }
        // 3. Minimum Bid Amount & Increment Constraint (respects player's tournament slab rules)
        const tid = player.tournamentId || team.tournamentId || session.activeTournamentId;
        const slabs = tid ? session.tournamentConfigs?.[tid]?.incrementSlabs : undefined;
        const minRequiredBid = this.calculateNextMinimumBid(player, slabs);
        if (bidAmount < minRequiredBid) {
            return {
                valid: false,
                errorCode: 'INVALID_BID_AMOUNT',
                reason: `Bid amount ${this.formatINR(bidAmount)} is lower than minimum allowed bid ${this.formatINR(minRequiredBid)}`,
            };
        }
        // 4. Roster Slots Constraint
        if (team.currentSlots >= team.maxSlots) {
            return {
                valid: false,
                errorCode: 'ROSTER_LIMIT_REACHED',
                reason: `${team.name} has already reached the maximum roster limit (${team.maxSlots} players)`,
            };
        }
        // 5. Overseas Slots Constraint
        if (player.isOverseas && team.currentOverseas >= team.maxOverseas) {
            return {
                valid: false,
                errorCode: 'OVERSEAS_LIMIT_REACHED',
                reason: `${team.name} has exhausted its overseas quota (${team.maxOverseas} overseas players)`,
            };
        }
        // 6. Remaining Purse Constraint (Direct Overdraft Prevention)
        if (team.remainingPurse < bidAmount) {
            return {
                valid: false,
                errorCode: 'INSUFFICIENT_PURSE',
                reason: `${team.name} has insufficient purse balance (Balance: ${this.formatINR(team.remainingPurse)}, Attempted Bid: ${this.formatINR(bidAmount)})`,
            };
        }
        // 7. Purse Reserve Constraint (Must retain enough to fill remaining squad slots at minimum base price)
        const { targetSlots, remainingSlotsNeeded, basePriceReserve, requiredReserve, maxAffordableBid } = this.calculatePurseReserve(team, session);
        if (bidAmount > maxAffordableBid) {
            return {
                valid: false,
                errorCode: 'PURSE_RESERVE_VIOLATION',
                reason: `${team.name} cannot bid ${this.formatINR(bidAmount)}! With ${team.currentSlots} of ${targetSlots} players signed, you must reserve ${this.formatINR(requiredReserve)} to buy the next ${remainingSlotsNeeded} player(s) at base price (${this.formatINR(basePriceReserve)} each). Maximum allowable bid on this player is ${this.formatINR(maxAffordableBid)}.`,
                requiredPurseReserve: requiredReserve,
                maxAffordableBid: maxAffordableBid,
            };
        }
        return { valid: true };
    }
}
exports.BidRulesEngine = BidRulesEngine;
