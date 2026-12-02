/**
 * KharchFlow - live end-to-end verification through the public Supabase APIs.
 *
 * Unlike scripts/verify-database.ts (which talks to Postgres directly and
 * simulates JWT claims inside a rolled-back transaction), this script exercises
 * the real stack the browser and Edge Functions use:
 *
 *   GoTrue (password sign-in) -> access token -> PostgREST / RPC with RLS
 *
 * It creates two throwaway users, drives the full feature set with both, proves
 * cross-user isolation, replays the exact query and CSV rendering used by the
 * export-report Edge Function, and then deletes the two users it created
 * (auth.users cascade removes their profiles, accounts, transactions, budgets
 * and custom categories). Existing data is never touched.
 *
 * Usage:
 *   set -a; . ./.env; . ./apps/web/.env.local; set +a
 *   npm run verify:auth
 *
 * Exit code 0 = all checks passed, 1 = failures, 2 = misconfiguration.
 */

import { randomBytes, randomUUID } from 'node:crypto'
import { Client } from 'pg'
import { toCsv } from '../supabase/functions/_shared/csv.ts'

const PROJECT_URL = (process.env.SUPABASE_PROJECT_URL ?? '').replace(/\/+$/, '')
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const CONNECTION_STRING = process.env.SUPABASE_DB_URL

if (!PROJECT_URL || !PUBLISHABLE_KEY || !CONNECTION_STRING) {
  console.error(
    '\nverify:auth needs SUPABASE_PROJECT_URL, a publishable key and SUPABASE_DB_URL.\n' +
      'Load both env files first:\n' +
      '  set -a; . ./.env; . ./apps/web/.env.local; set +a\n',
  )
  process.exit(2)
}

const client = new Client({
  connectionString: CONNECTION_STRING,
  ssl: CONNECTION_STRING.includes('localhost') ? undefined : { rejectUnauthorized: false },
  statement_timeout: 30_000,
})

const results: { name: string; ok: boolean; detail?: string }[] = []

function logGroup(title: string): void {
  console.log(`\n\u2022 ${title}`)
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value)
}

/**
 * PostgREST returns a scalar-returning function as a bare JSON value, and a
 * set-returning one as an array of row objects. Accept both shapes.
 */
function scalarNumber(data: unknown): number {
  if (Array.isArray(data)) return data.length === 0 ? Number.NaN : scalarNumber(data[0])
  if (data !== null && typeof data === 'object') {
    const values = Object.values(data as Record<string, unknown>)
    return values.length === 0 ? Number.NaN : scalarNumber(values[0])
  }
  return toNumber(data)
}

async function check(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`  PASS  ${name}`)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    results.push({ name, ok: false, detail })
    console.log(`  FAIL  ${name}`)
    console.log(`        ${detail}`)
  }
}

/** A failed request that should have been rejected is a check failure. */
async function expectRejected(
  name: string,
  fn: () => Promise<{ status: number }>,
  allowed: number[] = [400, 401, 403, 404, 409, 422],
): Promise<void> {
  const response = await fn()
  assert(
    allowed.includes(response.status),
    `expected rejection (${allowed.join('/')}), got HTTP ${response.status}`,
  )
  results.push({ name, ok: true })
  console.log(`  PASS  ${name}`)
}

interface ApiResponse {
  status: number
  ok: boolean
  data: unknown
  text: string
}

async function api(
  path: string,
  options: {
    method?: string
    token?: string
    body?: unknown
    prefer?: string
    key?: string
  } = {},
): Promise<ApiResponse> {
  const key = options.key ?? PUBLISHABLE_KEY
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${options.token ?? key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  if (options.prefer) headers['Prefer'] = options.prefer

  const response = await fetch(`${PROJECT_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  })

  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }

  return { status: response.status, ok: response.ok, data, text }
}

interface AuthSession {
  userId: string
  email: string
  accessToken: string
  refreshToken: string
}

/** Provision an auth user directly, then sign in through GoTrue for a real JWT. */
async function provisionUser(id: string, email: string, password: string, fullName: string): Promise<void> {
  // GoTrue scans the token columns into non-nullable Go strings, so a direct
  // insert that leaves them NULL makes every sign-in fail with
  // "Database error querying schema". They must be empty strings, not NULL.
  await client.query(
    `insert into auth.users (
       id, instance_id, aud, role, email, encrypted_password,
       email_confirmed_at, confirmation_token, recovery_token,
       email_change, email_change_token_new, email_change_token_current,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at
     ) values (
       $1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       $2, extensions.crypt($3, extensions.gen_salt('bf')), now(), '', '',
       '', '', '',
       $4::jsonb, $5::jsonb, now(), now()
     )`,
    [
      id,
      email,
      password,
      JSON.stringify({ provider: 'email', providers: ['email'] }),
      JSON.stringify({ full_name: fullName }),
    ],
  )
}

async function signIn(email: string, password: string): Promise<AuthSession> {
  const response = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  })
  assert(response.status === 200, `sign-in failed with HTTP ${response.status}: ${response.text.slice(0, 200)}`)
  const body = response.data as {
    access_token?: string
    refresh_token?: string
    user?: { id?: string; email?: string }
  }
  assert(body.access_token, 'sign-in response has no access_token')
  assert(body.refresh_token, 'sign-in response has no refresh_token')
  assert(body.user?.id, 'sign-in response has no user')
  return {
    userId: body.user.id,
    email: body.user.email ?? email,
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
  }
}

function monthBounds(): { start: string; end: string } {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}

const EXPORT_SELECT =
  'id,transaction_date,title,type,amount,payment_method,description,notes,' +
  'category:categories(name),' +
  'account:accounts!transactions_account_id_fkey(name),' +
  'transfer_account:accounts!transactions_transfer_account_id_fkey(name)'

interface ExportRow {
  id: string
  transaction_date: string
  title: string
  type: string
  amount: number | string
  payment_method: string | null
  description: string | null
  notes: string | null
  category: { name: string } | null
  account: { name: string } | null
  transfer_account: { name: string } | null
}

/** Same query shape and paging rules as supabase/functions/export-report. */
async function exportRows(token: string, start: string, end: string): Promise<ExportRow[]> {
  const response = await api(
    `/rest/v1/transactions?select=${encodeURIComponent(EXPORT_SELECT)}` +
      `&transaction_date=gte.${start}&transaction_date=lte.${end}` +
      '&order=transaction_date.asc,created_at.asc,id.asc',
    { token },
  )
  assert(response.status === 200, `export query failed with HTTP ${response.status}: ${response.text.slice(0, 200)}`)
  return (response.data ?? []) as ExportRow[]
}

function renderCsv(rows: ExportRow[], currency: string): string {
  const headers = [
    'Date',
    'Title',
    'Type',
    'Amount',
    'Currency',
    'Category',
    'Account',
    'Transfer Account',
    'Payment Method',
    'Description',
    'Notes',
  ]
  return toCsv(
    headers,
    rows.map((row) => [
      row.transaction_date,
      row.title,
      row.type,
      row.amount,
      currency,
      row.category?.name ?? '',
      row.account?.name ?? '',
      row.transfer_account?.name ?? '',
      row.payment_method ?? '',
      row.description ?? '',
      row.notes ?? '',
    ]),
  )
}

async function main(): Promise<void> {
  await client.connect()

  const runId = randomBytes(4).toString('hex')
  const emailA = `verify-a-${runId}@spendwise-verify.invalid`
  const emailB = `verify-b-${runId}@spendwise-verify.invalid`
  const passwordA = `Aa1!${randomBytes(18).toString('base64url')}`
  const passwordB = `Bb2!${randomBytes(18).toString('base64url')}`
  const idA = randomUUID()
  const idB = randomUUID()

  // Unmistakable markers so cleanup can prove no residue survives.
  const marker = `SWVERIFY-${runId}`
  const { start: monthStart, end: monthEnd } = monthBounds()

  let sessionA: AuthSession | undefined
  let sessionB: AuthSession | undefined

  try {
    await provisionUser(idA, emailA, passwordA, 'Verify User A')
    await provisionUser(idB, emailB, passwordB, 'Verify User B')

    // -------------------------------------------------------------------------
    logGroup('Authentication (GoTrue)')
    // -------------------------------------------------------------------------

    await check('password sign-in returns a session for a confirmed user', async () => {
      sessionA = await signIn(emailA, passwordA)
      assert(sessionA.userId === idA, `token subject is ${sessionA.userId}, expected ${idA}`)
      assert(sessionA.accessToken.split('.').length === 3, 'access token is not a JWT')
      sessionB = await signIn(emailB, passwordB)
      assert(sessionB.userId === idB, `token subject is ${sessionB.userId}, expected ${idB}`)
    })

    await check('the access token resolves to the signed-in user', async () => {
      const response = await api('/auth/v1/user', { token: sessionA!.accessToken })
      assert(response.status === 200, `GET /auth/v1/user returned HTTP ${response.status}`)
      const user = response.data as { id?: string; email?: string; email_confirmed_at?: string }
      assert(user.id === idA, `token user id is ${user.id}`)
      assert(user.email === emailA, `token email is ${user.email}`)
      assert(user.email_confirmed_at, 'user email is not confirmed')
    })

    await check('a refresh token issues a usable new access token', async () => {
      const response = await api('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: sessionA!.refreshToken },
      })
      assert(response.status === 200, `refresh failed with HTTP ${response.status}`)
      const body = response.data as { access_token?: string }
      assert(body.access_token, 'refresh response has no access_token')
      const probe = await api('/auth/v1/user', { token: body.access_token })
      assert(probe.status === 200, `refreshed token rejected with HTTP ${probe.status}`)
      sessionA = { ...sessionA!, accessToken: body.access_token }
    })

    await expectRejected('a wrong password is rejected', () =>
      api('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: { email: emailA, password: `wrong-${passwordA}` },
      }),
    )

    await expectRejected('the Data API rejects an unauthenticated request', () =>
      api('/rest/v1/transactions?select=id', { key: PUBLISHABLE_KEY, token: '' }),
    )

    // -------------------------------------------------------------------------
    logGroup('Profiles and categories')
    // -------------------------------------------------------------------------

    await check('the signup trigger created both profiles', async () => {
      const response = await api('/rest/v1/profiles?select=id,full_name,email,preferred_currency', {
        token: sessionA!.accessToken,
      })
      assert(response.status === 200, `profile select returned HTTP ${response.status}`)
      const rows = (response.data ?? []) as { id: string; full_name: string; email: string; preferred_currency: string }[]
      assert(rows.length === 1, `expected exactly 1 visible profile, got ${rows.length}`)
      assert(rows[0]!.id === idA, 'visible profile is not the signed-in user')
      assert(rows[0]!.full_name === 'Verify User A', `full_name is ${rows[0]!.full_name}`)
      assert(rows[0]!.preferred_currency === 'PKR', `currency is ${rows[0]!.preferred_currency}`)
    })

    let foodCategoryId = ''
    let salaryCategoryId = ''

    await check('the 15 seeded default categories are visible to any user', async () => {
      const response = await api('/rest/v1/categories?select=id,name,type,is_default&is_default=is.true', {
        token: sessionA!.accessToken,
      })
      assert(response.status === 200, `category select returned HTTP ${response.status}`)
      const rows = (response.data ?? []) as { id: string; name: string; type: string; is_default: boolean }[]
      assert(rows.length === 15, `expected 15 default categories, got ${rows.length}`)
      assert(rows.every((row) => row.is_default === true), 'a non-default row leaked into the defaults')
      const food = rows.find((row) => row.name === 'Food' && row.type === 'expense')
      const salary = rows.find((row) => row.name === 'Salary' && row.type === 'income')
      assert(food, 'Food expense category is missing')
      assert(salary, 'Salary income category is missing')
      foodCategoryId = food.id
      salaryCategoryId = salary.id
    })

    let customCategoryId = ''

    await check('a user can create a custom category', async () => {
      const response = await api('/rest/v1/categories', {
        method: 'POST',
        token: sessionA!.accessToken,
        prefer: 'return=representation',
        body: { user_id: idA, name: `${marker} Hobby`, type: 'expense', color: '#123456', icon: 'star' },
      })
      assert(response.status === 201, `category insert returned HTTP ${response.status}: ${response.text.slice(0, 200)}`)
      const rows = response.data as { id: string; is_default: boolean }[]
      assert(rows[0]?.id, 'insert returned no row')
      assert(rows[0]!.is_default === false, 'custom category must not be a default')
      customCategoryId = rows[0]!.id
    })

    // -------------------------------------------------------------------------
    logGroup('Accounts, transactions and transfers')
    // -------------------------------------------------------------------------

    let cashId = ''
    let bankId = ''
    let incomeId = ''
    let expenseId = ''
    let transferId = ''

    await check('accounts can be created with typed enums and numeric money', async () => {
      const response = await api('/rest/v1/accounts', {
        method: 'POST',
        token: sessionA!.accessToken,
        prefer: 'return=representation',
        body: [
          { user_id: idA, name: `${marker} Cash`, account_type: 'cash', opening_balance: 1000 },
          { user_id: idA, name: `${marker} Bank`, account_type: 'bank', opening_balance: 500 },
        ],
      })
      assert(response.status === 201, `account insert returned HTTP ${response.status}: ${response.text.slice(0, 200)}`)
      const rows = response.data as { id: string; account_type: string }[]
      assert(rows.length === 2, `expected 2 accounts, got ${rows.length}`)
      cashId = rows[0]!.id
      bankId = rows[1]!.id
      assert(rows[0]!.account_type === 'cash', 'account_type round-trip failed')
    })

    await check('income and expense transactions are accepted', async () => {
      const income = await api('/rest/v1/transactions', {
        method: 'POST',
        token: sessionA!.accessToken,
        prefer: 'return=representation',
        body: {
          user_id: idA,
          account_id: bankId,
          category_id: salaryCategoryId,
          title: `${marker} Salary`,
          amount: 3000,
          type: 'income',
          transaction_date: monthStart,
          payment_method: 'bank_transfer',
          notes: marker,
        },
      })
      assert(income.status === 201, `income insert returned HTTP ${income.status}: ${income.text.slice(0, 200)}`)
      incomeId = (income.data as { id: string }[])[0]!.id

      const expense = await api('/rest/v1/transactions', {
        method: 'POST',
        token: sessionA!.accessToken,
        prefer: 'return=representation',
        body: {
          user_id: idA,
          account_id: cashId,
          category_id: foodCategoryId,
          title: `${marker} Lunch`,
          amount: 800,
          type: 'expense',
          transaction_date: monthStart,
          payment_method: 'cash',
          notes: marker,
        },
      })
      assert(expense.status === 201, `expense insert returned HTTP ${expense.status}: ${expense.text.slice(0, 200)}`)
      expenseId = (expense.data as { id: string }[])[0]!.id
    })

    await check('create_transfer moves money with a single atomic row', async () => {
      const response = await api('/rest/v1/rpc/create_transfer', {
        method: 'POST',
        token: sessionA!.accessToken,
        body: { p_from_account_id: bankId, p_to_account_id: cashId, p_amount: 200, p_title: `${marker} Move` },
      })
      assert(response.status === 200, `create_transfer returned HTTP ${response.status}: ${response.text.slice(0, 200)}`)
      const row = response.data as { id: string; type: string; category_id: string | null }
      assert(row.type === 'transfer', `type is ${row.type}`)
      assert(row.category_id === null, 'a transfer must not carry a category')
      transferId = row.id
    })

    await check('account_balances reflects opening balance, movements and transfers', async () => {
      const response = await api('/rest/v1/account_balances?select=account_id,current_balance&order=current_balance.desc', {
        token: sessionA!.accessToken,
      })
      assert(response.status === 200, `account_balances returned HTTP ${response.status}`)
      const rows = response.data as { account_id: string; current_balance: number }[]
      assert(rows.length === 2, `expected 2 balance rows, got ${rows.length}`)
      const cash = rows.find((row) => row.account_id === cashId)
      const bank = rows.find((row) => row.account_id === bankId)
      assert(cash && toNumber(cash.current_balance) === 400, `cash balance is ${cash?.current_balance}, expected 400`)
      assert(bank && toNumber(bank.current_balance) === 3300, `bank balance is ${bank?.current_balance}, expected 3300`)
    })

    // -------------------------------------------------------------------------
    logGroup('Budgets and analytics')
    // -------------------------------------------------------------------------

    let budgetId = ''

    await check('a monthly budget can be created for an expense category', async () => {
      const response = await api('/rest/v1/budgets', {
        method: 'POST',
        token: sessionA!.accessToken,
        prefer: 'return=representation',
        body: {
          user_id: idA,
          category_id: foodCategoryId,
          name: `${marker} Food budget`,
          amount: 2000,
          period: 'monthly',
          start_date: monthStart,
          end_date: monthEnd,
        },
      })
      assert(response.status === 201, `budget insert returned HTTP ${response.status}: ${response.text.slice(0, 200)}`)
      budgetId = (response.data as { id: string }[])[0]!.id
    })

    await check('budget_progress derives spend from transactions', async () => {
      const response = await api(
        `/rest/v1/budget_progress?select=budget_id,spent,remaining,usage_percentage,is_overspent&budget_id=eq.${budgetId}`,
        { token: sessionA!.accessToken },
      )
      assert(response.status === 200, `budget_progress returned HTTP ${response.status}`)
      const rows = response.data as {
        spent: number
        remaining: number
        usage_percentage: number
        is_overspent: boolean
      }[]
      assert(rows.length === 1, `expected 1 budget row, got ${rows.length}`)
      const row = rows[0]!
      assert(toNumber(row.spent) === 800, `spent is ${row.spent}, expected 800`)
      assert(toNumber(row.remaining) === 1200, `remaining is ${row.remaining}, expected 1200`)
      assert(toNumber(row.usage_percentage) === 40, `usage is ${row.usage_percentage}, expected 40`)
      assert(row.is_overspent === false, 'budget should not be overspent')
    })

    await expectRejected('an overlapping budget for the same category is rejected', async () => {
      const response = await api('/rest/v1/budgets', {
        method: 'POST',
        token: sessionA!.accessToken,
        body: {
          user_id: idA,
          category_id: foodCategoryId,
          name: `${marker} Overlap`,
          amount: 100,
          period: 'custom',
          start_date: monthStart,
          end_date: monthEnd,
        },
      })
      return { status: response.status }
    })

    await check('analytics RPCs are scoped to the caller and exclude transfers', async () => {
      const summary = await api('/rest/v1/rpc/get_financial_summary', {
        method: 'POST',
        token: sessionA!.accessToken,
        body: { p_start_date: monthStart, p_end_date: monthEnd },
      })
      assert(summary.status === 200, `get_financial_summary returned HTTP ${summary.status}`)
      const row = (summary.data as { total_income: number; total_expenses: number; net_savings: number }[])[0]!
      assert(toNumber(row.total_income) === 3000, `income is ${row.total_income}`)
      assert(toNumber(row.total_expenses) === 800, `expenses are ${row.total_expenses}`)
      assert(toNumber(row.net_savings) === 2200, `net savings are ${row.net_savings}`)

      const balance = await api('/rest/v1/rpc/get_total_balance', {
        method: 'POST',
        token: sessionA!.accessToken,
        body: {},
      })
      assert(balance.status === 200, `get_total_balance returned HTTP ${balance.status}`)
      assert(
        scalarNumber(balance.data) === 3700,
        `total balance is ${JSON.stringify(balance.data)}`,
      )
    })

    await check('monthly trends return a dense series ending this month', async () => {
      const response = await api('/rest/v1/rpc/get_monthly_trends', {
        method: 'POST',
        token: sessionA!.accessToken,
        body: { p_months: 3 },
      })
      assert(response.status === 200, `get_monthly_trends returned HTTP ${response.status}`)
      const rows = (response.data as { month_start: string; income: number; expenses: number }[]).sort((a, b) =>
        a.month_start.localeCompare(b.month_start),
      )
      assert(rows.length === 3, `expected 3 months, got ${rows.length}`)
      const current = rows[2]!
      assert(current.month_start === monthStart, `last month is ${current.month_start}, expected ${monthStart}`)
      assert(toNumber(current.income) === 3000, `current income is ${current.income}`)
      assert(toNumber(current.expenses) === 800, `current expenses are ${current.expenses}`)
    })

    // -------------------------------------------------------------------------
    logGroup('Two-user RLS isolation (real JWTs)')
    // -------------------------------------------------------------------------

    await check('user B sees none of user A rows', async () => {
      const endpoints = ['accounts', 'transactions', 'budgets', 'categories?select=id&is_default=is.false']
      for (const endpoint of endpoints) {
        const path = endpoint.includes('?') ? endpoint : `${endpoint}?select=id`
        const response = await api(`/rest/v1/${path}`, { token: sessionB!.accessToken })
        assert(response.status === 200, `B reading ${endpoint} returned HTTP ${response.status}`)
        const rows = (response.data ?? []) as unknown[]
        assert(rows.length === 0, `B can see ${rows.length} row(s) in ${endpoint}`)
      }
    })

    await check("B's analytics and balance are zero, not A's", async () => {
      const balance = await api('/rest/v1/rpc/get_total_balance', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: {},
      })
      assert(balance.status === 200, `B get_total_balance returned HTTP ${balance.status}`)
      assert(scalarNumber(balance.data) === 0, `B total balance is ${JSON.stringify(balance.data)}`)

      const trends = await api('/rest/v1/rpc/get_monthly_trends', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: { p_months: 3 },
      })
      assert(trends.status === 200, `B trends returned HTTP ${trends.status}`)
      const rows = trends.data as { income: number; expenses: number }[]
      assert(
        rows.every((r) => toNumber(r.income) === 0 && toNumber(r.expenses) === 0),
        `B trends contain non-zero values: ${JSON.stringify(rows)}`,
      )
    })

    await expectRejected('B cannot insert a transaction on A’s account', async () => {
      const response = await api('/rest/v1/transactions', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: {
          user_id: idB,
          account_id: cashId,
          title: `${marker} Stolen`,
          amount: 10,
          type: 'expense',
          transaction_date: monthStart,
        },
      })
      return { status: response.status }
    })

    await expectRejected('B cannot spoof user_id as A', async () => {
      const response = await api('/rest/v1/accounts', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: { user_id: idA, name: `${marker} Spoof`, account_type: 'cash' },
      })
      return { status: response.status }
    })

    await expectRejected('B cannot transfer out of A’s account', async () => {
      const bAccount = await api('/rest/v1/accounts', {
        method: 'POST',
        token: sessionB!.accessToken,
        prefer: 'return=representation',
        body: { user_id: idB, name: `${marker} B Cash`, account_type: 'cash', opening_balance: 500 },
      })
      assert(bAccount.status === 201, `B could not create its own account: HTTP ${bAccount.status}`)
      const bAccountId = (bAccount.data as { id: string }[])[0]!.id
      const response = await api('/rest/v1/rpc/create_transfer', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: { p_from_account_id: cashId, p_to_account_id: bAccountId, p_amount: 50 },
      })
      return { status: response.status }
    })

    await check('B cannot read, update or delete A’s rows by id', async () => {
      const select = await api(`/rest/v1/transactions?select=id&id=eq.${incomeId}`, {
        token: sessionB!.accessToken,
      })
      assert(select.status === 200, `B select returned HTTP ${select.status}`)
      assert(((select.data ?? []) as unknown[]).length === 0, 'B can read A’s transaction by id')

      const update = await api(`/rest/v1/transactions?id=eq.${incomeId}`, {
        method: 'PATCH',
        token: sessionB!.accessToken,
        prefer: 'return=representation',
        body: { amount: 1 },
      })
      assert(update.status === 200, `B update returned HTTP ${update.status}`)
      assert(((update.data ?? []) as unknown[]).length === 0, 'B updated A’s transaction')

      const remove = await api(`/rest/v1/transactions?id=eq.${incomeId}`, {
        method: 'DELETE',
        token: sessionB!.accessToken,
        prefer: 'return=representation',
      })
      assert(remove.status === 200, `B delete returned HTTP ${remove.status}`)
      assert(((remove.data ?? []) as unknown[]).length === 0, 'B deleted A’s transaction')

      const budgetUpdate = await api(`/rest/v1/budgets?id=eq.${budgetId}`, {
        method: 'PATCH',
        token: sessionB!.accessToken,
        prefer: 'return=representation',
        body: { amount: 1 },
      })
      assert(budgetUpdate.status === 200, `B budget update returned HTTP ${budgetUpdate.status}`)
      assert(((budgetUpdate.data ?? []) as unknown[]).length === 0, 'B modified A’s budget')
    })

    await expectRejected('B cannot use A’s custom category', async () => {
      const response = await api('/rest/v1/transactions', {
        method: 'POST',
        token: sessionB!.accessToken,
        body: {
          user_id: idB,
          account_id: cashId,
          category_id: customCategoryId,
          title: `${marker} Foreign category`,
          amount: 5,
          type: 'expense',
          transaction_date: monthStart,
        },
      })
      return { status: response.status }
    })

    await check('A’s rows still exist unchanged after B’s attempts', async () => {
      const response = await api(`/rest/v1/transactions?select=id,amount&order=title.asc`, {
        token: sessionA!.accessToken,
      })
      assert(response.status === 200, `A select returned HTTP ${response.status}`)
      const rows = response.data as { id: string; amount: number }[]
      assert(rows.length === 3, `expected 3 transactions for A, got ${rows.length}`)
      const income = rows.find((row) => row.id === incomeId)
      assert(income && toNumber(income.amount) === 3000, `A's income amount changed to ${income?.amount}`)
      assert(rows.some((row) => row.id === transferId), 'A’s transfer row disappeared')
    })

    // -------------------------------------------------------------------------
    logGroup('CSV export authorization (export-report query path)')
    // -------------------------------------------------------------------------

    await check('the export query returns only the caller’s rows', async () => {
      const rows = await exportRows(sessionA!.accessToken, monthStart, monthEnd)
      assert(rows.length === 3, `A export returned ${rows.length} rows, expected 3`)
      assert(
        rows.every((row) => row.title.includes(marker)),
        'A export contains a row A does not own',
      )
      const expense = rows.find((row) => row.id === expenseId)!
      assert(expense.category?.name === 'Food', `embedded category is ${JSON.stringify(expense.category)}`)
      assert(expense.account?.name === `${marker} Cash`, `embedded account is ${expense.account?.name}`)
      const transfer = rows.find((row) => row.id === transferId)!
      assert(transfer.transfer_account?.name === `${marker} Cash`, 'transfer destination was not embedded')
    })

    await check('user B’s export contains none of A’s transactions', async () => {
      const rows = await exportRows(sessionB!.accessToken, monthStart, monthEnd)
      assert(!rows.some((row) => row.title.includes(marker)), `B's export leaked ${rows.length} row(s) of A's data`)
      assert(rows.length === 0, `B export should be empty, got ${rows.length}`)
    })

    await check('the rendered CSV has a header, all rows and injection protection', async () => {
      const rows = await exportRows(sessionA!.accessToken, monthStart, monthEnd)
      const csv = renderCsv(rows, 'PKR')
      const lines = csv.trimEnd().split('\r\n')
      assert(lines[0] === 'Date,Title,Type,Amount,Currency,Category,Account,Transfer Account,Payment Method,Description,Notes', `unexpected header: ${lines[0]}`)
      assert(lines.length === rows.length + 1, `CSV has ${lines.length} lines for ${rows.length} rows`)
      assert(csv.endsWith('\r\n'), 'CSV must end with CRLF')

      // Formula-injection guard from supabase/functions/_shared/csv.ts
      const hostile = renderCsv(
        [
          {
            id: 'x',
            transaction_date: monthStart,
            title: '=cmd|calc',
            type: 'expense',
            amount: 12.5,
            payment_method: null,
            description: 'ok',
            notes: null,
            category: null,
            account: null,
            transfer_account: null,
          },
        ],
        'PKR',
      )
      assert(hostile.includes("'=cmd|calc"), 'hostile cell was not neutralized')
      assert(hostile.includes(',12.5,'), 'plain numeric amounts must stay numeric')
    })

    await check('the export rejects a caller with no token', async () => {
      const response = await api(
        `/rest/v1/transactions?select=id&transaction_date=gte.${monthStart}&transaction_date=lte.${monthEnd}`,
        { token: '' },
      )
      assert(
        response.status === 401 || response.status === 403,
        `unauthenticated export query returned HTTP ${response.status}`,
      )
    })

    // -------------------------------------------------------------------------
    logGroup('Session teardown')
    // -------------------------------------------------------------------------

    await check('signing out invalidates the session token', async () => {
      const logout = await api('/auth/v1/logout', { method: 'POST', token: sessionB!.accessToken })
      assert(logout.status === 204 || logout.status === 200, `logout returned HTTP ${logout.status}`)
      const after = await api('/auth/v1/user', { token: sessionB!.accessToken })
      // GoTrue answers 401 or 403 for a revoked session depending on version;
      // either means the token no longer authenticates.
      assert(
        after.status === 401 || after.status === 403,
        `token still valid after sign-out (HTTP ${after.status})`,
      )
    })
  } finally {
    // Always remove the throwaway users; cascade clears every row they created.
    await client.query('delete from auth.users where id = any($1::uuid[])', [[idA, idB]])

    const leftover = await client.query<{ profiles: string; transactions: string; accounts: string; budgets: string }>(
      `select
         (select count(*) from public.profiles where id = any($1::uuid[]))::text as profiles,
         (select count(*) from public.transactions where title like $2)::text as transactions,
         (select count(*) from public.accounts where name like $2)::text as accounts,
         (select count(*) from public.budgets where name like $2)::text as budgets`,
      [[idA, idB], `%${marker}%`],
    )
    const row = leftover.rows[0]!
    const residue = Number(row.profiles) + Number(row.transactions) + Number(row.accounts) + Number(row.budgets)
    if (residue === 0) {
      results.push({ name: 'test users and their rows were removed', ok: true })
      console.log(`\n  PASS  test users and their rows were removed`)
    } else {
      results.push({
        name: 'test users and their rows were removed',
        ok: false,
        detail: `residue: ${JSON.stringify(row)}`,
      })
      console.log(`\n  FAIL  cleanup left rows behind: ${JSON.stringify(row)}`)
    }

    await client.end()
  }

  const failed = results.filter((result) => !result.ok)
  console.log(`\n${'='.repeat(64)}`)
  console.log(`KharchFlow live API verification: ${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length > 0) {
    console.log('\nFailed checks:')
    for (const failure of failed) console.log(`  - ${failure.name}: ${failure.detail}`)
    console.log('')
    process.exit(1)
  }
  console.log('\nAll throwaway users and rows were deleted; existing data was not touched.\n')
}

main().catch(async (error) => {
  console.error('\nverify:auth aborted:', error instanceof Error ? error.message : error)
  try {
    await client.end()
  } catch {
    // already closed
  }
  process.exit(1)
})
