"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessManager = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const pgStore_1 = require("./pgStore");
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const META_KEY = 'access_accounts';
class AccessManager {
    static instance;
    accounts = new Map();
    accountsFilePath;
    pgStore = pgStore_1.PgStore.getInstance();
    constructor() {
        const dataDir = path_1.default.join(__dirname, '..', 'data');
        if (!fs_1.default.existsSync(dataDir)) {
            fs_1.default.mkdirSync(dataDir, { recursive: true });
        }
        this.accountsFilePath = path_1.default.join(dataDir, 'access_accounts.json');
        this.loadFromDisk();
        this.seedFromEnvIfNeeded();
    }
    static getInstance() {
        if (!AccessManager.instance) {
            AccessManager.instance = new AccessManager();
        }
        return AccessManager.instance;
    }
    getExpectedMasterPasscode() {
        return (process.env.ADMIN_PASSCODE || 'AUCTIONEER2026').trim();
    }
    getTokenSecret() {
        const base = (process.env.AUTH_SECRET || process.env.ADMIN_PASSCODE || 'AUCTIONEER2026').trim();
        return crypto_1.default.createHash('sha256').update(`sports-auction-auth-v1:${base}`).digest('hex');
    }
    hashPassword(password) {
        const salt = crypto_1.default.randomBytes(16).toString('hex');
        const derived = crypto_1.default.scryptSync(password, salt, 64).toString('hex');
        return `${salt}:${derived}`;
    }
    verifyPassword(password, storedHash) {
        const parts = storedHash.split(':');
        if (parts.length !== 2)
            return false;
        const [salt, keyHex] = parts;
        if (!salt || !keyHex)
            return false;
        const keyBuf = Buffer.from(keyHex, 'hex');
        const derivedBuf = crypto_1.default.scryptSync(password, salt, 64);
        if (keyBuf.length !== derivedBuf.length)
            return false;
        return crypto_1.default.timingSafeEqual(keyBuf, derivedBuf);
    }
    normalizeEmail(email) {
        return email.trim().toLowerCase();
    }
    isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }
    sanitize(account) {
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
    loadFromDisk() {
        try {
            if (fs_1.default.existsSync(this.accountsFilePath)) {
                const raw = fs_1.default.readFileSync(this.accountsFilePath, 'utf8').trim();
                if (raw) {
                    const parsed = JSON.parse(raw);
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
        }
        catch (err) {
            console.error('Failed to load access_accounts.json:', err);
        }
    }
    persistAccounts() {
        const all = Array.from(this.accounts.values());
        try {
            fs_1.default.writeFileSync(this.accountsFilePath, JSON.stringify(all, null, 2), 'utf8');
        }
        catch (err) {
            console.error('Failed to write access_accounts.json:', err);
        }
        if (this.pgStore.isEnabled()) {
            const payload = JSON.stringify(all);
            this.pgStore.enqueueWrite('syncAccessAccounts', async () => {
                await this.pgStore.setMeta(META_KEY, payload);
            });
        }
    }
    seedFromEnvIfNeeded() {
        let changed = false;
        const seeds = [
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
            if (!email || !pass || !this.isValidEmail(email))
                continue;
            const exists = Array.from(this.accounts.values()).some((a) => a.email === email);
            if (!exists) {
                const now = Date.now();
                const id = `acc-${now}-${crypto_1.default.randomBytes(3).toString('hex')}`;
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
    async initPostgres() {
        if (!this.pgStore.isEnabled())
            return;
        try {
            const raw = await this.pgStore.getMeta(META_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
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
                        fs_1.default.writeFileSync(this.accountsFilePath, JSON.stringify(Array.from(this.accounts.values()), null, 2), 'utf8');
                    }
                    catch {
                        // Best-effort mirror
                    }
                }
            }
            else if (this.accounts.size > 0) {
                await this.pgStore.setMeta(META_KEY, JSON.stringify(Array.from(this.accounts.values())));
            }
        }
        catch (err) {
            console.error('Failed to hydrate access accounts from PostgreSQL:', err);
        }
        this.seedFromEnvIfNeeded();
    }
    createToken(payload) {
        const body = {
            ...payload,
            exp: Date.now() + TOKEN_TTL_MS,
        };
        const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
        const sig = crypto_1.default.createHmac('sha256', this.getTokenSecret()).update(encoded).digest('base64url');
        return `${encoded}.${sig}`;
    }
    verifyToken(token) {
        if (!token || typeof token !== 'string')
            return null;
        const parts = token.trim().split('.');
        if (parts.length !== 2)
            return null;
        const [encoded, sig] = parts;
        if (!encoded || !sig)
            return null;
        const expectedSig = crypto_1.default.createHmac('sha256', this.getTokenSecret()).update(encoded).digest('base64url');
        const sigBuf = Buffer.from(sig);
        const expBuf = Buffer.from(expectedSig);
        if (sigBuf.length !== expBuf.length || !crypto_1.default.timingSafeEqual(sigBuf, expBuf)) {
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
                if (!acc || !acc.isActive)
                    return null;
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
        }
        catch {
            return null;
        }
    }
    verifyCredentials(input) {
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
    isMasterPasscodeValid(passcode) {
        return typeof passcode === 'string' && passcode.trim() === this.getExpectedMasterPasscode();
    }
    listAccounts() {
        return Array.from(this.accounts.values())
            .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
            .map((a) => this.sanitize(a));
    }
    upsertAccount(data) {
        const email = this.normalizeEmail(data.email || '');
        if (!email || !this.isValidEmail(email)) {
            return { success: false, message: 'Please enter a valid email address.' };
        }
        const password = typeof data.password === 'string' ? data.password.trim() : '';
        if (password.length < 4) {
            return { success: false, message: 'Password must be at least 4 characters long.' };
        }
        const role = data.role === 'MASTER_ADMIN' ? 'MASTER_ADMIN' : 'MANAGER';
        const name = (data.name || '').trim() || (role === 'MASTER_ADMIN' ? 'Master Admin' : 'Manager');
        const existing = Array.from(this.accounts.values()).find((a) => a.email === email);
        const now = Date.now();
        if (existing) {
            const updated = {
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
        const id = `acc-${now}-${crypto_1.default.randomBytes(3).toString('hex')}`;
        const created = {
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
    updateAccount(id, updates) {
        const existing = this.accounts.get(id);
        if (!existing) {
            return { success: false, message: 'Account not found.' };
        }
        if (updates.password !== undefined && updates.password.trim().length > 0 && updates.password.trim().length < 4) {
            return { success: false, message: 'New password must be at least 4 characters long.' };
        }
        const updated = {
            ...existing,
            name: updates.name !== undefined ? updates.name.trim() || existing.name : existing.name,
            role: updates.role === 'MASTER_ADMIN' || updates.role === 'MANAGER' ? updates.role : existing.role,
            isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : existing.isActive,
            passwordHash: updates.password && updates.password.trim().length >= 4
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
    deleteAccount(id) {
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
exports.AccessManager = AccessManager;
