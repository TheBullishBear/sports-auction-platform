import React from 'react';
import {
  Trophy,
  UserPlus,
  Radio,
  ShieldCheck,
  Clock,
  ArrowRight,
  Tv,
  Calendar,
} from 'lucide-react';
import { useAuction } from '../context/AuctionContext';
import { useCricket } from '../context/CricketContext';
import { ActiveView } from '../components/Navbar';
import { formatTournamentName } from '../utils/tournamentUtils';

interface PublicHomeProps {
  onSelectView: (view: ActiveView) => void;
}

export const PublicHome: React.FC<PublicHomeProps> = ({ onSelectView }) => {
  const { snapshot } = useAuction();
  const { tournaments } = useCricket();

  const isRegistrationOpen = snapshot?.session.isRegistrationOpen !== false;

  const openTournamentRegistration = (tournamentId: string) => {
    window.location.hash = `register?tournament=${encodeURIComponent(tournamentId)}`;
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-10 space-y-8 animate-fade-in">
      {/* Official Organization & Tournament Hero */}
      <div className="relative overflow-hidden rounded-3xl p-7 sm:p-10 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/30 shadow-2xl text-center">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold uppercase tracking-wider">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Official Cricket Tournament &amp; Auction Portal</span>
          </div>

          <h1 className="font-display font-black text-[26px] sm:text-[34px] leading-tight text-amber-400 tracking-wide uppercase">
            SHREE DOMBIVLI K.V.O. SEVA SAMAJ (YUVAPANKH)
          </h1>

          <h2 className="font-display font-black text-2xl sm:text-4xl text-white tracking-tight">
            RAJHANS CUP 2027
          </h2>

          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Welcome to the official community cricket portal for player enrollment, live match scoring, points tables, and tournament updates.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold uppercase border ${
                isRegistrationOpen
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {isRegistrationOpen ? (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Player Registration Open</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Registration Will Open Soon</span>
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Tournament Registration Links */}
      <div className="space-y-4">
        <h3 className="font-display font-extrabold text-sm uppercase tracking-wider text-slate-300 flex items-center gap-2 px-1">
          <UserPlus className="w-4 h-4 text-emerald-400" />
          <span>Tournament Player Registration</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tournaments.length > 0 ? (
            tournaments.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 p-6 shadow-xl flex flex-col justify-between gap-4 transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-slate-400 uppercase">
                      Season {t.season || '2027'}
                    </span>
                    {t.category && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase border ${
                          t.category === 'Female'
                            ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                            : t.category === 'Male'
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        }`}
                      >
                        {t.category} Division
                      </span>
                    )}
                  </div>
                  <h4 className="font-display font-black text-xl text-white">
                    {formatTournamentName(t.name)}
                  </h4>
                  <p className="text-xs text-slate-400">
                    Format: {t.format} • {t.totalOvers} Overs
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openTournamentRegistration(t.id)}
                  className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
                >
                  <span>{isRegistrationOpen ? 'Register for This Tournament' : 'View Registration Status'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <div className="md:col-span-2 rounded-2xl bg-slate-900/90 border border-slate-800 p-6 flex items-center justify-between gap-4">
              <div>
                <h4 className="font-display font-bold text-lg text-white">Player Registration Form</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Submit player profile details for the upcoming tournament auction pool.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectView('register')}
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-black text-xs uppercase tracking-wider transition-all shrink-0 cursor-pointer"
              >
                Open Registration
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Public Links & Organizer Access */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
        <button
          type="button"
          onClick={() => onSelectView('cricket-tournament')}
          className="p-4 rounded-2xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 text-left transition-all cursor-pointer space-y-1.5"
        >
          <Calendar className="w-5 h-5 text-amber-400" />
          <div className="font-display font-bold text-sm text-white">Points Table &amp; Fixtures</div>
          <div className="text-xs text-slate-400">Standings, schedules &amp; stats</div>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('cricket-match')}
          className="p-4 rounded-2xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 text-left transition-all cursor-pointer space-y-1.5"
        >
          <Radio className="w-5 h-5 text-rose-400" />
          <div className="font-display font-bold text-sm text-white">Live Match Center</div>
          <div className="text-xs text-slate-400">Ball-by-ball live scorecard</div>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('public')}
          className="p-4 rounded-2xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 text-left transition-all cursor-pointer space-y-1.5"
        >
          <Tv className="w-5 h-5 text-purple-400" />
          <div className="font-display font-bold text-sm text-white">Auction Stadium</div>
          <div className="text-xs text-slate-400">Public live bidding display</div>
        </button>

        <a
          href="#admin"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('admin');
          }}
          className="p-4 rounded-2xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 text-left transition-all cursor-pointer space-y-1.5 block"
        >
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <div className="font-display font-bold text-sm text-white">Organizer Login</div>
          <div className="text-xs text-slate-400">Admin &amp; auctioneer console</div>
        </a>
      </div>
    </div>
  );
};
