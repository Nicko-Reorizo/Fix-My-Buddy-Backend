import { randomUUID } from 'node:crypto';
import { createAuthRepository } from '../db/authRepository.js';
import { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from '../utils/crypto.js';
import { formatUser } from '../utils/userFormatter.js';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

// Account operations use injectable database functions without depending on HTTP.
export function createAuthService({ role: requiredRole, runQuery, transaction } = {}) {
  const repository = createAuthRepository({ runQuery, transaction });

  async function signup({ name, phone, email, password, role }, establishSession) {
    const accountRole = requiredRole || (role === 'mechanic' ? 'mechanic' : 'customer');
    const existing = await repository.findDuplicateAccount(email, phone);
    if (existing.rows.length) throw new AuthError('ACCOUNT_EXISTS', 'An account with these details already exists.');

    const passwordHash = await hashPassword(password);
    return repository.withSignupTransaction(async (signup) => {
      const created = await signup.insertAccount({ role: accountRole, name, email, phone, passwordHash });
      const row = created.rows[0];
      if (accountRole === 'mechanic') {
        await signup.insertMechanicProfile('PRO-' + randomUUID(), row.id, row.name);
      }
      const user = formatUser(row);
      // The controller supplies cookie handling; session writes must finish
      // on this same connection before the account transaction commits.
      await establishSession(user, signup.execute);
      return user;
    });
  }

  async function login({ email, password, role }) {
    const accountRole = requiredRole || role;
    const result = await repository.findAccount(email);
    const row = result.rows[0];
    if (!row || !await verifyPassword(password, row.password_hash)) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials.');
    }
    if (row.role !== accountRole) {
      throw new AuthError('WRONG_ROLE', 'Please sign in using your ' + row.role + ' account page.');
    }
    if (!row.phone_verified) {
      await repository.markPhoneVerified(row.id);
      row.phone_verified = true;
    }
    return formatUser(row);
  }

  async function forgotPassword(email) {
    const result = await repository.findAccountId(email);
    if (result.rows.length) {
      await repository.insertPasswordReset(result.rows[0].id, hashToken(generateOpaqueToken(24)));
    }
  }

  return { signup, login, forgotPassword };
}
