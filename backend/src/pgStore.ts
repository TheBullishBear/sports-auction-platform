import { Pool, PoolClient } from 'pg';
import { AuctionSession, BidLedgerEntry, Player, Team } from './types';
import { MatchFixture, Tournament } from './cricketTypes';

/**
 * PostgreSQL persistence layer driven by process.env.DATABASE_URL.
 * Falls back cleanly to local JSON files when DATABASE_URL is not configured.
 */
export class PgStore {
  private static instance: PgStore;
  private pool: Pool | null = null;
  private connected = false;
  private lastError: string | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private constructor() {}

  public static getInstance(): PgStore {
    if (!PgStore.instance) {
      PgStore.instance = new PgStore();
    }
    return PgStore.instance;
  }

  public isEnabled(): boolean {
    return this.connected && this.pool !== null;
  }

  public getStatus(): { configured: boolean; connected: boolean; lastError: string | null } {
    return {
      configured: Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim()),
      connected: this.connected,
      lastError: this.lastError,
    };
  }

  private resolveInitialSsl(databaseUrl: string): boolean | { rejectUnauthorized: false } {
    const lower = databaseUrl.toLowerCase();
    if (lower.includes('sslmode=disable') || lower.includes('localhost') || lower.includes('127.0.0.1')) {
      return false;
    }
    if (
      lower.includes('.render.com') ||
      lower.includes('supabase') ||
      lower.includes('neon.tech') ||
      lower.includes('sslmode=require')
    ) {
      return { rejectUnauthorized: false };
    }
    // Render internal hostnames (e.g. dpg-xxxx-a) often disable TLS; default false and auto-retry with SSL if required.
    return false;
  }

  private async tryConnectWithSsl(
    databaseUrl: string,
    ssl: boolean | { rejectUnauthorized: false }
  ): Promise<Pool> {
    const candidate = new Pool({
      connectionString: databaseUrl,
      ssl,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    candidate.on('error', (err) => {
      console.error('PostgreSQL pool background error:', err?.message || err);
    });
    try {
      const client = await candidate.connect();
      client.release();
      return candidate;
    } catch (err) {
      await candidate.end().catch(() => {});
      throw err;
    }
  }

  public async init(): Promise<boolean> {
    const rawUrl = process.env.DATABASE_URL?.trim();
    if (!rawUrl) {
      this.connected = false;
      this.lastError = null;
      return false;
    }

    const initialSsl = this.resolveInitialSsl(rawUrl);
    try {
      this.pool = await this.tryConnectWithSsl(rawUrl, initialSsl);
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      const shouldRetryOpposite =
        msg.toLowerCase().includes('ssl') || msg.toLowerCase().includes('tls');

      if (!shouldRetryOpposite) {
        this.lastError = msg;
        console.error('❌ Failed to connect to PostgreSQL:', msg);
        return false;
      }

      const oppositeSsl: boolean | { rejectUnauthorized: false } =
        initialSsl === false ? { rejectUnauthorized: false } : false;
      try {
        this.pool = await this.tryConnectWithSsl(rawUrl, oppositeSsl);
      } catch (retryErr: any) {
        this.lastError = String(retryErr?.message || retryErr || '');
        console.error('❌ Failed to connect to PostgreSQL (SSL retry):', this.lastError);
        return false;
      }
    }

    try {
      await this.ensureSchema();
      this.connected = true;
      this.lastError = null;
      console.log('🐘 PostgreSQL persistent storage connected & schema verified.');
      return true;
    } catch (schemaErr: any) {
      this.lastError = String(schemaErr?.message || schemaErr || '');
      console.error('❌ Failed to initialize PostgreSQL schema:', this.lastError);
      this.connected = false;
      return false;
    }
  }

  private async ensureSchema(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS auction_state (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS auction_teams (
        id TEXT PRIMARY KEY,
        sort_order INT NOT NULL DEFAULT 0,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS auction_players (
        id TEXT PRIMARY KEY,
        order_index INT NOT NULL DEFAULT 0,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS auction_ledger (
        id TEXT PRIMARY KEY,
        bid_sequence INT NOT NULL,
        timestamp BIGINT NOT NULL,
        data JSONB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cricket_tournaments (
        id TEXT PRIMARY KEY,
        created_at BIGINT NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS cricket_matches (
        id TEXT PRIMARY KEY,
        tournament_id TEXT NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
  }

  /**
   * Serializes writes so rapid consecutive state updates cannot land out of order.
   */
  public enqueueWrite(label: string, task: () => Promise<void>): void {
    if (!this.isEnabled()) return;
    this.writeQueue = this.writeQueue
      .then(() => task())
      .catch((err) => {
        console.error(`PostgreSQL write error [${label}]:`, err?.message || err);
      });
  }

  public async flushWrites(): Promise<void> {
    await this.writeQueue;
  }

  private async withTransaction(fn: (client: PoolClient) => Promise<void>): Promise<void> {
    if (!this.pool) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await fn(client);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async getMeta(key: string): Promise<string | null> {
    if (!this.pool) return null;
    const res = await this.pool.query('SELECT value FROM app_meta WHERE key = $1', [key]);
    return res.rows[0]?.value ?? null;
  }

  public async setMeta(key: string, value: string): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value]
    );
  }

  // ==================== AUCTION DATA LOAD & SYNC ====================

  public async loadAuctionData(): Promise<{
    session: AuctionSession | null;
    teams: Team[];
    players: Player[];
    ledger: BidLedgerEntry[];
    teamsInitialized: boolean;
    playersInitialized: boolean;
  }> {
    if (!this.pool) {
      return {
        session: null,
        teams: [],
        players: [],
        ledger: [],
        teamsInitialized: false,
        playersInitialized: false,
      };
    }

    const [sessionRes, teamsRes, playersRes, ledgerRes, teamsMeta, playersMeta] = await Promise.all([
      this.pool.query('SELECT data FROM auction_state WHERE id = $1', ['default']),
      this.pool.query('SELECT data FROM auction_teams ORDER BY sort_order ASC, id ASC'),
      this.pool.query('SELECT data FROM auction_players ORDER BY order_index ASC, id ASC'),
      this.pool.query('SELECT data FROM auction_ledger ORDER BY bid_sequence ASC, timestamp ASC'),
      this.getMeta('teams_initialized'),
      this.getMeta('players_initialized'),
    ]);

    return {
      session: (sessionRes.rows[0]?.data as AuctionSession) ?? null,
      teams: teamsRes.rows.map((r) => r.data as Team),
      players: playersRes.rows.map((r) => r.data as Player),
      ledger: ledgerRes.rows.map((r) => r.data as BidLedgerEntry),
      teamsInitialized: teamsMeta === 'true',
      playersInitialized: playersMeta === 'true',
    };
  }

  public async saveSessionNow(session: AuctionSession): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO auction_state (id, data, updated_at)
       VALUES ('default', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(session)]
    );
  }

  public syncSession(session: AuctionSession): void {
    this.enqueueWrite('syncSession', () => this.saveSessionNow(session));
  }

  public async syncTeamsNow(teams: Team[]): Promise<void> {
    await this.withTransaction(async (client) => {
      await client.query('DELETE FROM auction_teams');
      for (let i = 0; i < teams.length; i++) {
        await client.query(
          'INSERT INTO auction_teams (id, sort_order, data, updated_at) VALUES ($1, $2, $3::jsonb, NOW())',
          [teams[i].id, i, JSON.stringify(teams[i])]
        );
      }
      await client.query(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('teams_initialized', 'true', NOW())
         ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
      );
    });
  }

  public syncTeams(teams: Team[]): void {
    const snapshot = teams.map((t) => ({ ...t, playersAcquired: [...t.playersAcquired] }));
    this.enqueueWrite('syncTeams', () => this.syncTeamsNow(snapshot));
  }

  public async syncPlayersNow(players: Player[]): Promise<void> {
    await this.withTransaction(async (client) => {
      await client.query('DELETE FROM auction_players');
      for (const p of players) {
        await client.query(
          'INSERT INTO auction_players (id, order_index, data, updated_at) VALUES ($1, $2, $3::jsonb, NOW())',
          [p.id, p.orderIndex, JSON.stringify(p)]
        );
      }
      await client.query(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('players_initialized', 'true', NOW())
         ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
      );
    });
  }

  public syncPlayers(players: Player[]): void {
    const snapshot = players.map((p) => ({ ...p }));
    this.enqueueWrite('syncPlayers', () => this.syncPlayersNow(snapshot));
  }

  public upsertPlayer(player: Player): void {
    const copy = { ...player };
    this.enqueueWrite(`upsertPlayer:${copy.id}`, async () => {
      if (!this.pool) return;
      await this.pool.query(
        `INSERT INTO auction_players (id, order_index, data, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET order_index = EXCLUDED.order_index, data = EXCLUDED.data, updated_at = NOW()`,
        [copy.id, copy.orderIndex, JSON.stringify(copy)]
      );
      await this.setMeta('players_initialized', 'true');
    });
  }

  /**
   * Strictly writes a single player to PostgreSQL (with 1 automatic retry) and throws on failure
   * so registration never confirms a save that did not persist to the database.
   */
  public async upsertPlayerStrict(player: Player): Promise<void> {
    const copy = { ...player };
    const hasPgUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
    if (!this.isEnabled() && hasPgUrl) {
      await this.init();
    }
    if (!this.isEnabled() || !this.pool) {
      if (hasPgUrl) {
        throw new Error('PostgreSQL database is currently unavailable. Please retry in a moment.');
      }
      return; // Local JSON persistence mode
    }

    let taskErr: unknown = null;
    const run = this.writeQueue.then(async () => {
      const execUpsert = async () => {
        await this.pool!.query(
          `INSERT INTO auction_players (id, order_index, data, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET order_index = EXCLUDED.order_index, data = EXCLUDED.data, updated_at = NOW()`,
          [copy.id, copy.orderIndex, JSON.stringify(copy)]
        );
        await this.setMeta('players_initialized', 'true');
      };

      try {
        await execUpsert();
      } catch (firstErr: any) {
        console.warn(`PostgreSQL upsert retry for ${copy.id}:`, firstErr?.message || firstErr);
        await new Promise((resolve) => setTimeout(resolve, 250));
        try {
          await execUpsert();
        } catch (secondErr) {
          taskErr = secondErr;
          throw secondErr;
        }
      }
    });

    // Keep the shared write queue healthy even if this write fails
    this.writeQueue = run.catch((err) => {
      console.error(`PostgreSQL strict write error [upsertPlayer:${copy.id}]:`, err?.message || err);
    });

    await run;
    if (taskErr) throw taskErr;
  }

  public upsertPlayersBatch(players: Player[]): void {
    const snapshot = players.map((p) => ({ ...p }));
    this.enqueueWrite('upsertPlayersBatch', async () => {
      await this.withTransaction(async (client) => {
        for (const p of snapshot) {
          await client.query(
            `INSERT INTO auction_players (id, order_index, data, updated_at)
             VALUES ($1, $2, $3::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET order_index = EXCLUDED.order_index, data = EXCLUDED.data, updated_at = NOW()`,
            [p.id, p.orderIndex, JSON.stringify(p)]
          );
        }
        await client.query(
          `INSERT INTO app_meta (key, value, updated_at)
           VALUES ('players_initialized', 'true', NOW())
           ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
        );
      });
    });
  }

  public deletePlayerById(id: string, reindexedPlayers: Player[]): void {
    const snapshot = reindexedPlayers.map((p) => ({ ...p }));
    this.enqueueWrite(`deletePlayer:${id}`, async () => {
      await this.withTransaction(async (client) => {
        await client.query('DELETE FROM auction_players WHERE id = $1', [id]);
        for (const p of snapshot) {
          await client.query(
            `INSERT INTO auction_players (id, order_index, data, updated_at)
             VALUES ($1, $2, $3::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET order_index = EXCLUDED.order_index, data = EXCLUDED.data, updated_at = NOW()`,
            [p.id, p.orderIndex, JSON.stringify(p)]
          );
        }
        await client.query(
          `INSERT INTO app_meta (key, value, updated_at)
           VALUES ('players_initialized', 'true', NOW())
           ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
        );
      });
    });
  }

  public appendLedger(entry: BidLedgerEntry): void {
    const copy = { ...entry };
    this.enqueueWrite('appendLedger', async () => {
      if (!this.pool) return;
      await this.pool.query(
        `INSERT INTO auction_ledger (id, bid_sequence, timestamp, data)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [copy.id, copy.bidSequence, copy.timestamp, JSON.stringify(copy)]
      );
    });
  }

  public upsertLedgerEntry(entry: BidLedgerEntry): void {
    const copy = { ...entry };
    this.enqueueWrite(`upsertLedger:${copy.id}`, async () => {
      if (!this.pool) return;
      await this.pool.query(
        `INSERT INTO auction_ledger (id, bid_sequence, timestamp, data)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (id) DO UPDATE SET bid_sequence = EXCLUDED.bid_sequence, timestamp = EXCLUDED.timestamp, data = EXCLUDED.data`,
        [copy.id, copy.bidSequence, copy.timestamp, JSON.stringify(copy)]
      );
    });
  }

  public deleteLedgerEntriesByIds(ids: string[]): void {
    if (ids.length === 0) return;
    const copyIds = [...ids];
    this.enqueueWrite(`deleteLedger:${copyIds.join(',')}`, async () => {
      if (!this.pool) return;
      await this.pool.query('DELETE FROM auction_ledger WHERE id = ANY($1::text[])', [copyIds]);
    });
  }

  public clearLedger(): void {
    this.enqueueWrite('clearLedger', async () => {
      if (!this.pool) return;
      await this.pool.query('DELETE FROM auction_ledger');
    });
  }

  // ==================== CRICKET DATA LOAD & SYNC ====================

  public async loadCricketData(): Promise<{
    tournaments: Tournament[];
    matches: MatchFixture[];
    initialized: boolean;
  }> {
    if (!this.pool) {
      return { tournaments: [], matches: [], initialized: false };
    }

    const [tournamentsRes, matchesRes, meta] = await Promise.all([
      this.pool.query('SELECT data FROM cricket_tournaments ORDER BY created_at ASC, id ASC'),
      this.pool.query('SELECT data FROM cricket_matches ORDER BY id ASC'),
      this.getMeta('cricket_initialized'),
    ]);

    return {
      tournaments: tournamentsRes.rows.map((r) => r.data as Tournament),
      matches: matchesRes.rows.map((r) => r.data as MatchFixture),
      initialized: meta === 'true',
    };
  }

  public async syncCricketNow(tournaments: Tournament[], matches: MatchFixture[]): Promise<void> {
    await this.withTransaction(async (client) => {
      await client.query('DELETE FROM cricket_tournaments');
      for (const t of tournaments) {
        await client.query(
          'INSERT INTO cricket_tournaments (id, created_at, data, updated_at) VALUES ($1, $2, $3::jsonb, NOW())',
          [t.id, t.createdAt || 0, JSON.stringify(t)]
        );
      }

      await client.query('DELETE FROM cricket_matches');
      for (const m of matches) {
        await client.query(
          'INSERT INTO cricket_matches (id, tournament_id, data, updated_at) VALUES ($1, $2, $3::jsonb, NOW())',
          [m.id, m.tournamentId, JSON.stringify(m)]
        );
      }

      await client.query(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('cricket_initialized', 'true', NOW())
         ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
      );
    });
  }

  public syncCricket(tournaments: Tournament[], matches: MatchFixture[]): void {
    const tSnap = JSON.parse(JSON.stringify(tournaments)) as Tournament[];
    const mSnap = JSON.parse(JSON.stringify(matches)) as MatchFixture[];
    this.enqueueWrite('syncCricket', () => this.syncCricketNow(tSnap, mSnap));
  }
}
