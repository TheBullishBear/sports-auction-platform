import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PgStore } from './pgStore';
import { AccessAccount, AccessRole, PublicAccessAccount } from './types';

export interface VerifiedSessionInfo {
  role: AccessRole;
  authType: 'passcode' | 'email';
  email: string | null;
  name: string;
  token: string;
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const META_KEY = 'access_accounts';

export class AccessManager {
  private static instance: AccessManager;
  private accounts: Map<string, AccessAccount> = new Map();
  private accountsFilePath: string;
  private pgStore = PgStore.getInstance();

  private constructor() {
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.accountsFilePath = path.join(dataDir, 'access_accounts.json');
    this.loadFromDisk();
    this.seedFromEnvIfNeeded();
  }

  public static getInstance(): AccessManager {
    if (!AccessManager.instance) {
      AccessManager.instance = new AccessManager();
    }
    return AccessManager.instance;
  }

  private getExpectedMasterPasscode(): string {
    return (process.env.ADMIN_PASSCODE || 'AUCTIONEER2026').trim();
  }

  private getTokenSecret(): string {
    const base = (process.env.AUTH_SECRET || process.env.ADMIN_PASSCODE || 'AUCTIONEER2026').trim();
    return crypto.createHash('sha256').update(`sports-auction-auth-v1:${base}`).digest('hex');
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  private sanitize(account: AccessAccount): PublicAccessAccount {
    return {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      isActive: account.isActive,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(this.accountsFilePath)) {
        const raw = fs.readFileSync(this.accountsFilePath, 'utf8').trim();
        if (raw) {
          const parsed = JSON.parse(raw) as AccessAccount[];
          if (Array.isArray(parsed)) {
            this.accounts.clear();
            for (const acc of parsed) {
              if (acc?.id && acc?.email && acc?.passwordHash) {
                this.accounts.set(acc.id, {
                  ...acc,
                  email: this.normalizeEmail(acc.email),
                });
              }
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to load access_accounts.json:', err);
    }
  }

  private persistAccounts(): void {
    const all = Array.from(this.accounts.values());
    try {
      fs.writeFileSync(this.accountsFilePath, JSON.stringify(all, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to write access_accounts.json:', err);
    }

    if (this.pgStore.isEnabled()) {
      const payload = JSON.stringify(all);
      this.pgStore.enqueueWrite('syncAccessAccounts', async () => {
        await this.pgStore.setMeta(META_KEY, payload);
      });
    }
  }

  private seedFromEnvIfNeeded(): boolean {
    let changed = false;
    const seeds: Array<{ email?: string; password?: string; role: AccessRole; name: string }> = [
      {
        email: process.env.MASTER_ADMIN_EMAIL,
        password: process.env.MASTER_ADMIN_PASSWORD,
        role: 'MASTER_ADMIN',
        name: 'Master Admin',
      },
      {
        email: process.env.MANAGER_EMAIL,
        password: process.env.MANAGER_PASSWORD,
        role: 'MANAGER',
        name: 'Tournament Manager',
      },
    ];

    for (const s of seeds) {
      const email = s.email ? this.normalizeEmail(s.email) : '';
      const pass = s.password ? s.password.trim() : '';
      if (!email || !pass || !this.isValidEmail(email)) continue;
      const exists = Array.from(this.accounts.values()).some((a) => a.email === email);
      if (!exists) {
        const now = Date.now();
        const id = `acc-${now}-${crypto.randomBytes(3).toString('hex')}`;
        this.accounts.set(id, {
          id,
          email,
          name: s.name,
          role: s.role,
          passwordHash: this.hashPassword(pass),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        });
        changed = true;
      }
    }

    if (changed) {
      this.persistAccounts();
    }
    return changed;
  }

  public async initPostgres(): Promise<void> {
    if (!this.pgStore.isEnabled()) return;
    try {
      const raw = await this.pgStore.getMeta(META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AccessAccount[];
        if (Array.isArray(parsed)) {
          this.accounts.clear();
          for (const acc of parsed) {
            if (acc?.id && acc?.email && acc?.passwordHash) {
              this.accounts.set(acc.id, {
                ...acc,
                email: this.normalizeEmail(acc.email),
              });
            }
          }
          try {
            fs.writeFileSync(this.accountsFilePath, JSON.stringify(Array.from(this.accounts.values()), null, 2), 'utf8');
          } catch {
            // Best-effort mirror
          }
        }
      } else if (this.accounts.size > 0) {
        await this.pgStore.setMeta(META_KEY, JSON.stringify(Array.from(this.accounts.values())));
      }
    } catch (err) {
      console.error('Failed to hydrate access accounts from PostgreSQL:', err);
    }

    this.seedFromEnvIfNeeded();
  }

  public createToken(payload: {
    role: AccessRole;
    authType: 'passcode' | 'email';
    email: string | null;
    name: string;
  }): string {
    const body = {
      ...payload,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.getTokenSecret()).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  public verifyToken(token: string | undefined): {
    role: AccessRole;
    authType: 'passcode' | 'email';
    email: string | null;
    name: string;
  } | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.trim().split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto.createHmac('sha256', this.getTokenSecret()).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
        return null;
      }
      if (parsed.role !== 'MASTER_ADMIN' && parsed.role !== 'MANAGER') {
        return null;
      }
      // If email-based token, ensure account still exists and remains active with current role
      if (parsed.authType === 'email' && parsed.email) {
        const email = this.normalizeEmail(parsed.email);
        const acc = Array.from(this.accounts.values()).find((a) => a.email === email);
        if (!acc || !acc.isActive) return null;
        return {
          role: acc.role,
          authType: 'email',
          email: acc.email,
          name: acc.name || acc.email,
        };
      }
      return {
        role: parsed.role,
        authType: parsed.authType === 'email' ? 'email' : 'passcode',
        email: parsed.email || null,
        name: parsed.name || 'Master Admin',
      };
    } catch {
      return null;
    }
  }

  public verifyCredentials(input: {
    passcode?: string;
    email?: string;
    password?: string;
  }): { success: true; session: VerifiedSessionInfo } | { success: false; message: string } {
    const emailRaw = typeof input.email === 'string' ? input.email.trim() : '';
    const passwordRaw = typeof input.password === 'string' ? input.password : '';
    const passcodeRaw = typeof input.passcode === 'string' ? input.passcode.trim() : '';

    // 1. Email + Password Login (supports both MASTER_ADMIN & MANAGER emails)
    if (emailRaw) {
      const email = this.normalizeEmail(emailRaw);
      if (!passwordRaw) {
        return { success: false, message: 'Please enter the password for this email ID.' };
      }
      const account = Array.from(this.accounts.values()).find((a) => a.email === email);
      if (!account) {
        return { success: false, message: 'No organizer account found for this email ID.' };
      }
      if (!account.isActive) {
        return {
          success: false,
          message: 'Access for this email ID is currently disabled by Master Admin.',
        };
      }
      if (!this.verifyPassword(passwordRaw, account.passwordHash)) {
        return { success: false, message: 'Incorrect password for this email ID.' };
      }

      const token = this.createToken({
        role: account.role,
        authType: 'email',
        email: account.email,
        name: account.name || account.email,
      });

      return {
        success: true,
        session: {
          role: account.role,
          authType: 'email',
          email: account.email,
          name: account.name || account.email,
          token,
        },
      };
    }

    // 2. Existing Master Passcode Login (always grants MASTER_ADMIN)
    if (passcodeRaw && passcodeRaw === this.getExpectedMasterPasscode()) {
      const token = this.createToken({
        role: 'MASTER_ADMIN',
        authType: 'passcode',
        email: null,
        name: 'Master Admin',
      });
      return {
        success: true,
        session: {
          role: 'MASTER_ADMIN',
          authType: 'passcode',
          email: null,
          name: 'Master Admin',
          token,
        },
      };
    }

    return {
      success: false,
      message: 'Invalid Auctioneer Passcode. Please enter the authorized master key.',
    };
  }

  public isMasterPasscodeValid(passcode?: string): boolean {
    return typeof passcode === 'string' && passcode.trim() === this.getExpectedMasterPasscode();
  }

  public listAccounts(): PublicAccessAccount[] {
    return Array.from(this.accounts.values())
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .map((a) => this.sanitize(a));
  }

  public upsertAccount(data: {
    email: string;
    password: string;
    role: AccessRole;
    name?: string;
    isActive?: boolean;
  }): { success: boolean; message: string; account?: PublicAccessAccount } {
    const email = this.normalizeEmail(data.email || '');
    if (!email || !this.isValidEmail(email)) {
      return { success: false, message: 'Please enter a valid email address.' };
    }
    const password = typeof data.password === 'string' ? data.password.trim() : '';
    if (password.length < 4) {
      return { success: false, message: 'Password must be at least 4 characters long.' };
    }
    const role: AccessRole = data.role === 'MASTER_ADMIN' ? 'MASTER_ADMIN' : 'MANAGER';
    const name = (data.name || '').trim() || (role === 'MASTER_ADMIN' ? 'Master Admin' : 'Manager');

    const existing = Array.from(this.accounts.values()).find((a) => a.email === email);
    const now = Date.now();

    if (existing) {
      const updated: AccessAccount = {
        ...existing,
        name,
        role,
        passwordHash: this.hashPassword(password),
        isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
        updatedAt: now,
      };
      this.accounts.set(existing.id, updated);
      this.persistAccounts();
      return {
        success: true,
        message: `Updated ${role === 'MASTER_ADMIN' ? 'Master Admin' : 'Manager'} access for ${email}.`,
        account: this.sanitize(updated),
      };
    }

    const id = `acc-${now}-${crypto.randomBytes(3).toString('hex')}`;
    const created: AccessAccount = {
      id,
      email,
      name,
      role,
      passwordHash: this.hashPassword(password),
      isActive: data.isActive !== false,
      createdAt: now,
      updatedAt: now,
    };
    this.accounts.set(id, created);
    this.persistAccounts();
    return {
      success: true,
      message: `Granted ${role === 'MASTER_ADMIN' ? 'Master Admin' : 'Manager'} access to ${email}.`,
      account: this.sanitize(created),
    };
  }

  public updateAccount(
    id: string,
    updates: {
      name?: string;
      role?: AccessRole;
      password?: string;
      isActive?: boolean;
    }
  ): { success: boolean; message: string; account?: PublicAccessAccount } {
    const existing = this.accounts.get(id);
    if (!existing) {
      return { success: false, message: 'Account not found.' };
    }

    if (updates.password !== undefined && updates.password.trim().length > 0 && updates.password.trim().length < 4) {
      return { success: false, message: 'New password must be at least 4 characters long.' };
    }

    const updated: AccessAccount = {
      ...existing,
      name: updates.name !== undefined ? updates.name.trim() || existing.name : existing.name,
      role: updates.role === 'MASTER_ADMIN' || updates.role === 'MANAGER' ? updates.role : existing.role,
      isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : existing.isActive,
      passwordHash:
        updates.password && updates.password.trim().length >= 4
          ? this.hashPassword(updates.password.trim())
          : existing.passwordHash,
      updatedAt: Date.now(),
    };
    this.accounts.set(id, updated);
    this.persistAccounts();
    return {
      success: true,
      message: `Updated account ${updated.email}.`,
      account: this.sanitize(updated),
    };
  }

  public deleteAccount(id: string): { success: boolean; message: string } {
    const existing = this.accounts.get(id);
    if (!existing) {
      return { success: false, message: 'Account not found.' };
    }
    this.accounts.delete(id);
    this.persistAccounts();
    return {
      success: true,
      message: `Removed access for ${existing.email}.`,
    };
  }
}
