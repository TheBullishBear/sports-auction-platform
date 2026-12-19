import React, { useState, useEffect, useRef } from 'react';
import {
  UserPlus,
  Camera,
  Upload,
  CheckCircle2,
  Sparkles,
  Phone,
  Calendar,
  User,
  Shield,
  ArrowRight,
  Flame,
  Zap,
  Radio,
  FileCheck2,
  RotateCcw,
  Share2,
  Copy,
  Check,
  MapPin,
  Trophy,
  AlertTriangle,
  X,
  Clock,
  Power,
} from 'lucide-react';
import { useAuction } from '../context/AuctionContext';
import { useCricket } from '../context/CricketContext';
import { Player, PlayerRole } from '../types';
import { compressImageFile } from '../utils/imageUtils';
import { formatTournamentName, getTournamentCapacityStats } from '../utils/tournamentUtils';

const getTournamentIdFromUrl = (): string => {
  if (typeof window === 'undefined') return '';
  const hashPart = window.location.hash;
  const qIndex = hashPart.indexOf('?');
  if (qIndex !== -1) {
    const hashParams = new URLSearchParams(hashPart.slice(qIndex + 1));
    const fromHash = hashParams.get('tournament') || hashParams.get('t');
    if (fromHash) return fromHash;
  }
  const searchParams = new URLSearchParams(window.location.search);
  return searchParams.get('tournament') || searchParams.get('t') || '';
};

interface PlayerRegistrationProps {
  onNavigate?: (view: 'admin' | 'franchise' | 'public' | 'register') => void;
}

const renderRoleIcon = (role: PlayerRole) => {
  if (role === 'Batter') {
    return (
      <div className="w-8 h-8 flex items-center justify-center text-2xl leading-none mb-1.5" aria-hidden="true">
        🏏
      </div>
    );
  }

  if (role === 'Bowler') {
    return (
      <svg viewBox="0 0 64 64" className="w-8 h-8 mb-1.5 drop-shadow-md" aria-hidden="true">
        <defs>
          <radialGradient id="tennisBallGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#f3ff9e" />
            <stop offset="45%" stopColor="#a3e635" />
            <stop offset="85%" stopColor="#65a30d" />
            <stop offset="100%" stopColor="#365314" />
          </radialGradient>
          <clipPath id="tennisBallClip">
            <circle cx="32" cy="32" r="26" />
          </clipPath>
        </defs>
        <circle cx="32" cy="32" r="26" fill="url(#tennisBallGrad)" stroke="#3f6212" strokeWidth="1.5" />
        <g clipPath="url(#tennisBallClip)" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.95">
          <path d="M 14 8 C 28 20, 28 44, 14 56" />
          <path d="M 50 8 C 36 20, 36 44, 50 56" />
        </g>
        <ellipse cx="23" cy="20" rx="6" ry="3.5" transform="rotate(-30 23 20)" fill="#ffffff" opacity="0.35" />
      </svg>
    );
  }

  if (role === 'All-Rounder') {
    return (
      <svg viewBox="0 0 64 64" className="w-8 h-8 mb-1.5 drop-shadow-md" aria-hidden="true">
        {/* Tilted Cricket Bat */}
        <g transform="rotate(-35 32 32)">
          <rect x="28" y="4" width="6" height="16" rx="2" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.5" />
          <rect x="23" y="19" width="16" height="36" rx="4" fill="#f59e0b" stroke="#b45309" strokeWidth="1.8" />
          <line x1="31" y1="21" x2="31" y2="53" stroke="#fde68a" strokeWidth="1.8" opacity="0.7" />
        </g>
        {/* Tennis Ball */}
        <circle cx="45" cy="43" r="12" fill="#a3e635" stroke="#3f6212" strokeWidth="1.6" />
        <path d="M 38 35 C 43 40, 43 46, 38 51" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        <path d="M 52 35 C 47 40, 47 46, 52 51" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        {/* Dual Impact Spark */}
        <path d="M 16 14 L 18 19 L 23 20 L 18 22 L 16 27 L 14 22 L 9 20 L 14 19 Z" fill="#fde047" />
      </svg>
    );
  }

  // Wicketkeeper: Pro Cricket Keeping Gloves with padded palm & thumb webbing
  return (
    <svg viewBox="0 0 64 64" className="w-8 h-8 mb-1.5 drop-shadow-md" aria-hidden="true">
      {/* Left Keeping Glove (back/offset) */}
      <g transform="translate(-4, 2) rotate(-8 26 34)">
        <path
          d="M 16 44 L 14 24 C 14 21 17 20 18 23 L 19 29 L 20 17 C 20 14 23 14 23.5 17 L 24 27 L 25.5 16 C 26 13 29 13.5 29 17 L 29 27 L 31 19 C 31.5 16 34.5 16.5 34.5 20 L 34 36 C 36 33 39 34 39 37 C 39 40 35 44 32 46 L 31 53 L 17 53 Z"
          fill="#1e293b"
          stroke="#38bdf8"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x="17" y="47" width="14" height="6" rx="2" fill="#0284c7" />
      </g>
      {/* Right Keeping Glove (front) */}
      <g transform="translate(8, 3) rotate(10 38 34)">
        <path
          d="M 24 46 C 21 44 18 39 18 36 C 18 33 21 32 23 35 L 23 20 C 23 16.5 26 16 26.5 19 L 28 27 L 28.5 16.5 C 29 13.5 32 13.5 32.5 16.5 L 33 27 L 34.5 17 C 35 14 38 14.5 38 17.5 L 38 29 L 39.5 23 C 40.5 20 43.5 21 43 24 L 41 44 L 40 53 L 25 53 Z"
          fill="#0f172a"
          stroke="#f59e0b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Palm Cushion */}
        <ellipse cx="32" cy="36" rx="5.5" ry="6.5" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.2" />
        {/* Wrist Cuff */}
        <rect x="25" y="47" width="15" height="6" rx="2" fill="#f59e0b" />
      </g>
    </svg>
  );
};

export const PlayerRegistration: React.FC<PlayerRegistrationProps> = ({ onNavigate }) => {
  const { snapshot, addNewPlayer, setRegistrationOpen, formatCurrency, isEffectiveAdmin } = useAuction();
  const { tournaments, currentTournament } = useCricket();

  const minBasePrice = snapshot?.session.minBasePrice || 20000000;
  const isRegistrationOpen = snapshot?.session.isRegistrationOpen !== false;
  const [isTogglingReg, setIsTogglingReg] = useState(false);

  // Tournament selection from unique URL (?tournament=<id>) or manual selector
  const [urlTournamentId, setUrlTournamentId] = useState<string>(getTournamentIdFromUrl);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');

  useEffect(() => {
    const syncFromUrl = () => {
      setUrlTournamentId(getTournamentIdFromUrl());
    };
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, []);

  useEffect(() => {
    if (urlTournamentId) {
      setSelectedTournamentId(urlTournamentId);
    } else if (!selectedTournamentId && tournaments.length > 0) {
      setSelectedTournamentId(currentTournament?.id || tournaments[0].id);
    }
  }, [urlTournamentId, tournaments, currentTournament, selectedTournamentId]);

  const urlMatchedTournament = urlTournamentId
    ? tournaments.find((t) => t.id === urlTournamentId) || null
    : null;
  const activeTournament =
    urlMatchedTournament ||
    tournaments.find((t) => t.id === selectedTournamentId) ||
    currentTournament ||
    tournaments[0] ||
    null;
  const isLockedToUrlTournament = Boolean(urlMatchedTournament);

  const registrationUrl =
    typeof window !== 'undefined'
      ? activeTournament
        ? `${window.location.origin}/#register?tournament=${encodeURIComponent(activeTournament.id)}`
        : `${window.location.origin}/#register`
      : 'http://localhost:4000/#register';

  // Streamlined Form State (Per User Requirements)
  const [name, setName] = useState('');
  const [age, setAge] = useState<number | ''>('');
  const [contactNumber, setContactNumber] = useState('');
  const [alternateNumber, setAlternateNumber] = useState('');
  const [villageName, setVillageName] = useState('');
  const [role, setRole] = useState<PlayerRole>('All-Rounder');
  const [battingStyle, setBattingStyle] = useState('Right handed');
  const [bowlingStyle, setBowlingStyle] = useState('Right handed');
  const [avatarUrl, setAvatarUrl] = useState('');

  // UI feedback states
  type ValidationField = 'name' | 'age' | 'contactNumber' | 'alternateNumber' | 'villageName' | null;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<ValidationField>(null);
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [registeredPlayer, setRegisteredPlayer] = useState<Player | null>(null);
  const [registeredWaitlistPos, setRegisteredWaitlistPos] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const capacityStats = getTournamentCapacityStats(snapshot?.playersQueue || [], activeTournament);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const ageInputRef = useRef<HTMLInputElement>(null);
  const contactInputRef = useRef<HTMLInputElement>(null);
  const alternateInputRef = useRef<HTMLInputElement>(null);
  const villageInputRef = useRef<HTMLInputElement>(null);

  const focusField = (field: ValidationField) => {
    if (!field) return;
    const refMap: Record<Exclude<ValidationField, null>, React.RefObject<HTMLInputElement | null>> = {
      name: nameInputRef,
      age: ageInputRef,
      contactNumber: contactInputRef,
      alternateNumber: alternateInputRef,
      villageName: villageInputRef,
    };
    const target = refMap[field].current;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => target.focus(), 120);
    }
  };

  const triggerError = (field: ValidationField, message: string) => {
    setErrorField(field);
    setErrorMsg(message);
    setShowErrorPopup(true);
  };

  const clearFieldError = (field: Exclude<ValidationField, null>) => {
    if (errorField === field) {
      setErrorField(null);
      setErrorMsg(null);
    }
  };

  const getInputClassName = (field: Exclude<ValidationField, null>, extra = '') =>
    `w-full px-4 py-3 rounded-xl border text-white transition-all focus:outline-none ${extra} ${
      errorField === field
        ? 'bg-rose-950/40 border-rose-500 ring-2 ring-rose-500/40 focus:border-rose-400 placeholder:text-rose-300/60'
        : 'bg-slate-800 border-slate-700 focus:border-amber-400 placeholder:text-slate-500'
    }`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(registrationUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.82);
      setAvatarUrl(compressed);
    } catch {
      setErrorMsg('Could not read the selected image. Please try another photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setErrorMsg(null);
    setErrorField(null);
    setShowErrorPopup(false);

    // Validation
    if (!name.trim()) {
      triggerError('name', 'Player Full Name is required.');
      return;
    }
    if (age === '' || Number(age) < 14 || Number(age) > 95) {
      triggerError('age', 'Please enter a valid age between 14 and 95 years.');
      return;
    }
    const cleanContact = contactNumber.trim();
    if (!/^\d{10}$/.test(cleanContact)) {
      triggerError('contactNumber', 'Contact Number must be exactly 10 digits.');
      return;
    }
    const cleanAlternate = alternateNumber.trim();
    if (cleanAlternate && !/^\d{10}$/.test(cleanAlternate)) {
      triggerError('alternateNumber', 'Alternate Number must be exactly 10 digits.');
      return;
    }
    if (!villageName.trim()) {
      triggerError('villageName', 'Village Name is required.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim().toUpperCase(),
        age: Number(age),
        contactNumber: cleanContact,
        alternateNumber: cleanAlternate || undefined,
        villageName: villageName.trim(),
        city: villageName.trim(),
        tournamentId: activeTournament?.id,
        tournamentName: activeTournament?.name ? formatTournamentName(activeTournament.name) : undefined,
        country: 'India',
        isOverseas: false,
        role,
        basePrice: minBasePrice, // Automatically uses tournament common minimum base price
        avatarUrl: avatarUrl.trim() || undefined,
        source: 'registration' as const,
        stats: {
          matches: 0,
          battingStyle,
          bowlingStyle,
          highlights: `${role} • ${battingStyle}${bowlingStyle !== 'None' ? ` • ${bowlingStyle}` : ''}`,
        },
      };

      const res = await addNewPlayer(payload);
      if (res.success && res.player) {
        setRegisteredWaitlistPos(res.waitlistPosition ?? null);
        setRegisteredPlayer(res.player);
      } else {
        triggerError(null, res.message || 'Failed to register player. Please try again.');
      }
    } catch (err: any) {
      triggerError(null, err.message || 'An unexpected error occurred during registration.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setName('');
    setAge('');
    setContactNumber('');
    setAlternateNumber('');
    setVillageName('');
    setRole('All-Rounder');
    setBattingStyle('Right handed');
    setBowlingStyle('Right handed');
    setAvatarUrl('');
    setRegisteredPlayer(null);
    setRegisteredWaitlistPos(null);
    setErrorMsg(null);
    setErrorField(null);
    setShowErrorPopup(false);
  };

  // SUCCESS CONFIRMATION SCREEN
  if (registeredPlayer) {
    const isWaitlisted = registeredPlayer.registrationStatus === 'WAITING' || registeredWaitlistPos !== null;
    const waitlistNum = registeredWaitlistPos || capacityStats.waitlistPositionMap.get(registeredPlayer.id);

    return (
      <div className="max-w-4xl mx-auto px-4 py-12 animate-fade-in">
        <div
          className={`rounded-3xl bg-slate-900 border p-8 shadow-2xl relative overflow-hidden text-center ${
            isWaitlisted ? 'border-amber-500/40' : 'border-emerald-500/40'
          }`}
        >
          <div
            className={`absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none ${
              isWaitlisted ? 'bg-amber-500/10' : 'bg-emerald-500/10'
            }`}
          />

          <h1 className="font-display font-black text-[26px] sm:text-[30px] leading-tight text-amber-400 tracking-wide mb-5 uppercase">
            SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
          </h1>

          {/* Status Badge */}
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto mb-4 shadow-lg animate-bounce-subtle ${
              isWaitlisted
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 shadow-amber-500/20'
                : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 shadow-emerald-500/20'
            }`}
          >
            {isWaitlisted ? <Clock className="w-8 h-8 stroke-[2.5]" /> : <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />}
          </div>

          <span
            className={`px-3 py-1 rounded-full border text-xs font-mono font-black uppercase tracking-wider ${
              isWaitlisted
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {isWaitlisted ? `Waiting List • Position #${waitlistNum || '?'}` : 'Confirmed List • Verified'}
          </span>

          <h2 className="font-display font-black text-3xl text-white mt-3">
            {isWaitlisted ? 'You are in the Waiting List' : 'You are into the Confirmed List!'}
          </h2>
          <p className="text-[20px] leading-relaxed text-slate-300 mt-2 max-w-2xl mx-auto">
            {isWaitlisted ? (
              <>
                <strong>{registeredPlayer.name}</strong> — You are in waiting list. If you get into confirmed list our team will contact you.{' '}
                <span className="text-amber-300 font-bold">
                  ({formatTournamentName(registeredPlayer.tournamentName || activeTournament?.name) || 'Tournament'} • Waitlist #{waitlistNum || '?'})
                </span>
              </>
            ) : (
              <>
                <strong>{registeredPlayer.name}</strong>, you are into the{' '}
                <strong className="text-emerald-300">Confirmed List</strong> for{' '}
                <strong className="text-amber-300">
                  {formatTournamentName(registeredPlayer.tournamentName || activeTournament?.name) || 'the tournament'}
                </strong>
                !
              </>
            )}
          </p>

          {/* Official Registration Pass */}
          <div className="mt-8 max-w-lg mx-auto p-6 rounded-2xl bg-slate-950/90 border border-slate-800 shadow-xl text-left relative overflow-hidden">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3.5">
                <img
                  src={registeredPlayer.avatarUrl}
                  alt={registeredPlayer.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-400/60 shadow-md"
                />
                <div>
                  <h3 className="font-display font-black text-xl text-white">
                    {registeredPlayer.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                      {registeredPlayer.role}
                    </span>
                    <span className="text-xs text-slate-400 font-bold">
                      {registeredPlayer.age} Years
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 text-xs">
              {registeredPlayer.tournamentName && (
                <div className="col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Tournament
                  </span>
                  <span className="font-bold text-emerald-300 text-xs">
                    {formatTournamentName(registeredPlayer.tournamentName)}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Contact Number (whatsapp number only)
                </span>
                <span className="font-mono font-bold text-white text-xs">
                  {registeredPlayer.contactNumber || 'On Record'}
                </span>
              </div>
              {registeredPlayer.alternateNumber && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    Alternate Number (whatsapp number only)
                  </span>
                  <span className="font-mono font-bold text-white text-xs">
                    {registeredPlayer.alternateNumber}
                  </span>
                </div>
              )}
              <div className={registeredPlayer.alternateNumber ? '' : 'col-span-2'}>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Village Name
                </span>
                <span className="font-semibold text-amber-300 text-xs">
                  {registeredPlayer.villageName || registeredPlayer.city || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Batting Style
                </span>
                <span className="font-semibold text-slate-300">
                  {registeredPlayer.stats.battingStyle || 'Right handed'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Bowling Style
                </span>
                <span className="font-semibold text-slate-300">
                  {registeredPlayer.stats.bowlingStyle || 'Right handed'}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Status: UPCOMING IN POOL</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <Radio className="w-3 h-3 animate-pulse" /> Live Synced
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={handleResetForm}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase tracking-wider transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Register Another Player</span>
            </button>

            {onNavigate && isEffectiveAdmin && (
              <button
                onClick={() => onNavigate('public')}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-purple-600/25"
              >
                <span>View in Stadium Live Tracker</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {onNavigate && isEffectiveAdmin && (
              <button
                onClick={() => onNavigate('admin')}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-amber-500/25"
              >
                <span>Auctioneer Desk</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // WAIT FOR INITIAL SNAPSHOT BEFORE SHOWING FORM SO CLOSED STATE NEVER FLASHES LATE
  if (!snapshot) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 animate-fade-in">
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 shadow-2xl text-center space-y-4">
          <h1 className="font-display font-black text-[26px] sm:text-[30px] leading-tight text-amber-400 tracking-wide uppercase">
            SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
          </h1>
          <div className="w-10 h-10 rounded-full border-2 border-amber-400 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-400 font-medium">
            Loading registration portal...
          </p>
        </div>
      </div>
    );
  }

  // REGISTRATION WILL OPEN SOON SCREEN
  if (!isRegistrationOpen) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 animate-fade-in space-y-6">
        <div className="rounded-3xl bg-slate-900 border border-amber-500/40 p-8 shadow-2xl relative overflow-hidden text-center">
          <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

          <h1 className="font-display font-black text-[26px] sm:text-[30px] leading-tight text-amber-400 tracking-wide mb-5 uppercase">
            SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
          </h1>

          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/20">
            <Clock className="w-8 h-8 stroke-[2.2]" />
          </div>

          <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-mono font-black uppercase tracking-wider">
            Registration Will Open Soon
          </span>

          <h2 className="font-display font-black text-2xl sm:text-3xl text-white mt-4">
            {activeTournament
              ? `${formatTournamentName(activeTournament.name).toUpperCase()} — REGISTRATION WILL OPEN SOON.`
              : 'REGISTRATION WILL OPEN SOON.'}
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mt-3 max-w-xl mx-auto leading-relaxed">
            Registration will open soon. Please check back shortly using this same link.
          </p>

          {isEffectiveAdmin && (
            <div className="mt-8 p-5 rounded-2xl bg-slate-950/90 border border-slate-800 text-left space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                    Admin Control
                  </span>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Turning registration back ON keeps your existing shareable link unchanged.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isTogglingReg}
                  onClick={async () => {
                    setIsTogglingReg(true);
                    await setRegistrationOpen(true);
                    setIsTogglingReg(false);
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/25 disabled:opacity-60 cursor-pointer"
                >
                  <Power className="w-4 h-4" />
                  <span>{isTogglingReg ? 'Turning ON...' : 'Turn Registration ON'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-emerald-300 truncate select-all">
                  {registrationUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-all shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`mx-auto px-4 lg:px-8 py-8 space-y-8 animate-fade-in ${isEffectiveAdmin ? 'max-w-7xl' : 'max-w-3xl'}`}>
      {/* Portal Header */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/30 shadow-2xl">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="font-display font-black text-[26px] sm:text-[30px] leading-tight text-amber-400 tracking-wide uppercase">
              SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
            </h2>
            <div className="flex items-center flex-wrap gap-2">
              <span
                className={`px-3 py-1 rounded-full border text-xs font-mono font-black uppercase tracking-wider flex items-center gap-1.5 ${
                  capacityStats.isFull
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : capacityStats.isWaitlistNext
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {capacityStats.isFull
                  ? 'Registration Full'
                  : capacityStats.isWaitlistNext
                  ? `Waiting List Open (#${capacityStats.nextWaitlistPosition})`
                  : 'Player Enrollment Open'}
              </span>
              {capacityStats.confirmedCap && (
                <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-xs font-mono font-bold">
                  Confirmed: {capacityStats.confirmedCount}/{capacityStats.confirmedCap}
                </span>
              )}
              {activeTournament?.category && (
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-mono font-black uppercase tracking-wider border ${
                    activeTournament.category === 'Female'
                      ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                      : activeTournament.category === 'Male'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  {activeTournament.category} Division
                </span>
              )}
            </div>
            <h1 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight">
              {activeTournament
                ? `${formatTournamentName(activeTournament.name).toUpperCase()} — REGISTRATION`
                : 'PLAYER AUCTION REGISTRATION'}
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              {activeTournament ? (
                <>
                  Official player entry form for <strong className="text-amber-300">{formatTournamentName(activeTournament.name)}</strong>.
                  Registered players are instantly synchronized to this tournament's auction pool.
                </>
              ) : (
                <>
                  Complete the player entry form to register into the tournament auction pool.
                  Registered players are instantly synchronized to the Admin Console and live franchise bidding terminals.
                </>
              )}
            </p>
          </div>

          {/* Tournament Minimum Base Price Floor Indicator - VISIBLE ONLY FOR ADMIN */}
          {isEffectiveAdmin && (
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-right min-w-[200px]">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Tournament Base Price
              </span>
              <span className="font-display font-black text-2xl text-amber-400 block mt-0.5">
                {formatCurrency(minBasePrice)}
              </span>
              <span className="text-[11px] text-slate-400">
                Assigned Base Price for Pool
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Shareable Registration Link Banner - VISIBLE ONLY FOR ADMIN */}
      {isEffectiveAdmin && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-emerald-500/30 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl backdrop-blur-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm text-white">
                  Share Unique Registration Link
                </span>
                {activeTournament && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                    {formatTournamentName(activeTournament.name)}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Send this tournament-specific link via WhatsApp, Email, or QR code so players register directly into this tournament.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 truncate max-w-xs select-all">
              {registrationUrl}
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shrink-0 shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer"
            >
              {copiedLink ? (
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
          </div>
        </div>
      )}

      {/* Waitlist / Capacity Notice Banner */}
      {capacityStats.isFull ? (
        <div className="p-6 rounded-3xl bg-slate-900 border border-rose-500/40 text-center space-y-2 shadow-xl">
          <h3 className="font-display font-black text-xl text-white">
            Registration Slots Are Currently Full
          </h3>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            All available slots for{' '}
            <strong className="text-amber-300">
              {activeTournament ? formatTournamentName(activeTournament.name) : 'this tournament'}
            </strong>{' '}
            have been filled. Please contact the organizer if a cancellation opens a spot.
          </p>
        </div>
      ) : capacityStats.isWaitlistNext ? (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs sm:text-sm flex items-start gap-2.5 shadow-lg">
          <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Waiting List Open:</strong> All {capacityStats.confirmedCap} confirmed slots are filled. Submitting now places you in the{' '}
            <strong className="text-amber-300">Waiting List (#{capacityStats.nextWaitlistPosition})</strong> — if you get into the confirmed list our team will contact you.
          </div>
        </div>
      ) : null}

      {/* Main Grid: Form & Admin Live Card Preview */}
      {!capacityStats.isFull && (
      <div className={isEffectiveAdmin ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 items-start' : 'w-full'}>
        {/* Form Container */}
        <div
          className={`${
            isEffectiveAdmin ? 'lg:col-span-7' : 'w-full'
          } bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6 backdrop-blur-md`}
        >
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {/* Tournament Selector / Locked Tournament Banner */}
            {tournaments.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isLockedToUrlTournament ? 'Registering For Tournament' : 'Select Tournament *'}</span>
                  </label>
                  {isLockedToUrlTournament && activeTournament?.category && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">
                      {activeTournament.category}
                    </span>
                  )}
                </div>

                {isLockedToUrlTournament && activeTournament ? (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700">
                    <span className="font-display font-bold text-sm text-white">
                      {formatTournamentName(activeTournament.name)}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase">
                      Unique Form
                    </span>
                  </div>
                ) : (
                  <select
                    value={activeTournament?.id || ''}
                    onChange={(e) => setSelectedTournamentId(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm font-bold focus:outline-none focus:border-amber-400"
                    required
                  >
                    {tournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTournamentName(t.name)} {t.category ? `(${t.category})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* 1. Personal & Contact Information */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <User className="w-4 h-4 text-amber-400" />
                <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white">
                  1. Player Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div className="sm:col-span-2">
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${errorField === 'name' ? 'text-rose-400' : 'text-slate-300'}`}>
                    Player Full Name (Enter in Capital letters) *
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    required
                    aria-invalid={errorField === 'name'}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value.toUpperCase());
                      clearFieldError('name');
                    }}
                    placeholder="FIRST MIDDLE LAST NAME"
                    className={getInputClassName('name', 'text-sm font-semibold uppercase')}
                  />
                  {errorField === 'name' && errorMsg && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </p>
                  )}
                </div>

                {/* Age */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5 ${errorField === 'age' ? 'text-rose-400' : 'text-slate-300'}`}>
                    <Calendar className={`w-3.5 h-3.5 ${errorField === 'age' ? 'text-rose-400' : 'text-amber-400'}`} />
                    <span>AGE (14 years &amp; above only) *</span>
                  </label>
                  <input
                    ref={ageInputRef}
                    type="number"
                    required
                    min={14}
                    max={95}
                    aria-invalid={errorField === 'age'}
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value === '' ? '' : Number(e.target.value));
                      clearFieldError('age');
                    }}
                    placeholder="AGE (14 years & above only)"
                    className={getInputClassName('age', 'font-mono text-sm font-bold placeholder:font-sans placeholder:font-normal placeholder:text-xs')}
                  />
                  {errorField === 'age' && errorMsg && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </p>
                  )}
                </div>

                {/* Contact Number */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5 ${errorField === 'contactNumber' ? 'text-rose-400' : 'text-slate-300'}`}>
                    <Phone className={`w-3.5 h-3.5 ${errorField === 'contactNumber' ? 'text-rose-400' : 'text-amber-400'}`} />
                    <span>Contact Number (whatsapp number only) *</span>
                  </label>
                  <input
                    ref={contactInputRef}
                    type="tel"
                    inputMode="numeric"
                    required
                    aria-invalid={errorField === 'contactNumber'}
                    value={contactNumber}
                    onChange={(e) => {
                      setContactNumber(e.target.value.replace(/\D/g, ''));
                      clearFieldError('contactNumber');
                    }}
                    placeholder="Enter 10-digit WhatsApp number"
                    className={getInputClassName('contactNumber', 'font-mono text-sm font-bold placeholder:font-sans placeholder:font-normal')}
                  />
                  {errorField === 'contactNumber' && errorMsg && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </p>
                  )}
                </div>

                {/* Alternate Number */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5 ${errorField === 'alternateNumber' ? 'text-rose-400' : 'text-slate-300'}`}>
                    <Phone className={`w-3.5 h-3.5 ${errorField === 'alternateNumber' ? 'text-rose-400' : 'text-slate-400'}`} />
                    <span>Alternate Number (whatsapp number only)</span>
                  </label>
                  <input
                    ref={alternateInputRef}
                    type="tel"
                    inputMode="numeric"
                    aria-invalid={errorField === 'alternateNumber'}
                    value={alternateNumber}
                    onChange={(e) => {
                      setAlternateNumber(e.target.value.replace(/\D/g, ''));
                      clearFieldError('alternateNumber');
                    }}
                    placeholder="Enter 10-digit WhatsApp alternate number"
                    className={getInputClassName('alternateNumber', 'font-mono text-sm font-bold placeholder:font-sans placeholder:font-normal')}
                  />
                  {errorField === 'alternateNumber' && errorMsg && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </p>
                  )}
                </div>

                {/* Village Name */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5 ${errorField === 'villageName' ? 'text-rose-400' : 'text-slate-300'}`}>
                    <MapPin className={`w-3.5 h-3.5 ${errorField === 'villageName' ? 'text-rose-400' : 'text-amber-400'}`} />
                    <span>Village Name *</span>
                  </label>
                  <input
                    ref={villageInputRef}
                    type="text"
                    required
                    aria-invalid={errorField === 'villageName'}
                    value={villageName}
                    onChange={(e) => {
                      setVillageName(e.target.value);
                      clearFieldError('villageName');
                    }}
                    placeholder="E.g. KODAY"
                    className={getInputClassName('villageName', 'text-sm font-semibold')}
                  />
                  {errorField === 'villageName' && errorMsg && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Photo Section */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Camera className="w-4 h-4 text-amber-400" />
                <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white">
                  2. Player Photo <span className="text-amber-300 font-normal normal-case text-xs">(Clear face photo should be added)</span>
                </h3>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Upload Photo *
                </label>

                <div className="flex items-center gap-3 flex-wrap">
                  {/* Local file upload button */}
                  <label className="cursor-pointer px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-2 shrink-0 transition-all">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span>{avatarUrl ? 'Change Photo' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                  </label>

                  {avatarUrl && (
                    <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <img
                        src={avatarUrl}
                        alt="Uploaded preview"
                        className="w-8 h-8 rounded-lg object-cover border border-emerald-400/50"
                      />
                      <span className="text-xs font-semibold text-emerald-300">
                        Photo uploaded
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Role & Playing Skills */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Flame className="w-4 h-4 text-amber-400" />
                <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white">
                  3. Playing Role
                </h3>
              </div>

              {/* Primary Role Selector (Big Cards) */}
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Select Playing Role * (Select only 1)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(
                    [
                      { role: 'Batter', desc: 'Top/Middle Order' },
                      { role: 'Bowler', desc: 'Pace/Spin Attack' },
                      { role: 'All-Rounder', desc: 'Dual Impact' },
                      { role: 'Wicketkeeper', desc: 'Keeper-Batter' },
                    ] as const
                  ).map((item) => {
                    const isSelected = role === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => setRole(item.role)}
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/10'
                            : 'bg-slate-800/60 border-slate-700 hover:border-slate-600 hover:bg-slate-800'
                        }`}
                      >
                        {renderRoleIcon(item.role)}
                        <div
                          className={`font-display font-black text-xs uppercase tracking-wider ${
                            isSelected ? 'text-amber-300' : 'text-white'
                          }`}
                        >
                          {item.role}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{item.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {/* Batting Style */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Batting Style
                  </label>
                  <select
                    value={battingStyle}
                    onChange={(e) => setBattingStyle(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                  >
                    <option value="Right handed">Right handed</option>
                    <option value="Left handed">Left handed</option>
                  </select>
                </div>

                {/* Bowling Style */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Bowling Style
                  </label>
                  <select
                    value={bowlingStyle}
                    onChange={(e) => setBowlingStyle(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                  >
                    <option value="Right handed">Right handed</option>
                    <option value="Left handed">Left handed</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Submission CTA */}
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={handleResetForm}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-bold transition-colors"
              >
                Reset Form
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 max-w-md py-3.5 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-black text-sm uppercase tracking-wider transition-all shadow-xl shadow-amber-500/25 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <span>Submitting...</span>
                ) : (
                  <>
                    <FileCheck2 className="w-5 h-5 fill-slate-950" />
                    <span>Submit</span>
                  </>
                )}
              </button>
            </div>

            {/* Error Banner Below Submit Button */}
            {errorMsg && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-rose-950/90 border-2 border-rose-500 text-rose-100 text-xs sm:text-sm flex items-start gap-2.5 shadow-lg shadow-rose-500/20"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-rose-300 uppercase tracking-wide">Error: </span>
                  <span>{errorMsg}</span>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Live Preview Card (5 cols) - VISIBLE ONLY FOR ADMIN */}
        {isEffectiveAdmin && (
          <div className="lg:col-span-5 sticky top-24 space-y-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs uppercase font-extrabold tracking-wider text-slate-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Live Auction Card Preview
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                Updates in Real-Time
              </span>
            </div>

            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl relative overflow-hidden backdrop-blur-xl">
              <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

              {/* Card Header */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-800 border-2 border-slate-700 flex items-center justify-center shrink-0 shadow-lg">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="Player Preview"
                        className="w-full h-full object-cover"
                        onError={() => setAvatarUrl('')}
                      />
                    ) : (
                      <User className="w-7 h-7 text-slate-500" />
                    )}
                  </div>

                  <div>
                    <h3 className="font-display font-black text-lg text-white">
                      {name || 'Player Name'}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                        {role}
                      </span>
                      <span className="text-xs text-slate-400 font-bold">
                        {age ? `${age} Yrs` : 'Age: --'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">
                    Status
                  </span>
                  <span className="text-[10px] font-bold text-emerald-400 uppercase font-mono">
                    Pending Reg
                  </span>
                </div>
              </div>

              {/* Card Key Metrics */}
              <div className="grid grid-cols-2 gap-3 py-4 border-b border-slate-800 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Base Price
                  </span>
                  <span className="font-mono font-black text-base text-amber-400">
                    {formatCurrency(minBasePrice)}
                  </span>
                  <span className="text-[9px] text-slate-500 block">Tournament Reserve</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Contact Number (whatsapp number only)
                  </span>
                  <span className="font-mono text-slate-300 text-xs truncate block font-bold">
                    {contactNumber || 'Contact on file'}
                  </span>
                </div>

                <div className="col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Village Name
                  </span>
                  <span className="text-amber-300 text-xs truncate block font-semibold">
                    {villageName || 'Not specified'}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Batting Style
                  </span>
                  <span className="text-slate-300 font-semibold">{battingStyle}</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Bowling Style
                  </span>
                  <span className="text-slate-300 font-semibold truncate block">
                    {bowlingStyle}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-2 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                <span className="truncate">{activeTournament ? formatTournamentName(activeTournament.name).toUpperCase() : 'PREMIER AUCTION • 2026 REGISTRY'}</span>
                <span className="text-emerald-400 flex items-center gap-1 font-bold shrink-0">
                  <Shield className="w-3 h-3" /> OFFICIAL ENTRY
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Validation Error Pop-Up Modal */}
      {showErrorPopup && errorMsg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reg-error-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border-2 border-rose-500/80 p-6 shadow-2xl shadow-rose-950/50 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="reg-error-title" className="font-display font-black text-lg text-white">
                    Please Check Form Details
                  </h3>
                  <p className="text-xs text-rose-300 font-semibold">
                    Registration could not be submitted
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowErrorPopup(false);
                  focusField(errorField);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close error pop-up"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-100 text-sm font-medium leading-relaxed">
              {errorMsg}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowErrorPopup(false);
                  focusField(errorField);
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-sm uppercase tracking-wider transition-all shadow-lg shadow-rose-500/25"
              >
                {errorField ? 'OK, Fix Field' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
