import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { getPool } from '../db/pool.js';
import { createApp } from '../server.js';

const timestamp = '2026-01-10T10:00:00.000Z';
const customer = { id: 'customer-1', name: 'Test Customer', role: 'customer' };
const mechanic = { id: 'mechanic-1', name: 'Test Mechanic', role: 'mechanic' };
const profile = { id: 'PRO-1', display_name: mechanic.name };
const booking = {
  id: 'FMB-1000', reference: 'FMB-1000', version: 3, status: 'requested',
  service_type: 'mechanic', customer_id: customer.id, provider_id: profile.id,
  created_at: timestamp, updated_at: timestamp, quoted_amount: 1000,
};
const prefix = '/api/customers/me/bookings/' + booking.id;

test('domain routes preserve response and database operation contracts', async (t) => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgres://unused:unused@localhost:1/unused';
  t.after(() => {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  const pool = await getPool();
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;

  async function request(subtest, path, { method = 'GET', user = customer, body, queries = [] } = {}) {
    const remaining = [...queries];
    async function execute(sql, params = []) {
      if (sql.includes('FROM auth_sessions s')) return { rows: [user] };
      if (/SELECT \* FROM mechanic_profiles WHERE user_id/.test(sql)) {
        assert.deepEqual(params, [mechanic.id]);
        return { rows: [profile] };
      }
      const expectation = remaining.shift();
      assert.ok(expectation, 'Unexpected query: ' + sql);
      const [pattern, values, rows = []] = expectation;
      assert.match(sql, pattern);
      if (values) assert.deepEqual(params, values);
      const parameterCount = Math.max(0, ...Array.from(sql.matchAll(/\$(\d+)/g), (match) => Number(match[1])));
      assert.equal(params.length, parameterCount, 'Binding count: ' + sql);
      if (rows instanceof Error) throw rows;
      return { rows };
    }
    subtest.mock.method(pool, 'query', execute);
    subtest.mock.method(pool, 'connect', async () => ({ query: execute, release() {} }));
    const response = await fetch(url + path, {
      method,
      headers: {
        cookie: 'fmb_session=fixture',
        ...(body === undefined || body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
    assert.deepEqual(remaining, []);
    return response;
  }

  await t.test('maps a duplicate vehicle plate to the existing conflict', async (subtest) => {
    const conflict = Object.assign(new Error('unique violation'), { code: '23505' });
    const response = await request(subtest, '/api/customers/me/vehicles', {
      method: 'POST',
      body: { type: 'car', make: 'Toyota', model: 'Yaris', year: 2022, color: 'Blue', plate: 'ABC 123' },
      queries: [[/INSERT INTO vehicles/, [customer.id, 'car', 'Toyota', 'Yaris', 2022, 'Blue', 'ABC 123', 'ABC123'], conflict]],
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'A vehicle with this plate is already saved.' });
  });

  await t.test('preserves quote version checks and revision column selection', async (subtest) => {
    const revision = { id: 'REV-1', version: 2, total: 1200 };
    const record = { ...booking, pending_revision: revision, revision_status: 'awaiting_customer' };
    const response = await request(subtest, prefix + '/quote-decision', {
      method: 'POST',
      body: { quoteId: revision.id, quoteVersion: 2, decision: 'approve', bookingVersion: 3 },
      queries: [
        [/SELECT \* FROM bookings/, [booking.id, customer.id], [record]],
        [/SET revision_status = \$1/, ['approved', JSON.stringify(revision), 1200, booking.id], [{ ...record, approved_quote: revision, version: 4, quoted_amount: 1200 }]],
        [/SELECT p\.\*, u\.phone/, [profile.id], [profile]],
        [/SELECT \* FROM booking_reviews/, [booking.id]],
      ],
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.booking.version, 4);
    assert.equal(data.booking.quotedAmount, 1200);
    assert.deepEqual(data.decision, { quoteId: 'REV-1', quoteVersion: 2, decision: 'approve' });
  });

  await t.test('sends verified receipts as PDF binary', async (subtest) => {
    const response = await request(subtest, prefix + '/receipt', {
      queries: [[/SELECT \* FROM bookings/, [booking.id, customer.id], [{ ...booking, payment_status: 'verified', receipt_available: true }]]],
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const pdf = Buffer.from(await response.arrayBuffer()).toString('utf8');
    assert.match(pdf, /^%PDF-1\.4/);
    assert.match(pdf, /Booking: FMB-1000/);
  });

  await t.test('retains the lock order and returns an existing review on retry', async (subtest) => {
    const response = await request(subtest, prefix + '/review', {
      method: 'PUT',
      body: { rating: 5, body: 'Great service', clientId: 'retry', version: 1 },
      queries: [
        [/^BEGIN$/],
        [/FROM bookings .* FOR UPDATE/, [booking.id, customer.id], [{ ...booking, status: 'completed' }]],
        [/FROM mechanic_profiles .* FOR UPDATE/, [profile.id]],
        [/FROM booking_reviews/, [booking.id], [{ id: '1', booking_id: booking.id, rating: 5, body: 'Great service', client_id: 'retry', version: 2 }]],
        [/^COMMIT$/],
      ],
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { review: { id: '1', bookingId: booking.id, rating: 5, body: 'Great service', version: 2 } });
  });

  await t.test('rolls back mechanic acceptance when the profile is busy', async (subtest) => {
    const response = await request(subtest, '/api/mechanics/me/jobs/' + booking.id + '/accept', {
      method: 'POST',
      user: mechanic,
      queries: [
        [/^BEGIN$/],
        [/FROM mechanic_profiles .* FOR UPDATE/, [profile.id]],
        [/FROM bookings .*status IN/, [profile.id], [{ id: 'busy-job' }]],
        [/^ROLLBACK$/],
      ],
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'Finish your current job before accepting another request.' });
  });

  await t.test('passes the mechanic job status filter as a SQL parameter', async (subtest) => {
    const response = await request(subtest, '/api/mechanics/me/jobs?status=en_route', {
      user: mechanic,
      queries: [[/AND b.status = \$2/, [profile.id, 'en_route']]],
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { jobs: [] });
  });

  await t.test('uses the authenticated booking conversation on message retries', async (subtest) => {
    const response = await request(subtest, prefix + '/mechanic/messages', {
      method: 'POST',
      body: {
        body: ' Hello ', clientId: 'retry', userId: 'different-user',
        bookingId: 'different-booking', channel: 'towing', role: 'mechanic', sender: 'provider',
      },
      queries: [
        [/^BEGIN$/],
        [/FROM bookings WHERE id=\$1 AND customer_id=\$2/, [booking.id, customer.id], [{ service_type: 'mechanic' }]],
        [/INSERT INTO booking_messages/, [booking.id, 'mechanic', 'customer', 'Hello', 'customer:retry']],
        [/SELECT \* FROM booking_messages/, [booking.id, 'mechanic', 'customer:retry'], [{
          id: 'message-1', sender: 'customer', body: 'Hello', client_id: 'customer:retry', created_at: timestamp,
        }]],
        [/^COMMIT$/],
      ],
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      message: { id: 'message-1', sender: 'customer', body: 'Hello', clientId: 'retry', createdAt: timestamp, readAt: null },
    });
  });

  await t.test('passes multipart dispute details and evidence to the idempotent write', async (subtest) => {
    const body = new FormData();
    body.set('details', JSON.stringify({ subject: ' Service ', description: ' Follow-up ', clientId: 'claim' }));
    body.set('evidence', new Blob(['abc'], { type: 'text/plain' }), 'my note.txt');
    const response = await request(subtest, '/api/customers/me/disputes', {
      method: 'POST',
      body,
      queries: [[/INSERT INTO disputes[\s\S]+ON CONFLICT \(user_id, client_id\)/, null, [{
        id: 1, reference: 'CL-100', subject: 'Service', description: 'Follow-up', status: 'submitted', updated_at: timestamp,
      }]]],
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).dispute.status, 'submitted');
    const [, params] = pool.query.mock.calls.at(-1).arguments;
    assert.deepEqual(params.slice(1), [
      customer.id, null, 'service', 'Service', 'Follow-up', null, 'claim',
      JSON.stringify([{ name: 'my_note.txt', type: 'text/plain', size: 3 }]),
    ]);
  });
});
