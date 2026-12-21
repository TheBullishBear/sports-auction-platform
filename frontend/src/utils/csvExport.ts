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

export interface ParsedCsvPlayerRow {
  name: string;
  age?: number;
  contactNumber?: string;
  alternateNumber?: string;
  villageName?: string;
  tournamentName?: string;
  registrationStatus?: 'CONFIRMED' | 'WAITING';
  role?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  basePrice?: number;
  avatarUrl?: string;
}

const splitCsvLine = (line: string): string[] => {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols.map((c) => c.trim());
};

/**
 * Parses an exported players CSV file (or compatible spreadsheet CSV) into structured rows.
 */
export const parsePlayersCsvText = (csvText: string): ParsedCsvPlayerRow[] => {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return [];

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const rawHeaders = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (...candidates: string[]) =>
    rawHeaders.findIndex((h) => candidates.some((c) => h === c || h.startsWith(c)));

  const nameIdx = findCol('name', 'player name', 'full name');
  if (nameIdx === -1) return [];

  const ageIdx = findCol('age');
  const contactIdx = findCol('contact number', 'whatsapp', 'phone', 'mobile');
  const altIdx = findCol('alternate number', 'alternate', 'alt');
  const villageIdx = findCol('village name', 'village', 'city');
  const tournIdx = findCol('tournament');
  const regStatusIdx = findCol('registration status');
  const roleIdx = findCol('role', 'category');
  const batIdx = findCol('batting style', 'batting');
  const bowlIdx = findCol('bowling style', 'bowling');
  const basePriceIdx = findCol('base price');
  const avatarIdx = findCol('avatar', 'photo');

  const rows: ParsedCsvPlayerRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameIdx] || '').trim();
    if (!name) continue;

    const rawReg = regStatusIdx >= 0 ? (cols[regStatusIdx] || '').toUpperCase() : '';
    rows.push({
      name,
      age: ageIdx >= 0 && Number(cols[ageIdx]) > 0 ? Number(cols[ageIdx]) : undefined,
      contactNumber: contactIdx >= 0 ? cols[contactIdx] || undefined : undefined,
      alternateNumber: altIdx >= 0 ? cols[altIdx] || undefined : undefined,
      villageName: villageIdx >= 0 ? cols[villageIdx] || undefined : undefined,
      tournamentName: tournIdx >= 0 ? cols[tournIdx] || undefined : undefined,
      registrationStatus: rawReg === 'WAITING' ? 'WAITING' : 'CONFIRMED',
      role: roleIdx >= 0 ? cols[roleIdx] || undefined : undefined,
      battingStyle: batIdx >= 0 ? cols[batIdx] || undefined : undefined,
      bowlingStyle: bowlIdx >= 0 ? cols[bowlIdx] || undefined : undefined,
      basePrice:
        basePriceIdx >= 0 && Number(cols[basePriceIdx]) > 0
          ? Number(cols[basePriceIdx])
          : undefined,
      avatarUrl: avatarIdx >= 0 ? cols[avatarIdx] || undefined : undefined,
    });
  }
  return rows;
};
