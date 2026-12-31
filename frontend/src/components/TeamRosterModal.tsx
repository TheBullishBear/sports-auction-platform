import React, { useEffect, useMemo, useState } from 'react';
import { X, Users, Wallet, Edit3, Trash2, Save, AlertCircle, Coins, UserPlus, Search } from 'lucide-react';
import { useAuction } from '../context/AuctionContext';
import { Player, PlayerRole } from '../types';
import { formatTournamentName } from '../utils/tournamentUtils';

interface TeamRosterModalProps {
  teamId: string | null;
  onClose: () => void;
  onFeedback?: (msg: string) => void;
}

export const TeamRosterModal: React.FC<TeamRosterModalProps> = ({
  teamId,
  onClose,
  onFeedback,
}) => {
  const {
    snapshot,
    isEffectiveAdmin,
    updatePlayerSale,
    assignPlayerToTeam,
    addNewPlayer,
    requeuePlayer,
    formatCurrency,
  } = useAuction();

  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editSoldPrice, setEditSoldPrice] = useState<string>('');
  const [editTeamId, setEditTeamId] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Manual Add Player into Squad State
  const [isAddingToSquad, setIsAddingToSquad] = useState<boolean>(false);
  const [addMode, setAddMode] = useState<'POOL' | 'NEW'>('POOL');
  const [poolSearch, setPoolSearch] = useState<string>('');
  const [selectedPoolPlayerId, setSelectedPoolPlayerId] = useState<string>('');
  const [addRateInput, setAddRateInput] = useState<string>('');
  const [newQuickName, setNewQuickName] = useState<string>('');
  const [newQuickRole, setNewQuickRole] = useState<PlayerRole>('All-Rounder');
  const [newQuickVillage, setNewQuickVillage] = useState<string>('');
  const [isAddingSubmitting, setIsAddingSubmitting] = useState<boolean>(false);

  const team = snapshot && teamId ? snapshot.teams.find((t) => t.id === teamId) || null : null;

  const poolCandidates = useMemo(() => {
    if (!snapshot || !team) return [];
    const q = poolSearch.trim().toLowerCase();
    return snapshot.playersQueue
      .filter((p) => {
        if (p.status === 'SOLD') return false;
        if (team.tournamentId && p.tournamentId && p.tournamentId !== team.tournamentId) return false;
        if (q) {
          const match =
            p.name.toLowerCase().includes(q) ||
            (p.villageName || '').toLowerCase().includes(q) ||
            (p.contactNumber || '').includes(q) ||
            p.role.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [snapshot, team, poolSearch]);

  // Keep selectedPoolPlayerId strictly synced with filtered poolCandidates so searching never submits a stale/first player
  useEffect(() => {
    if (!isAddingToSquad || addMode !== 'POOL' || !snapshot || !team) return;
    if (poolCandidates.length === 0) {
      if (selectedPoolPlayerId !== '') setSelectedPoolPlayerId('');
      return;
    }
    const stillVisible = poolCandidates.some((p) => p.id === selectedPoolPlayerId);
    if (!stillVisible) {
      const nextFirst = poolCandidates[0];
      setSelectedPoolPlayerId(nextFirst.id);
      const defaultMin =
        (team.tournamentId && snapshot.session.tournamentConfigs?.[team.tournamentId]?.minBasePrice) ||
        snapshot.session.minBasePrice ||
        10000;
      setAddRateInput(String(nextFirst.basePrice ?? defaultMin));
    }
  }, [isAddingToSquad, addMode, poolCandidates, selectedPoolPlayerId, snapshot, team]);

  if (!teamId || !snapshot || !team) return null;

  const acquiredPlayers = snapshot.playersQueue
    .filter((p) => p.status === 'SOLD' && p.winningTeamId === team.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const purseSpent = Math.max(0, team.totalPurse - team.remainingPurse);

  const startEdit = (p: Player) => {
    setModalError(null);
    setEditingPlayerId(p.id);
    setEditSoldPrice(String(p.soldPrice ?? 0));
    setEditTeamId(p.winningTeamId || team.id);
  };

  const cancelEdit = () => {
    setEditingPlayerId(null);
    setModalError(null);
  };

  const handleSaveSale = async (p: Player) => {
    const parsedPrice = Number(editSoldPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setModalError('Please enter a valid non-negative price in INR.');
      return;
    }

    setModalError(null);
    setIsSaving(true);
    try {
      const res = await updatePlayerSale(p.id, {
        soldPrice: parsedPrice,
        winningTeamId: editTeamId || team.id,
      });
      if (res.success) {
        setEditingPlayerId(null);
        onFeedback?.(res.message);
      } else {
        setModalError(res.message || 'Failed to update purchase.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveFromTeam = async (p: Player) => {
    const confirmed = window.confirm(
      `Remove "${p.name}" from ${team.name} (${team.code})?\n\n` +
        `• "${p.name}" stays in your real player pool (returned to In Queue)\n` +
        `• ${formatCurrency(p.soldPrice || 0)} and 1 squad slot will be refunded to ${team.code}.`
    );
    if (!confirmed) return;

    setModalError(null);
    setRemovingId(p.id);
    try {
      const res = await requeuePlayer(p.id);
      if (res.success) {
        if (editingPlayerId === p.id) setEditingPlayerId(null);
        onFeedback?.(res.message);
      } else {
        setModalError(res.message || 'Failed to remove player from team.');
      }
    } finally {
      setRemovingId(null);
    }
  };

  const openAddToSquad = () => {
    setModalError(null);
    setPoolSearch('');
    const firstPool = snapshot.playersQueue
      .filter(
        (p) =>
          p.status !== 'SOLD' &&
          (!team.tournamentId || !p.tournamentId || p.tournamentId === team.tournamentId)
      )
      .sort((a, b) => a.orderIndex - b.orderIndex)[0];
    setSelectedPoolPlayerId(firstPool?.id || '');
    const defaultMin =
      (team.tournamentId && snapshot.session.tournamentConfigs?.[team.tournamentId]?.minBasePrice) ||
      snapshot.session.minBasePrice ||
      10000;
    setAddRateInput(String(firstPool?.basePrice ?? defaultMin));
    setIsAddingToSquad((prev) => !prev);
  };

  const handleManualAddToSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const rate = Number(addRateInput);
    if (!Number.isFinite(rate) || rate < 0) {
      setModalError('Please enter a valid non-negative rate in INR.');
      return;
    }

    setIsAddingSubmitting(true);
    try {
      if (addMode === 'POOL') {
        const chosenPlayer = poolCandidates.find((p) => p.id === selectedPoolPlayerId) || null;
        if (!chosenPlayer) {
          setModalError(
            poolCandidates.length > 0
              ? 'Please select a player from the filtered list.'
              : 'No available player matches your search.'
          );
          return;
        }
        const res = await assignPlayerToTeam(chosenPlayer.id, {
          teamId: team.id,
          soldPrice: rate,
        });
        if (res.success) {
          setIsAddingToSquad(false);
          onFeedback?.(res.message);
        } else {
          setModalError(res.message || 'Failed to add player to team.');
        }
      } else {
        if (!newQuickName.trim()) {
          setModalError('Please enter the player full name.');
          return;
        }
        const created = await addNewPlayer({
          name: newQuickName.trim().toUpperCase(),
          role: newQuickRole,
          villageName: newQuickVillage.trim() || undefined,
          city: newQuickVillage.trim() || undefined,
          tournamentId: team.tournamentId,
          basePrice: rate || 10000,
          source: 'admin',
          registrationStatus: 'CONFIRMED',
        });
        if (!created.success || !created.player) {
          setModalError(created.message || 'Failed to create player.');
          return;
        }
        const assigned = await assignPlayerToTeam(created.player.id, {
          teamId: team.id,
          soldPrice: rate,
        });
        if (assigned.success) {
          setNewQuickName('');
          setNewQuickVillage('');
          setIsAddingToSquad(false);
          onFeedback?.(assigned.message);
        } else {
          setModalError(assigned.message || 'Player created, but failed to assign to team.');
        }
      }
    } finally {
      setIsAddingSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center font-display font-black text-sm border-2 shrink-0 overflow-hidden bg-amber-200"
              style={{ borderColor: team.primaryColor }}
            >
              {team.logo ? (
                <img src={team.logo} alt={team.name} className="w-full h-full object-contain p-1" />
              ) : (
                <span style={{ color: team.primaryColor }}>{team.code}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display font-black text-lg text-white truncate">
                  {team.name}
                </h3>
                <span
                  className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: `${team.primaryColor}25`,
                    color: team.primaryColor === '#000000' ? '#ffffff' : team.primaryColor,
                    border: `1px solid ${team.primaryColor}55`,
                  }}
                >
                  {team.code}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Purchased Squad &amp; Spend Breakdown
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isEffectiveAdmin && (
              <button
                type="button"
                onClick={openAddToSquad}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-black uppercase tracking-wider transition-all cursor-pointer ${
                  isAddingToSquad
                    ? 'bg-slate-800 text-slate-200 border border-slate-700'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isAddingToSquad ? 'Close Form' : `+ Add Player to ${team.code}`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Budget & Squad Summary Strip */}
        <div className="grid grid-cols-3 gap-3 px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 text-xs">
          <div className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Wallet className="w-3 h-3 text-emerald-400" />
              <span>Remaining Purse</span>
            </div>
            <div className="font-display font-black text-base text-emerald-400 mt-0.5">
              {formatCurrency(team.remainingPurse)}
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Coins className="w-3 h-3 text-amber-400" />
              <span>Purse Spent</span>
            </div>
            <div className="font-display font-black text-base text-amber-300 mt-0.5">
              {formatCurrency(purseSpent)}
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-sky-400" />
              <span>Total Squad</span>
            </div>
            <div className="font-display font-black text-base text-white mt-0.5">
              {acquiredPlayers.length} / {team.maxSlots}
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {modalError && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{modalError}</span>
          </div>
        )}

        {/* Manual Add Player to Squad Panel */}
        {isEffectiveAdmin && isAddingToSquad && (
          <form
            onSubmit={handleManualAddToSquad}
            className="mx-5 mt-4 p-4 rounded-2xl bg-slate-800/70 border border-emerald-500/40 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-display font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Manually Add Player to {team.name}</span>
              </span>
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => setAddMode('POOL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    addMode === 'POOL' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  From Player Pool
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('NEW')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    addMode === 'NEW' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  New Player
                </button>
              </div>
            </div>

            {addMode === 'POOL' ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Search Pool Player
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={poolSearch}
                      onChange={(e) => setPoolSearch(e.target.value)}
                      placeholder="Filter by name, village, phone..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Select Player ({poolCandidates.length} available)
                  </label>
                  <select
                    value={selectedPoolPlayerId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setSelectedPoolPlayerId(pid);
                      const chosen = poolCandidates.find((p) => p.id === pid);
                      if (chosen) setAddRateInput(String(chosen.basePrice || 0));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
                  >
                    {poolCandidates.length === 0 ? (
                      <option value="">No available players match</option>
                    ) : (
                      poolCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.orderIndex} {p.name} ({p.role}{p.villageName ? ` • ${p.villageName}` : ''})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Player Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newQuickName}
                    onChange={(e) => setNewQuickName(e.target.value)}
                    placeholder="Full Name..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold uppercase focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Role
                  </label>
                  <select
                    value={newQuickRole}
                    onChange={(e) => setNewQuickRole(e.target.value as PlayerRole)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
                  >
                    <option value="Batter">Batter</option>
                    <option value="Bowler">Bowler</option>
                    <option value="All-Rounder">All-Rounder</option>
                    <option value="Wicketkeeper">Wicketkeeper</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Village (Optional)
                  </label>
                  <input
                    type="text"
                    value={newQuickVillage}
                    onChange={(e) => setNewQuickVillage(e.target.value)}
                    placeholder="Village..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div className="w-48">
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                  Purchase Rate (INR) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={addRateInput}
                  onChange={(e) => setAddRateInput(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs font-bold focus:outline-none focus:border-emerald-400"
                />
                <span className="text-[10px] text-amber-300 font-semibold mt-0.5 block">
                  Preview: {formatCurrency(Number(addRateInput) || 0)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingToSquad(false)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSubmitting || (addMode === 'POOL' && !selectedPoolPlayerId)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isAddingSubmitting ? 'Adding...' : `Add to ${team.code}`}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Purchased Players List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {acquiredPlayers.length === 0 ? (
            <div className="py-12 text-center rounded-2xl bg-slate-800/30 border border-dashed border-slate-800">
              <Users className="w-9 h-9 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">No players purchased yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Players sold to {team.name} will appear here with their purchase rate.
              </p>
            </div>
          ) : (
            acquiredPlayers.map((p) => {
              const isEditing = editingPlayerId === p.id;
              const isRemoving = removingId === p.id;

              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={p.avatarUrl}
                        alt={p.name}
                        className="w-11 h-11 rounded-xl object-cover bg-slate-800 border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            #{p.orderIndex}
                          </span>
                          <span className="font-display font-bold text-sm text-white truncate">
                            {p.name}
                          </span>
                          {p.age && (
                            <span className="text-[10px] text-amber-300 font-mono">({p.age}y)</span>
                          )}
                        </div>
                        <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span className="text-slate-300 font-semibold">{p.role}</span>
                          {p.tournamentName && (
                            <span className="text-sky-300 font-semibold">
                              • {formatTournamentName(p.tournamentName)}
                            </span>
                          )}
                          {(p.villageName || p.city) && (
                            <span>• {p.villageName || p.city}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-display font-black text-sm">
                        {formatCurrency(p.soldPrice || 0)}
                      </div>

                      {isEffectiveAdmin && !isEditing && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            title="Edit sold rate or transfer to another team"
                            className="p-2 rounded-xl bg-slate-800 hover:bg-amber-500 text-slate-300 hover:text-slate-950 border border-slate-700 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isRemoving}
                            onClick={() => handleRemoveFromTeam(p)}
                            title="Remove from team, return player to queue & refund team budget"
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isRemoving ? 'Refunding...' : 'Remove'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Inline Edit Form (Price & Assigned Team) */}
                  {isEffectiveAdmin && isEditing && (
                    <div className="pt-3 border-t border-slate-700/70 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                          Sold Rate (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100000}
                          value={editSoldPrice}
                          onChange={(e) => setEditSoldPrice(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono font-bold focus:outline-none focus:border-amber-400"
                        />
                        <span className="text-[10px] text-amber-300 font-semibold mt-0.5 block">
                          Preview: {formatCurrency(Number(editSoldPrice) || 0)}
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                          Assigned Team
                        </label>
                        <select
                          value={editTeamId}
                          onChange={(e) => setEditTeamId(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                        >
                          {snapshot.teams
                            .filter(
                              (t) =>
                                !team.tournamentId || !t.tournamentId || t.tournamentId === team.tournamentId
                            )
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.code})
                              </option>
                            ))}
                        </select>
                        <span className="text-[10px] text-slate-500 mt-0.5 block">
                          Re-calculates both teams&apos; budgets
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveSale(p)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>
            {isEffectiveAdmin
              ? 'Removing a player refunds the team budget and returns the player to "In Queue".'
              : 'Read-only view. Sign in via Auction Desk (#admin) to edit or remove team purchases.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
