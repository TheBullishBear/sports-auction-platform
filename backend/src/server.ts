import express, { Request, Response } from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { AuctionStateMachine } from './stateMachine';
import { DatabaseManager } from './db';
import { CricketDatabaseManager } from './cricketDb';
import { PgStore } from './pgStore';
import { AccessManager } from './accessManager';

const app = express();
const server = http.createServer(app);

// Standard security headers for browser & Safe Browsing trust
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Enable CORS for frontend Vite dev server or standalone clients
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  })
);
app.use(express.json({ limit: '15mb' }));

// Serve frontend static production build if available
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
app.use(express.static(frontendDist));

// Initialize State Machine and DBs
const pgStore = PgStore.getInstance();
const stateMachine = new AuctionStateMachine();
const db = DatabaseManager.getInstance();
const cricketDb = CricketDatabaseManager.getInstance();
const accessManager = AccessManager.getInstance();

// Duplex WebSocket Engine with high-performance configuration
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 15 * 1024 * 1024, // 15 MB to support snapshots with player photos
  pingInterval: 10000,
  pingTimeout: 5000,
  transports: ['websocket', 'polling'],
});

// Hook up state machine broadcasts to all connected clients
stateMachine.subscribe(
  (snapshot) => {
    io.emit('auction:state_update', snapshot);
  },
  (bid, snapshot) => {
    io.emit('bid:accepted', { bid, snapshot });
  },
  (phase, message) => {
    io.emit('hammer:tick', { phase, message, timestamp: Date.now() });
  },
  (delta) => {
    io.emit('bid:delta', delta);
  }
);

// REST Diagnostic & Status APIs
app.get('/api/health', (_req: Request, res: Response) => {
  const pgStatus = pgStore.getStatus();
  res.json({
    ok: true,
    storage: pgStore.isEnabled() ? 'postgresql' : 'json-files',
    postgres: pgStatus,
    playersCount: db.getAllPlayers().length,
    teamsCount: db.getAllTeams().length,
  });
});

app.post('/api/admin/verify', (req: Request, res: Response) => {
  const { passcode, email, password } = req.body || {};
  const result = accessManager.verifyCredentials({ passcode, email, password });

  if (result.success) {
    return res.json({
      success: true,
      role: result.session.role,
      authType: result.session.authType,
      email: result.session.email,
      name: result.session.name,
      token: result.session.token,
    });
  }
  return res.status(401).json({
    success: false,
    message: result.message,
  });
});

app.get('/api/admin/session', (req: Request, res: Response) => {
  const token = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
  const sessionInfo = accessManager.verifyToken(token);
  if (!sessionInfo) {
    return res.status(401).json({ valid: false });
  }
  return res.json({ valid: true, ...sessionInfo });
});

const requireMasterAdmin = (req: Request, res: Response): boolean => {
  const token = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
  const verified = accessManager.verifyToken(token);
  if (verified && verified.role === 'MASTER_ADMIN') {
    return true;
  }
  if (accessManager.isMasterPasscodeValid(req.body?.masterPasscode)) {
    return true;
  }
  res.status(403).json({
    success: false,
    message: 'Master Admin access is required to manage organizer email accounts.',
  });
  return false;
};

app.get('/api/admin/accounts', (req: Request, res: Response) => {
  if (!requireMasterAdmin(req, res)) return;
  res.json({ success: true, accounts: accessManager.listAccounts() });
});

app.post('/api/admin/accounts', async (req: Request, res: Response) => {
  if (!requireMasterAdmin(req, res)) return;
  const { email, password, role, name, isActive } = req.body || {};
  const result = accessManager.upsertAccount({ email, password, role, name, isActive });
  if (!result.success) {
    return res.status(400).json(result);
  }
  await pgStore.flushWrites();
  res.json({ ...result, accounts: accessManager.listAccounts() });
});

app.patch('/api/admin/accounts/:id', async (req: Request, res: Response) => {
  if (!requireMasterAdmin(req, res)) return;
  const { name, role, password, isActive } = req.body || {};
  const result = accessManager.updateAccount(req.params.id, { name, role, password, isActive });
  if (!result.success) {
    return res.status(400).json(result);
  }
  await pgStore.flushWrites();
  res.json({ ...result, accounts: accessManager.listAccounts() });
});

app.delete('/api/admin/accounts/:id', async (req: Request, res: Response) => {
  if (!requireMasterAdmin(req, res)) return;
  const result = accessManager.deleteAccount(req.params.id);
  if (!result.success) {
    return res.status(404).json(result);
  }
  await pgStore.flushWrites();
  res.json({ ...result, accounts: accessManager.listAccounts() });
});

app.get('/api/snapshot', (_req: Request, res: Response) => {
  res.json(stateMachine.getSnapshot());
});

app.get('/api/teams', (_req: Request, res: Response) => {
  res.json(db.getAllTeams().map((t) => stateMachine.toLightweightTeam(t)));
});

app.get('/api/teams/:id/logo', (req: Request, res: Response) => {
  const team = db.getTeam(req.params.id);
  if (!team || !team.logo) {
    return res.status(404).send('Logo not found');
  }
  if (team.logo.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(team.logo);
    if (match) {
      res.setHeader('Content-Type', match[1]);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(Buffer.from(match[2], 'base64'));
    }
  }
  return res.redirect(team.logo);
});

app.get('/api/players', (req: Request, res: Response) => {
  const tournamentId = typeof req.query.tournamentId === 'string' ? req.query.tournamentId.trim() : '';
  const includeFull = req.query.full === 'true';
  const all = db.getAllPlayers();
  const filtered = tournamentId ? all.filter((p) => p.tournamentId === tournamentId) : all;
  res.json(includeFull ? filtered : filtered.map((p) => stateMachine.toLightweightPlayer(p)));
});

app.get('/api/players/:id/avatar', (req: Request, res: Response) => {
  const player = db.getPlayer(req.params.id);
  if (!player || !player.avatarUrl) {
    return res.status(404).send('Avatar not found');
  }
  if (player.avatarUrl.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(player.avatarUrl);
    if (match) {
      res.setHeader('Content-Type', match[1]);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(Buffer.from(match[2], 'base64'));
    }
  }
  return res.redirect(player.avatarUrl);
});

app.get('/api/ledger', (_req: Request, res: Response) => {
  res.json(db.getLedger());
});

app.post('/api/reset', (_req: Request, res: Response) => {
  stateMachine.resetAuction();
  res.json({ success: true, message: 'Auction reset to initial state' });
});

app.post('/api/teams', async (req: Request, res: Response) => {
  const result = stateMachine.addNewTeam(req.body);
  await pgStore.flushWrites();
  res.json(result);
});

app.put('/api/teams/:id', async (req: Request, res: Response) => {
  const result = stateMachine.updateTeamDetails(req.params.id, req.body);
  await pgStore.flushWrites();
  res.json(result);
});

app.delete('/api/teams/:id', async (req: Request, res: Response) => {
  const result = stateMachine.deleteTeam(req.params.id);
  await pgStore.flushWrites();
  res.json(result);
});

app.put('/api/players/:id', async (req: Request, res: Response) => {
  const result = stateMachine.updatePlayerDetails(req.params.id, req.body);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/players', async (req: Request, res: Response) => {
  const result = await stateMachine.addNewPlayer(req.body);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/players/import-csv', async (req: Request, res: Response) => {
  const result = stateMachine.importPlayersBatch(req.body?.players || []);
  await pgStore.flushWrites();
  res.json(result);
});

app.delete('/api/players/:id', async (req: Request, res: Response) => {
  const result = stateMachine.deletePlayer(req.params.id);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/players/:id/promote', async (req: Request, res: Response) => {
  const result = stateMachine.promotePlayer(req.params.id);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/players/:id/requeue', async (req: Request, res: Response) => {
  const result = stateMachine.requeuePlayer(req.params.id);
  await pgStore.flushWrites();
  res.json(result);
});

app.put('/api/players/:id/sale', async (req: Request, res: Response) => {
  const result = stateMachine.updatePlayerSale(req.params.id, req.body || {});
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/players/:id/assign-team', async (req: Request, res: Response) => {
  const result = stateMachine.assignPlayerToTeam(req.params.id, req.body || {});
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/auction/undo-bid', async (_req: Request, res: Response) => {
  const result = await stateMachine.undoLastBid();
  await pgStore.flushWrites();
  res.json(result);
});

app.put('/api/auction/current-bid', async (req: Request, res: Response) => {
  const result = await stateMachine.editCurrentBid(req.body || {});
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/auction/active-tournament', async (req: Request, res: Response) => {
  const result = stateMachine.setActiveTournament(req.body?.tournamentId || '');
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/auction/reset-sales', async (req: Request, res: Response) => {
  const result = stateMachine.resetAuctionSalesOnly(req.body?.tournamentId);
  await pgStore.flushWrites();
  res.json(result);
});

app.delete('/api/players', async (_req: Request, res: Response) => {
  const result = stateMachine.clearAllPlayers();
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/settings/min-base-price', async (req: Request, res: Response) => {
  const { amount, applyToAll, tournamentId } = req.body;
  const result = stateMachine.setCommonMinBasePrice(Number(amount), applyToAll !== false, tournamentId);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/settings/max-purse', async (req: Request, res: Response) => {
  const { amount, applyToAll, tournamentId } = req.body;
  const result = stateMachine.setMaxPursePerTeam(Number(amount), applyToAll !== false, tournamentId);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/settings/total-players', async (req: Request, res: Response) => {
  const { slots, applyToAll, tournamentId } = req.body;
  const result = stateMachine.setTotalPlayersPerTeam(Number(slots), applyToAll !== false, tournamentId);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/settings/increment-slabs', async (req: Request, res: Response) => {
  const { slabs, tournamentId } = req.body || {};
  const result = stateMachine.setIncrementSlabs(slabs, tournamentId);
  await pgStore.flushWrites();
  res.json(result);
});

app.post('/api/settings/registration', async (req: Request, res: Response) => {
  const isOpen = req.body?.isOpen !== false;
  const result = stateMachine.setRegistrationOpen(isOpen);
  await pgStore.flushWrites();
  res.json(result);
});

// ==================== CRICKET TOURNAMENT & SCORING REST APIS ====================
app.get('/api/cricket/tournaments', (_req: Request, res: Response) => {
  res.json(cricketDb.getAllTournaments());
});

app.get('/api/cricket/tournaments/:id', (req: Request, res: Response) => {
  const t = cricketDb.getTournament(req.params.id);
  if (!t) return res.status(404).json({ error: 'Tournament not found' });
  res.json(t);
});

app.post('/api/cricket/tournaments', async (req: Request, res: Response) => {
  const t = cricketDb.createTournament(req.body);
  await db.ensureTournamentTeamsAndConfigs(cricketDb.getAllTournaments().map((tr) => tr.id));
  await pgStore.flushWrites();
  io.emit('tournaments:update');
  io.emit('auction:state_update', stateMachine.getSnapshot());
  res.json(t);
});

app.put('/api/cricket/tournaments/:id/limits', async (req: Request, res: Response) => {
  const updated = cricketDb.updateTournamentLimits(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Tournament not found' });
  }
  const promoted = stateMachine.syncTournamentLimits(updated.id);
  await pgStore.flushWrites();
  io.emit('tournaments:update');
  res.json({ success: true, tournament: updated, promotedCount: promoted.length });
});

app.delete('/api/cricket/tournaments/:id', async (req: Request, res: Response) => {
  const deleted = cricketDb.deleteTournament(req.params.id);
  await pgStore.flushWrites();
  if (deleted) {
    io.emit('tournaments:update');
  }
  res.json({ success: deleted });
});

app.get('/api/cricket/tournaments/:id/standings', (req: Request, res: Response) => {
  const standings = cricketDb.getTournamentStandings(req.params.id);
  res.json(standings);
});

app.get('/api/cricket/matches/:id', (req: Request, res: Response) => {
  const m = cricketDb.getMatch(req.params.id);
  if (!m) return res.status(404).json({ error: 'Match not found' });
  res.json(m);
});

app.post('/api/cricket/matches/:id/toss', (req: Request, res: Response) => {
  const { winnerTeamId, decision } = req.body;
  const match = cricketDb.updateToss(req.params.id, winnerTeamId, decision);
  if (match) {
    io.to(`match:${match.id}`).emit('match:update', match);
    io.emit('tournaments:update');
  }
  res.json({ success: !!match, match });
});

app.post('/api/cricket/matches/:id/start-innings', (req: Request, res: Response) => {
  const { inningsNumber, strikerId, nonStrikerId, bowlerId } = req.body;
  const match = cricketDb.startInnings(req.params.id, inningsNumber, strikerId, nonStrikerId, bowlerId);
  if (match) {
    io.to(`match:${match.id}`).emit('match:update', match);
    io.emit('tournaments:update');
  }
  res.json({ success: !!match, match });
});

app.post('/api/cricket/matches/:id/ball', (req: Request, res: Response) => {
  const result = cricketDb.recordBall(req.params.id, req.body);
  if (result) {
    io.to(`match:${result.match.id}`).emit('match:update', result.match);
    io.to(`match:${result.match.id}`).emit('match:new_ball', result.newBall);
    io.emit('tournaments:update');
  }
  res.json({ success: !!result, match: result?.match });
});

app.post('/api/cricket/matches/:id/undo', (req: Request, res: Response) => {
  const match = cricketDb.undoLastBall(req.params.id);
  if (match) {
    io.to(`match:${match.id}`).emit('match:update', match);
    io.emit('tournaments:update');
  }
  res.json({ success: !!match, match });
});

app.post('/api/cricket/matches/:id/edit-ball', (req: Request, res: Response) => {
  const { ballId, updatedBall } = req.body;
  const match = cricketDb.editBall(req.params.id, ballId, updatedBall);
  if (match) {
    io.to(`match:${match.id}`).emit('match:update', match);
    io.emit('tournaments:update');
  }
  res.json({ success: !!match, match });
});

// SPA fallback for HTML5 routing
app.get('*', (_req: Request, res: Response) => {
  const indexPath = path.join(frontendDist, 'index.html');
  res.sendFile(indexPath, (err) => {
    if (err) {
      res.send(`
        <html>
          <head><title>Sports Auction Platform Backend</title></head>
          <body style="font-family: system-ui; padding: 40px; background: #0b0f19; color: #f1f5f9;">
            <h1>Real-Time Sports Auction Platform Backend</h1>
            <p>API Server is running on port 4000. WebSocket endpoint ready.</p>
            <p>Frontend UI runs concurrently or via Vite build.</p>
          </body>
        </html>
      `);
    }
  });
});

// WebSocket Connection & Real-Time Event Handlers
io.on('connection', (socket: Socket) => {
  // Send immediate state snapshot on connection
  socket.emit('auction:state_update', stateMachine.getSnapshot());

  // Franchise One-Click Bid handler (Sub-50ms Critical Path)
  socket.on(
    'franchise:place_bid',
    async (
      data: { playerId: string; teamId: string; bidAmount: number },
      callback?: (res: any) => void
    ) => {
      const clientReceivedAt = Date.now();
      const { playerId, teamId, bidAmount } = data;

      try {
        const result = await stateMachine.placeBid(playerId, teamId, bidAmount);
        const processingTime = Date.now() - clientReceivedAt;

        if (callback) {
          callback({
            ...result,
            latencyMs: processingTime,
          });
        }
      } catch (err: any) {
        if (callback) {
          callback({
            success: false,
            reason: err?.message || 'Server error processing bid',
          });
        }
      }
    }
  );

  // Auctioneer Desk Controls
  socket.on(
    'auctioneer:select_player',
    (data: { playerId: string }, callback?: (res: any) => void) => {
      const res = stateMachine.selectPlayer(data.playerId);
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:start_bidding',
    (data: { timerSeconds?: number }, callback?: (res: any) => void) => {
      const duration = data?.timerSeconds || 20;
      const res = stateMachine.startBidding(duration);
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:undo_bid',
    async (_data: any, callback?: (res: any) => void) => {
      const res = await stateMachine.undoLastBid();
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:edit_bid',
    async (data: { bidAmount?: number; teamId?: string }, callback?: (res: any) => void) => {
      const res = await stateMachine.editCurrentBid(data || {});
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:hammer_strike',
    async (
      data: { action: 'GOING_1' | 'GOING_2' | 'SOLD' | 'UNSOLD' },
      callback?: (res: any) => void
    ) => {
      const res = await stateMachine.hammerStrike(data.action);
      if (callback) callback(res);
    }
  );

  socket.on('auctioneer:toggle_pause', (_data, callback?: (res: any) => void) => {
    const res = stateMachine.togglePause();
    if (callback) callback(res);
  });

  socket.on('auctioneer:reset', (_data, callback?: (res: any) => void) => {
    const res = stateMachine.resetAuction();
    if (callback) callback(res);
  });

  socket.on(
    'auctioneer:update_team',
    (
      data: { teamId: string; name?: string; code?: string; logo?: string; totalPurse?: number; maxSlots?: number },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.updateTeamDetails(data.teamId, data);
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:add_team',
    (
      data: {
        name: string;
        code?: string;
        logo?: string;
        primaryColor?: string;
        secondaryColor?: string;
        totalPurse?: number;
        maxSlots?: number;
        tournamentId?: string;
      },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.addNewTeam(data);
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:delete_team',
    (data: { teamId: string }, callback?: (res: any) => void) => {
      const res = stateMachine.deleteTeam(data.teamId);
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:update_player',
    async (
      data: {
        playerId: string;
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
      },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.updatePlayerDetails(data.playerId, data);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:add_player',
    async (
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
      },
      callback?: (res: any) => void
    ) => {
      const res = await stateMachine.addNewPlayer(data);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:delete_player',
    async (data: { playerId: string }, callback?: (res: any) => void) => {
      const res = stateMachine.deletePlayer(data.playerId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:promote_player',
    async (data: { playerId: string }, callback?: (res: any) => void) => {
      const res = stateMachine.promotePlayer(data.playerId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on('auctioneer:clear_players', async (_data, callback?: (res: any) => void) => {
    const res = stateMachine.clearAllPlayers();
    await pgStore.flushWrites();
    if (callback) callback(res);
  });

  socket.on(
    'auctioneer:set_min_base_price',
    async (
      data: { amount: number; applyToAll?: boolean; tournamentId?: string },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.setCommonMinBasePrice(data.amount, data.applyToAll !== false, data.tournamentId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:set_max_purse',
    async (
      data: { amount: number; applyToAll?: boolean; tournamentId?: string },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.setMaxPursePerTeam(data.amount, data.applyToAll !== false, data.tournamentId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:set_total_players',
    async (
      data: { slots: number; applyToAll?: boolean; tournamentId?: string },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.setTotalPlayersPerTeam(data.slots, data.applyToAll !== false, data.tournamentId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:set_increment_slabs',
    async (
      data: { slabs: any[]; tournamentId?: string },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.setIncrementSlabs(data?.slabs, data?.tournamentId);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  socket.on(
    'auctioneer:set_registration_open',
    async (
      data: { isOpen: boolean },
      callback?: (res: any) => void
    ) => {
      const res = stateMachine.setRegistrationOpen(data?.isOpen !== false);
      await pgStore.flushWrites();
      if (callback) callback(res);
    }
  );

  // ==================== CRICKET REAL-TIME SOCKET.IO EVENTS ====================
  socket.on('match:join', ({ matchId }: { matchId: string }) => {
    socket.join(`match:${matchId}`);
    const match = cricketDb.getMatch(matchId);
    if (match) {
      socket.emit('match:update', match);
    }
  });

  socket.on('match:leave', ({ matchId }: { matchId: string }) => {
    socket.leave(`match:${matchId}`);
  });

  socket.on(
    'scorer:record_ball',
    (data: { matchId: string; ball: any }, callback?: (res: any) => void) => {
      const result = cricketDb.recordBall(data.matchId, data.ball);
      if (result) {
        io.to(`match:${result.match.id}`).emit('match:update', result.match);
        io.to(`match:${result.match.id}`).emit('match:new_ball', result.newBall);
        io.emit('tournaments:update');
        if (callback) callback({ success: true, match: result.match });
      } else {
        if (callback) callback({ success: false, error: 'Failed to record ball' });
      }
    }
  );

  socket.on(
    'scorer:undo_ball',
    (data: { matchId: string }, callback?: (res: any) => void) => {
      const match = cricketDb.undoLastBall(data.matchId);
      if (match) {
        io.to(`match:${match.id}`).emit('match:update', match);
        io.emit('tournaments:update');
        if (callback) callback({ success: true, match });
      } else {
        if (callback) callback({ success: false, error: 'Failed to undo ball' });
      }
    }
  );

  socket.on(
    'scorer:edit_ball',
    (data: { matchId: string; ballId: string; updatedBall: any }, callback?: (res: any) => void) => {
      const match = cricketDb.editBall(data.matchId, data.ballId, data.updatedBall);
      if (match) {
        io.to(`match:${match.id}`).emit('match:update', match);
        io.emit('tournaments:update');
        if (callback) callback({ success: true, match });
      } else {
        if (callback) callback({ success: false, error: 'Failed to edit ball' });
      }
    }
  );

  socket.on(
    'scorer:toss',
    (data: { matchId: string; winnerTeamId: string; decision: any }, callback?: (res: any) => void) => {
      const match = cricketDb.updateToss(data.matchId, data.winnerTeamId, data.decision);
      if (match) {
        io.to(`match:${match.id}`).emit('match:update', match);
        io.emit('tournaments:update');
        if (callback) callback({ success: true, match });
      } else {
        if (callback) callback({ success: false });
      }
    }
  );
});

// SPA Client-side route fallback (ensures direct URL routes like /register, /stadium, /franchise work)
app.get('*', (req: Request, res: Response) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  res.sendFile(path.join(frontendDist, 'index.html'));
});

const PORT = Number(process.env.PORT) || 4000;

async function bootstrap() {
  try {
    const pgReady = await pgStore.init();
    if (pgReady) {
      await db.initPostgres();
      await cricketDb.initPostgres();
      await accessManager.initPostgres();
    } else if (process.env.DATABASE_URL) {
      console.warn('⚠️ DATABASE_URL is set, but PostgreSQL failed to connect. Using local JSON fallback.');
    } else {
      console.log('📁 No DATABASE_URL set — using local JSON file persistence (backend/data/).');
    }
    await db.ensureTournamentTeamsAndConfigs(cricketDb.getAllTournaments().map((t) => t.id));
  } catch (err: any) {
    console.error('⚠️ PostgreSQL hydration error (continuing with local JSON fallback):', err?.message || err);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`=====================================================`);
    console.log(`🏏 Real-Time Sports Auction Platform Backend Online`);
    console.log(`🚀 Port: ${PORT}`);
    console.log(`💾 Storage Mode: ${pgStore.isEnabled() ? 'PostgreSQL (Persistent)' : 'Local JSON Files'}`);
    console.log(`⚡ WebSocket Duplex Engine: Active`);
    console.log(`🔒 ACID Transaction & Mutex Lock Engine: Initialized`);
    console.log(`=====================================================`);
  });
}

const shutdown = async () => {
  await pgStore.flushWrites();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
