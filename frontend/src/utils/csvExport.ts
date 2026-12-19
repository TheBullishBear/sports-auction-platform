import { Player, Team } from '../types';
import { formatTournamentName } from './tournamentUtils';

const escapeCsvValue = (value: unknown): string => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Exports player registration and auction details to an Excel-compatible UTF-8 CSV file.
 */
export const downloadPlayersCsv = (
  players: Player[],
  teams: Team[],
  label: string = 'players'
): void => {
  // Compute waitlist order per tournament for accurate export
  const waitlistRankById = new Map<string, number>();
  const waitingByTournament = new Map<string, Player[]>();
  players.forEach((p) => {
    if (p.registrationStatus === 'WAITING') {
      const key = p.tournamentId || '__default__';
      const bucket = waitingByTournament.get(key) || [];
      bucket.push(p);
      waitingByTournament.set(key, bucket);
    }
  });
  waitingByTournament.forEach((bucket) => {
    bucket
      .sort((a, b) => (a.registeredAt || a.orderIndex) - (b.registeredAt || b.orderIndex))
      .forEach((p, idx) => waitlistRankById.set(p.id, idx + 1));
  });

  const headers = [
    'Lot #',
    'Player ID',
    'Name',
    'Age',
    'Contact Number (whatsapp number only)',
    'Alternate Number (whatsapp number only)',
    'Village Name',
    'Tournament',
    'Registration Status',
    'Waiting List Position',
    'Role',
    'Batting Style',
    'Bowling Style',
    'Base Price (INR)',
    'Auction Status',
    'Sold Price (INR)',
    'Winning Team',
    'Registered At',
  ];

  const rows = players.map((p) => {
    const teamName = p.winningTeamId
      ? teams.find((t) => t.id === p.winningTeamId)?.name || p.winningTeamId
      : '';
    const regStatus = p.registrationStatus || 'CONFIRMED';
    const waitlistPos = waitlistRankById.get(p.id) ?? '';
    const registeredAtStr = p.registeredAt ? new Date(p.registeredAt).toLocaleString() : '';

    return [
      p.orderIndex,
      p.id,
      p.name,
      p.age ?? '',
      p.contactNumber ?? '',
      p.alternateNumber ?? '',
      p.villageName || p.city || '',
      formatTournamentName(p.tournamentName),
      regStatus,
      waitlistPos,
      p.role,
      p.stats?.battingStyle ?? '',
      p.stats?.bowlingStyle ?? '',
      p.basePrice ?? '',
      p.status,
      p.soldPrice ?? '',
      teamName,
      registeredAtStr,
    ].map(escapeCsvValue);
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvValue).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'players';
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `${slug}-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
