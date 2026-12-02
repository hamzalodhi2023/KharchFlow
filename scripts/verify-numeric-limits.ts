/**
 * KharchFlow - numeric limits regression test.
 *
 * Reproduces the production dashboard failure "numeric field overflow" without
 * touching any real database: a throwaway PostgreSQL cluster is created in the
 * system temp directory, every migration is applied from scratch, and each
 * dashboard RPC/view is queried as a signed-in user with large but VALID
 * amounts.
 *
 * A single stored row is NUMERIC(14,2) and can never exceed
 * 999,999,999,999.99. Derived values are sums of many such rows, so they must
 * not be cast back to that typmod. Before migration 010 these checks fail with
 * SQLSTATE 22003 on account_balances, get_total_balance, get_financial_summary,
 * get_monthly_trends, budget_progress, get_budget_utilization and
 * get_category_breakdown.
 *
 * Usage:
 *   npm run verify:numeric
 *
 * Set SPENDWISE_TEST_PG_BIN to a PostgreSQL bin directory if initdb is not in a
 * standard location. Exit codes: 0 = all checks passed, 1 = failures,
 * 2 = PostgreSQL tooling not available.
 */

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { Client, type QueryResultRow } from 'pg'

const execFileAsync = promisify(execFile)

const MIGRATIONS_DIR = path.resolve('supabase/migrations')

interface CheckResult {
  name: string
  ok: boolean
  detail?: string
}

const results: CheckResult[] = []

async function findPostgresBin(): Promise<string | null> {
  const explicit = process.env.SPENDWISE_TEST_PG_BIN
  if (explicit && existsSync(path.join(explicit, 'initdb'))) return explicit

  const candidates: string[] = []
  try {
    const entries = await readdir('/usr/lib/postgresql')
    candidates.push(...entries.sort().reverse().map((entry) => `/usr/lib/postgresql/${entry}/bin`))
  } catch {
    // not a Debian-style install
  }
  try {
    const entries = await readdir('/usr/pgsql')
    candidates.push(...entries.sort().reverse().map((entry) => `/usr/pgsql-${entry}/bin`))
  } catch {
    // not a Red Hat-style install
  }
  candidates.push(
    '/opt/homebrew/opt/postgresql@18/bin',
    '/opt/homebrew/opt/postgresql@17/bin',
    '/opt/homebrew/opt/postgresql@16/bin',
    '/usr/local/pgsql/bin',
  )

  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, 'initdb'))) return candidate
  }

  // On PATH: return an empty prefix so command names are resolved normally.
  try {
    await execFileAsync('initdb', ['--version'])
    return ''
  } catch {
    return null
  }
}

function binary(binDir: string, name: string): string {
  return binDir ? path.join(binDir, name) : name
}

/** Exact 2-decimal comparison: works on NUMERIC text returned by pg. */
function normalizeMoney(value: string): { negative: boolean; minor: bigint } {
  const trimmed = value.trim()
  const negative = trimmed.startsWith('-')
  const [integer = '0', fraction = ''] = trimmed.replace(/^[+-]/, '').split('.')
  const minor = BigInt(integer || '0') * 100n + BigInt(`${fraction}00`.slice(0, 2))
  return { negative: negative && minor !== 0n, minor }
}

function moneyEquals(actual: string, expected: string): boolean {
  const left = normalizeMoney(actual)
  const right = normalizeMoney(expected)
  return left.negative === right.negative && left.minor === right.minor
}

function expectMoney(actual: unknown, label: string, expected: string): void {
  const text = String(actual ?? '')
  if (!moneyEquals(text, expected)) {
    throw new Error(`${label}: expected ${expected}, got ${text}`)
  }
}

function expectCount(actual: unknown, label: string, expected: number): void {
  if (Number(actual) !== expected) throw new Error(`${label}: expected ${expected}, got ${String(actual)}`)
}

async function main(): Promise<void> {
  const binDir = await findPostgresBin()
  if (binDir === null) {
    console.error(
      '\nPostgreSQL server binaries (initdb, pg_ctl) were not found.\n' +
        'Install PostgreSQL 14+ or set SPENDWISE_TEST_PG_BIN to its bin directory.\n' +
        'This test never touches an existing database: it starts its own cluster.\n',
    )
    process.exit(2)
  }

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'spendwise-pg-'))
  const dataDir = path.join(tempRoot, 'data')
  const socketDir = path.join(tempRoot, 'socket')
  const logPath = path.join(tempRoot, 'server.log')
  await mkdir(socketDir, { recursive: true })

  let started = false
  let client: Client | null = null
  let port = 0

  const stopServer = async (): Promise<void> => {
    if (!started) return
    started = false
    await execFileAsync(binary(binDir, 'pg_ctl'), ['-D', dataDir, '-m', 'immediate', 'stop']).catch(
      () => undefined,
    )
  }

  try {
    await execFileAsync(binary(binDir, 'initdb'), [
      '-D',
      dataDir,
      '-U',
      'postgres',
      '-A',
      'trust',
      '--no-locale',
      '-E',
      'UTF8',
    ])

    // A unix socket only: the test must never listen on a network interface.
    let lastError: unknown = null
    for (let attempt = 0; attempt < 5 && !started; attempt += 1) {
      port = 55400 + Math.floor(Math.random() * 500)
      try {
        await execFileAsync(binary(binDir, 'pg_ctl'), [
          '-D',
          dataDir,
          '-o',
          `-k ${socketDir} -p ${port} -c listen_addresses='' -c fsync=off`,
          '-l',
          logPath,
          '-w',
          'start',
        ])
        started = true
      } catch (error) {
        lastError = error
      }
    }
    if (!started) {
      throw new Error(
        `could not start the throwaway PostgreSQL server: ${
          lastError instanceof Error ? lastError.message : String(lastError)
        }\n${await readFile(logPath, 'utf8').catch(() => '')}`,
      )
    }

    client = new Client({ host: socketDir, port, user: 'postgres', database: 'postgres' })
    await client.connect()

    // Mirrors the parts of Supabase that the migrations depend on.
    await client.query(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin bypassrls;
      create schema auth;
      create table auth.users (
        id uuid primary key,
        email text,
        raw_user_meta_data jsonb not null default '{}'::jsonb
      );
      create function auth.uid() returns uuid
      language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated, service_role;
      grant execute on function auth.uid() to anon, authenticated, service_role;
    `)

    const migrationFiles = (await readdir(MIGRATIONS_DIR))
      .filter((file) => file.endsWith('.sql'))
      .sort()

    for (const file of migrationFiles) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      try {
        await client.query(sql)
      } catch (error) {
        throw new Error(
          `migration ${file} failed: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }

    const db = client

    async function rows<T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
      const result = await db.query<T>(sql, params)
      return result.rows
    }

    /** Runs `fn` as `userId` with RLS enforced, then rolls the transaction back. */
    async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
      await db.query('begin')
      try {
        await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
        await db.query('set local role authenticated')
        return await fn()
      } finally {
        await db.query('rollback')
      }
    }

    async function check(name: string, fn: () => Promise<void>): Promise<void> {
      try {
        await fn()
        results.push({ name, ok: true })
        console.log(`  PASS  ${name}`)
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        results.push({ name, ok: false, detail })
        console.log(`  FAIL  ${name}\n        ${detail}`)
      }
    }

    /** Must run inside an open transaction (every check runs in one). */
    async function expectRejected(name: string, sql: string, params: unknown[] = []): Promise<void> {
      await db.query('savepoint sp_reject')
      let rejected = false
      try {
        await db.query(sql, params)
      } catch {
        rejected = true
      }
      await db.query('rollback to savepoint sp_reject')
      await db.query('release savepoint sp_reject')
      if (!rejected) throw new Error(`${name}: the write was accepted but should have been rejected`)
    }

    // -------------------------------------------------------------------------
    // Seed: user A has an account at the maximum valid opening balance and four
    // maximum-sized transactions this month. Every row is valid on its own.
    // -------------------------------------------------------------------------
    const userA = '11111111-1111-1111-1111-111111111111'
    const userB = '22222222-2222-2222-2222-222222222222'
    const userC = '33333333-3333-3333-3333-333333333333'
    const max = '999999999999.99'

    await db.query(
      `insert into auth.users (id, email) values
         ($1, 'limits-a@spendwise.test'),
         ($2, 'limits-b@spendwise.test'),
         ($3, 'limits-c@spendwise.test')`,
      [userA, userB, userC],
    )

    const monthRow = await rows<{ month_start: string; month_end: string }>(
      `select date_trunc('month', current_date)::date::text as month_start,
              (date_trunc('month', current_date) + interval '1 month - 1 day')::date::text as month_end`,
    )
    const monthStart = monthRow[0]!.month_start
    const monthEnd = monthRow[0]!.month_end

    const account = await rows<{ id: string }>(
      `insert into public.accounts (user_id, name, account_type, opening_balance, opening_date)
       values ($1, 'Max Bank', 'bank', $2, current_date) returning id`,
      [userA, max],
    )
    const accountA = account[0]!.id
    const second = await rows<{ id: string }>(
      `insert into public.accounts (user_id, name, account_type, opening_balance, opening_date)
       values ($1, 'Second Max', 'cash', $2, current_date) returning id`,
      [userA, max],
    )
    const accountB = second[0]!.id

    const categories = await rows<{ id: string; name: string }>(
      `select id, name from public.categories
       where is_default and name in ('Salary', 'Food')`,
    )
    const salaryId = categories.find((row) => row.name === 'Salary')?.id
    const foodId = categories.find((row) => row.name === 'Food')?.id
    if (!salaryId || !foodId) throw new Error('default Salary/Food categories are missing')

    for (const amount of [max, max]) {
      await db.query(
        `insert into public.transactions
           (user_id, account_id, category_id, title, amount, type, transaction_date)
         values ($1, $2, $3, 'Max income', $4, 'income', current_date)`,
        [userA, accountA, salaryId, amount],
      )
    }
    await db.query(
      `insert into public.transactions
         (user_id, account_id, category_id, title, amount, type, transaction_date)
       values ($1, $2, $3, 'Max expense', $4, 'expense', current_date)`,
      [userA, accountA, foodId, max],
    )
    await db.query(
      `insert into public.transactions
         (user_id, account_id, category_id, title, amount, type, transaction_date)
       values ($1, $2, $3, 'One cent', 0.01, 'expense', current_date)`,
      [userA, accountA, foodId],
    )
    await db.query(
      `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
       values ($1, null, 'Total cap', 1.00, 'monthly', $2::date, $3::date)`,
      [userA, monthStart, monthEnd],
    )

    // User B: small amounts, to prove cents stay exact.
    const precisionAccount = await rows<{ id: string }>(
      `insert into public.accounts (user_id, name, account_type, opening_balance, opening_date)
       values ($1, 'Cents', 'cash', 0.10, current_date) returning id`,
      [userB],
    )
    const centsAccount = precisionAccount[0]!.id
    await db.query(
      `insert into public.transactions
         (user_id, account_id, category_id, title, amount, type, transaction_date)
       values ($1, $2, $3, 'Cent income', 0.02, 'income', current_date),
              ($1, $2, $4, 'Cent expense', 0.01, 'expense', current_date)`,
      [userB, centsAccount, salaryId, foodId],
    )

    // User C: 250 valid expenses, to aggregate many rows.
    const manyAccount = await rows<{ id: string }>(
      `insert into public.accounts (user_id, name, account_type, opening_balance, opening_date)
       values ($1, 'Many', 'bank', 0, current_date) returning id`,
      [userC],
    )
    const manyRowsAccount = manyAccount[0]!.id
    await db.query(
      `insert into public.transactions
         (user_id, account_id, category_id, title, amount, type, transaction_date)
       select $1, $2, $3, 'Bulk expense ' || n, 9999999999.99, 'expense', current_date
       from generate_series(1, 250) as n`,
      [userC, manyRowsAccount, foodId],
    )

    // -------------------------------------------------------------------------
    console.log('\n\u2022 Large but valid rows (max opening balance + max transactions)')
    // -------------------------------------------------------------------------

    await check('account_balances sums opening balance and movements beyond NUMERIC(14,2)', () =>
      asUser(userA, async () => {
        const balance = await rows<{
          current_balance: string
          income_total: string
          expense_total: string
          transfer_in_total: string
          transfer_out_total: string
        }>(
          `select current_balance, income_total, expense_total, transfer_in_total, transfer_out_total
           from public.account_balances where account_id = $1`,
          [accountA],
        )
        const row = balance[0]
        if (!row) throw new Error('account_balances returned no row')
        expectMoney(row.current_balance, 'current_balance', '1999999999999.97')
        expectMoney(row.income_total, 'income_total', '1999999999999.98')
        expectMoney(row.expense_total, 'expense_total', '1000000000000.00')
        expectMoney(row.transfer_in_total, 'transfer_in_total', '0.00')
        expectMoney(row.transfer_out_total, 'transfer_out_total', '0.00')
      }),
    )

    await check('get_total_balance sums two valid account balances', () =>
      asUser(userA, async () => {
        const total = await rows<{ total: string }>('select public.get_total_balance() as total')
        expectMoney(total[0]?.total, 'total', '2999999999999.96')

        const secondBalance = await rows<{ current_balance: string }>(
          'select current_balance from public.account_balances where account_id = $1',
          [accountB],
        )
        expectMoney(secondBalance[0]?.current_balance, 'second account balance', '999999999999.99')
      }),
    )

    await check('get_financial_summary returns monthly totals above 10^12', () =>
      asUser(userA, async () => {
        const summary = await rows<{
          total_income: string
          total_expenses: string
          net_savings: string
          savings_rate: string
          transaction_count: string
          income_count: string
          expense_count: string
        }>('select * from public.get_financial_summary($1::date, $2::date)', [monthStart, monthEnd])
        const row = summary[0]
        if (!row) throw new Error('get_financial_summary returned no row')
        expectMoney(row.total_income, 'total_income', '1999999999999.98')
        expectMoney(row.total_expenses, 'total_expenses', '1000000000000.00')
        expectMoney(row.net_savings, 'net_savings', '999999999999.98')
        expectMoney(row.savings_rate, 'savings_rate', '50.00')
        expectCount(row.transaction_count, 'transaction_count', 4)
        expectCount(row.income_count, 'income_count', 2)
        expectCount(row.expense_count, 'expense_count', 2)
      }),
    )

    await check('get_monthly_trends returns a month above 10^12', () =>
      asUser(userA, async () => {
        const trends = await rows<{ month_start: string; income: string; expenses: string; net: string }>(
          'select month_start::text as month_start, income, expenses, net from public.get_monthly_trends(2) order by month_start',
        )
        const current = trends[trends.length - 1]
        if (!current) throw new Error('get_monthly_trends returned no rows')
        if (current.month_start !== monthStart) throw new Error(`last month is ${current.month_start}`)
        expectMoney(current.income, 'income', '1999999999999.98')
        expectMoney(current.expenses, 'expenses', '1000000000000.00')
        expectMoney(current.net, 'net', '999999999999.98')
      }),
    )

    await check('budget_progress reports spend, remaining and usage beyond 10^12', () =>
      asUser(userA, async () => {
        const progress = await rows<{
          spent: string
          remaining: string
          usage_percentage: string
          is_overspent: boolean
        }>('select spent, remaining, usage_percentage, is_overspent from public.budget_progress')
        const row = progress[0]
        if (!row) throw new Error('budget_progress returned no row')
        expectMoney(row.spent, 'spent', '1000000000000.00')
        expectMoney(row.remaining, 'remaining', '-999999999999.00')
        expectMoney(row.usage_percentage, 'usage_percentage', '100000000000000.00')
        if (row.is_overspent !== true) throw new Error('is_overspent is not true')
      }),
    )

    await check('get_budget_utilization reports spend, remaining and usage beyond 10^12', () =>
      asUser(userA, async () => {
        const utilization = await rows<{
          spent: string
          remaining: string
          usage_percentage: string
          is_overspent: boolean
        }>(
          'select spent, remaining, usage_percentage, is_overspent from public.get_budget_utilization(current_date)',
        )
        const row = utilization[0]
        if (!row) throw new Error('get_budget_utilization returned no row')
        expectMoney(row.spent, 'spent', '1000000000000.00')
        expectMoney(row.remaining, 'remaining', '-999999999999.00')
        expectMoney(row.usage_percentage, 'usage_percentage', '100000000000000.00')
        if (row.is_overspent !== true) throw new Error('is_overspent is not true')
      }),
    )

    await check('get_category_breakdown totals a category above 10^12', () =>
      asUser(userA, async () => {
        const breakdown = await rows<{
          category_name: string
          total: string
          share_percentage: string
          transaction_count: string
        }>(
          `select category_name, total, share_percentage, transaction_count
           from public.get_category_breakdown($1::date, $2::date, 'expense')`,
          [monthStart, monthEnd],
        )
        const food = breakdown.find((row) => row.category_name === 'Food')
        if (!food) throw new Error('Food category row is missing')
        expectMoney(food.total, 'total', '1000000000000.00')
        expectMoney(food.share_percentage, 'share_percentage', '100.00')
        expectCount(food.transaction_count, 'transaction_count', 2)
      }),
    )

    // -------------------------------------------------------------------------
    console.log('\n\u2022 Precision and aggregate volume')
    // -------------------------------------------------------------------------

    await check('cents stay exact through sums and differences', () =>
      asUser(userB, async () => {
        const balance = await rows<{
          current_balance: string
          income_total: string
          expense_total: string
        }>(
          'select current_balance, income_total, expense_total from public.account_balances where account_id = $1',
          [centsAccount],
        )
        const row = balance[0]
        if (!row) throw new Error('account_balances returned no row')
        expectMoney(row.current_balance, 'current_balance', '0.11')
        expectMoney(row.income_total, 'income_total', '0.02')
        expectMoney(row.expense_total, 'expense_total', '0.01')

        const summary = await rows<{
          total_income: string
          total_expenses: string
          net_savings: string
          savings_rate: string
        }>(
          'select total_income, total_expenses, net_savings, savings_rate from public.get_financial_summary(null, null)',
        )
        const totals = summary[0]
        if (!totals) throw new Error('get_financial_summary returned no row')
        expectMoney(totals.total_income, 'total_income', '0.02')
        expectMoney(totals.total_expenses, 'total_expenses', '0.01')
        expectMoney(totals.net_savings, 'net_savings', '0.01')
        expectMoney(totals.savings_rate, 'savings_rate', '50.00')
      }),
    )

    await check('250 valid expense rows aggregate exactly beyond the single-row cap', () =>
      asUser(userC, async () => {
        const summary = await rows<{ total_expenses: string; net_savings: string; expense_count: string }>(
          'select total_expenses, net_savings, expense_count from public.get_financial_summary(null, null)',
        )
        const row = summary[0]
        if (!row) throw new Error('get_financial_summary returned no row')
        expectMoney(row.total_expenses, 'total_expenses', '2499999999997.50')
        expectMoney(row.net_savings, 'net_savings', '-2499999999997.50')
        expectCount(row.expense_count, 'expense_count', 250)

        const balance = await rows<{ current_balance: string }>(
          'select current_balance from public.account_balances where account_id = $1',
          [manyRowsAccount],
        )
        expectMoney(balance[0]?.current_balance, 'current_balance', '-2499999999997.50')
      }),
    )

    // -------------------------------------------------------------------------
    console.log('\n\u2022 Stored limits are unchanged')
    // -------------------------------------------------------------------------

    await check('a stored transaction amount above NUMERIC(14,2) is still rejected', () =>
      asUser(userC, () =>
        expectRejected(
          'transaction amount 1000000000000 is rejected',
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values ($1, $2, $3, 'Too big', 1000000000000, 'expense', current_date)`,
          [userC, manyRowsAccount, foodId],
        ),
      ),
    )

    await check('an opening balance above NUMERIC(14,2) is still rejected', () =>
      asUser(userC, () =>
        expectRejected(
          'opening balance 2000000000000 is rejected',
          `insert into public.accounts (user_id, name, account_type, opening_balance)
           values ($1, 'Too rich', 'bank', 2000000000000)`,
          [userC],
        ),
      ),
    )

    await check('a budget amount above NUMERIC(14,2) is still rejected', () =>
      asUser(userC, () =>
        expectRejected(
          'budget amount 1000000000000 is rejected',
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values ($1, null, 'Too big', 1000000000000, 'custom', current_date + 400, current_date + 401)`,
          [userC],
        ),
      ),
    )
  } catch (error) {
    results.push({
      name: 'Test run',
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    })
    console.error(`\nAborted: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    if (client) await client.end().catch(() => undefined)
    await stopServer()
    await rm(tempRoot, { recursive: true, force: true }).catch(() => undefined)
  }

  const failed = results.filter((result) => !result.ok)
  console.log('\n' + '='.repeat(64))
  console.log(`Numeric limits: ${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length > 0) {
    console.log('\nFailed checks:')
    for (const failure of failed) console.log(`  - ${failure.name}: ${failure.detail ?? 'no detail'}`)
    process.exit(1)
  }
  console.log('Throwaway cluster removed; no real database was touched.')
  process.exit(0)
}

void main()
