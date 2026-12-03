import { query, withTransaction } from './pool.js';

export function createAuthRepository({ runQuery = query, transaction = withTransaction } = {}) {
  return {
    findDuplicateAccount(email, phone) {
      return runQuery('SELECT id FROM users WHERE lower(email) = $1 OR phone = $2 LIMIT 1', [email, phone]);
    },
    findAccount(email) {
      return runQuery('SELECT * FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
    },
    markPhoneVerified(userId) {
      return runQuery('UPDATE users SET phone_verified = TRUE, updated_at = NOW() WHERE id = $1', [userId]);
    },
    findAccountId(email) {
      return runQuery('SELECT id FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
    },
    insertPasswordReset(userId, tokenHash) {
      return runQuery(
        "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '30 minutes')",
        [userId, tokenHash],
      );
    },
    withSignupTransaction(operation) {
      return transaction((client) => operation({
        insertAccount({ role, name, email, phone, passwordHash }) {
          // Preserve the legacy eligibility flag set at signup.
          return client.query(
            'INSERT INTO users (role, name, email, phone, phone_verified, password_hash, accepted_terms, accepted_terms_at) VALUES ($1, $2, $3, $4, TRUE, $5, TRUE, NOW()) RETURNING *',
            [role, name, email, phone, passwordHash],
          );
        },
        insertMechanicProfile(id, userId, name) {
          return client.query(
            'INSERT INTO mechanic_profiles (id, user_id, display_name, verified, online) VALUES ($1, $2, $3, FALSE, FALSE)',
            [id, userId, name],
          );
        },
        execute: client.query.bind(client),
      }));
    },
  };
}
