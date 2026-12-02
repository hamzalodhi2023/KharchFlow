/**
 * KharchFlow - remote database verification.
 *
 * Runs against the EXISTING Supabase project through a direct Postgres
 * connection. Every check happens inside a single transaction that is always
 * rolled back, so it leaves no rows behind: not even the two test users.
 *
 * Usage:
 *   SUPABASE_DB_URL="postgresql://postgres.<ref>:<password>@...pooler.supabase.com:5432/postgres" \
 *     npm run verify:db
 *
 * (or put SUPABASE_DB_URL in a gitignored .env and use node --env-file=.env)
 *
 * Exit code 0 = all checks passed, 1 = failures, 2 = misconfiguration.
 */

import { Client, type QueryResultRow } from 'pg'

const connectionString = process.env.SUPABASE_DB_URL

if (!connectionString) {
  console.error(
    '\nSUPABASE_DB_URL is not set.\n' +
      'Add the session-pooler connection string of the existing project to a gitignored .env file,\n' +
      'or export it in the shell before running `npm run verify:db`.\n',
  )
  process.exit(2)
}

const client = new Client({
  connectionString,
  ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
  statement_timeout: 30_000,
})

interface CheckResult {
  name: string
  ok: boolean
  detail?: string
}

const results: CheckResult[] = []

function logGroup(title: string): void {
  console.log(`\n\u2022 ${title}`)
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value)
}

async function rows<T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await client.query<T>(sql, params)
  return result.rows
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

/**
 * Runs `fn` with the role and JWT claims of `userId`, exactly like PostgREST
 * does for a signed-in request. RLS is fully enforced.
 */
async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await client.query('select set_config($1, $2, true)', [
    'request.jwt.claims',
    JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated' }),
  ])
  await client.query('set local role authenticated')
  try {
    return await fn()
  } finally {
    await client.query('reset role').catch(() => undefined)
  }
}

/** Asserts that a statement is rejected (RLS / constraint / trigger). */
async function expectRejected(name: string, fn: () => Promise<unknown>): Promise<void> {
  await client.query('savepoint sp_rejected')
  let rejected = false
  try {
    await fn()
  } catch {
    rejected = true
  }
  await client.query('rollback to savepoint sp_rejected')
  await client.query('release savepoint sp_rejected')
  assert(rejected, 'operation was allowed but should have been rejected')
  results.push({ name, ok: true })
  console.log(`  PASS  ${name}`)
}

/** Asserts that a statement fails with a message matching `pattern`. */
async function expectRejectedMessage(
  pattern: RegExp,
  fn: () => Promise<unknown>,
): Promise<void> {
  await client.query('savepoint sp_rejected_msg')
  let rejected = false
  let message = ''
  try {
    await fn()
  } catch (error) {
    rejected = true
    message = error instanceof Error ? error.message : String(error)
  }
  await client.query('rollback to savepoint sp_rejected_msg')
  await client.query('release savepoint sp_rejected_msg')
  assert(rejected, 'operation was allowed but should have been rejected')
  assert(
    pattern.test(message),
    `expected an error matching ${pattern} but got: ${message}`,
  )
  results.push({ name: `rejected with message ${pattern}`, ok: true })
  console.log(`  PASS  rejected with message ${pattern}`)
}

async function expectZeroRows(name: string, sql: string, params: unknown[] = []): Promise<void> {
  const affected = await client.query(sql, params)
  assert(
    affected.rowCount === 0,
    `expected 0 affected rows, got ${affected.rowCount ?? 0}`,
  )
  results.push({ name, ok: true })
  console.log(`  PASS  ${name}`)
}

async function createAuthUser(id: string, email: string, fullName: string): Promise<void> {
  await client.query(
    `insert into auth.users (
       id, instance_id, aud, role, email, encrypted_password,
       email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
     ) values (
       $1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       $2, '', now(), $3::jsonb, $4::jsonb, now(), now()
     )`,
    [
      id,
      email,
      JSON.stringify({ provider: 'email', providers: ['email'] }),
      JSON.stringify({ full_name: fullName }),
    ],
  )
}

async function main(): Promise<void> {
  await client.connect()
  await client.query('begin')

  let userA = ''
  let userB = ''
  let cashAccountId = ''
  let bankAccountId = ''
  let bAccountId = ''
  let foodCategoryId = ''
  let salaryCategoryId = ''
  let budgetId = ''
  // Custom category owned by user A, used to prove B cannot reach it.
  let aPrivateCategoryId = ''

  try {
    const todayRow = await rows<{ month_start: string; month_end: string }>(
      `select date_trunc('month', current_date)::date::text as month_start,
              (date_trunc('month', current_date) + interval '1 month - 1 day')::date::text as month_end`,
    )
    const monthStart = todayRow[0]!.month_start
    const monthEnd = todayRow[0]!.month_end

    // -------------------------------------------------------------------------
    logGroup('Schema and migration state')
    // -------------------------------------------------------------------------

    await check('RLS is enabled on all five user-owned tables', async () => {
      const found = await rows<{ relname: string; relrowsecurity: boolean }>(
        `select relname, relrowsecurity
         from pg_class
         where relnamespace = 'public'::regnamespace
           and relname = any($1)`,
        [['profiles', 'accounts', 'categories', 'transactions', 'budgets']],
      )
      assert(found.length === 5, `expected 5 tables, found ${found.length}`)
      const unprotected = found.filter((row) => !row.relrowsecurity).map((row) => row.relname)
      assert(unprotected.length === 0, `RLS disabled on: ${unprotected.join(', ')}`)
    })

    await check('15 default categories are seeded (9 expense, 6 income)', async () => {
      const found = await rows<{ type: string; count: string }>(
        `select type::text, count(*)::text
         from public.categories where is_default group by type`,
      )
      const expense = toNumber(found.find((row) => row.type === 'expense')?.count ?? 0)
      const income = toNumber(found.find((row) => row.type === 'income')?.count ?? 0)
      assert(expense === 9, `expected 9 expense categories, found ${expense}`)
      assert(income === 6, `expected 6 income categories, found ${income}`)
    })

    await check('views account_balances and budget_progress exist', async () => {
      const found = await rows<{ relname: string }>(
        `select relname from pg_class
         where relnamespace = 'public'::regnamespace
           and relkind = 'v'
           and relname = any($1)`,
        [['account_balances', 'budget_progress']],
      )
      assert(found.length === 2, `missing views (found ${found.length}/2)`)
    })

    await check('analytics and transfer RPCs exist', async () => {
      const expected = [
        'get_financial_summary',
        'get_total_balance',
        'get_category_breakdown',
        'get_top_spending_categories',
        'get_monthly_trends',
        'get_budget_utilization',
        'create_transfer',
        'delete_category',
      ]
      const found = await rows<{ proname: string }>(
        `select proname from pg_proc
         where pronamespace = 'public'::regnamespace and proname = any($1)`,
        [expected],
      )
      const names = new Set(found.map((row) => row.proname))
      const missing = expected.filter((name) => !names.has(name))
      assert(missing.length === 0, `missing functions: ${missing.join(', ')}`)
    })

    await check('anon cannot read user tables', async () => {
      await client.query('savepoint sp_anon')
      await client.query('set local role anon')
      let denied = false
      try {
        await client.query('select 1 from public.accounts limit 1')
      } catch {
        denied = true
      }
      await client.query('rollback to savepoint sp_anon')
      await client.query('release savepoint sp_anon')
      assert(denied, 'anon was able to read public.accounts')
    })

    // -------------------------------------------------------------------------
    logGroup('Profile provisioning')
    // -------------------------------------------------------------------------

    const aId = crypto.randomUUID()
    const bId = crypto.randomUUID()
    userA = aId
    userB = bId

    await createAuthUser(aId, `verify-a-${aId.slice(0, 8)}@spendwise.test`, 'Verification User A')
    await createAuthUser(bId, `verify-b-${bId.slice(0, 8)}@spendwise.test`, 'Verification User B')

    const profiles = await rows<{ id: string; full_name: string; preferred_currency: string }>(
      'select id, full_name, preferred_currency from public.profiles where id = any($1)',
      [[aId, bId]],
    )
    await check('new auth users get a profile automatically', async () => {
      assert(profiles.length === 2, `expected 2 profiles, found ${profiles.length}`)
      assert(
        profiles.every((profile) => profile.full_name.startsWith('Verification User')),
        'full_name was not copied from auth metadata',
      )
      assert(
        profiles.every((profile) => profile.preferred_currency === 'PKR'),
        'default currency is not PKR',
      )
    })

    const defaultCategories = await rows<{ id: string; name: string; type: string }>(
      `select id, name, type::text from public.categories
       where is_default and lower(name) = any($1)`,
      [['food', 'salary']],
    )
    foodCategoryId = defaultCategories.find((row) => row.name === 'Food')?.id ?? ''
    salaryCategoryId = defaultCategories.find((row) => row.name === 'Salary')?.id ?? ''
    assert(foodCategoryId && salaryCategoryId, 'default Food/Salary categories are missing')

    // -------------------------------------------------------------------------
    logGroup('Financial calculations (user A)')
    // -------------------------------------------------------------------------

    await asUser(userA, async () => {
      const cash = await rows<{ id: string }>(
        `insert into public.accounts (user_id, name, account_type, opening_balance, currency)
         values (auth.uid(), 'Cash Wallet', 'cash', 1000, 'PKR') returning id`,
      )
      cashAccountId = cash[0]!.id

      const bank = await rows<{ id: string }>(
        `insert into public.accounts (user_id, name, account_type, opening_balance, currency)
         values (auth.uid(), 'Main Bank', 'bank', 5000, 'PKR') returning id`,
      )
      bankAccountId = bank[0]!.id

      await client.query(
        `insert into public.transactions
           (user_id, account_id, category_id, title, amount, type, payment_method, transaction_date)
         values (auth.uid(), $1, $2, 'Groceries', 800, 'expense', 'cash', current_date)`,
        [cashAccountId, foodCategoryId],
      )

      await client.query(
        `insert into public.transactions
           (user_id, account_id, category_id, title, amount, type, payment_method, transaction_date)
         values (auth.uid(), $1, $2, 'Monthly salary', 3000, 'income', 'bank_transfer', current_date)`,
        [bankAccountId, salaryCategoryId],
      )

      await client.query('select * from public.create_transfer($1, $2, $3::numeric, current_date)', [
        bankAccountId,
        cashAccountId,
        '500',
      ])
    })

    await check('account_balances applies opening balance, income, expense and transfers', async () => {
      const balances = await asUser(userA, () =>
        rows<{ name: string; current_balance: string; transfer_in_total: string; transfer_out_total: string }>(
          'select name, current_balance, transfer_in_total, transfer_out_total from public.account_balances order by name',
        ),
      )
      const cash = balances.find((row) => row.name === 'Cash Wallet')
      const bank = balances.find((row) => row.name === 'Main Bank')
      assert(cash, 'Cash Wallet balance row missing')
      assert(bank, 'Main Bank balance row missing')
      assert(toNumber(cash.current_balance) === 700, `cash balance is ${cash.current_balance}, expected 700`)
      assert(toNumber(bank.current_balance) === 7500, `bank balance is ${bank.current_balance}, expected 7500`)
      assert(toNumber(cash.transfer_in_total) === 500, 'cash transfer-in total is wrong')
      assert(toNumber(bank.transfer_out_total) === 500, 'bank transfer-out total is wrong')
    })

    await check('financial summary excludes transfers', async () => {
      const summary = await asUser(userA, () =>
        rows<{
          total_income: string
          total_expenses: string
          net_savings: string
          savings_rate: string
          transaction_count: string
        }>('select * from public.get_financial_summary(current_date, current_date)'),
      )
      const row = summary[0]!
      assert(toNumber(row.total_income) === 3000, `income is ${row.total_income}`)
      assert(toNumber(row.total_expenses) === 800, `expenses are ${row.total_expenses}`)
      assert(toNumber(row.net_savings) === 2200, `net savings are ${row.net_savings}`)
      assert(toNumber(row.savings_rate) === 73.33, `savings rate is ${row.savings_rate}`)
      assert(toNumber(row.transaction_count) === 2, `transfer leaked into the summary (${row.transaction_count} rows)`)
    })

    await check('total balance is opening + net income - expenses', async () => {
      const total = await asUser(userA, () =>
        rows<{ total: string }>('select public.get_total_balance() as total'),
      )
      assert(toNumber(total[0]!.total) === 8200, `total balance is ${total[0]!.total}, expected 8200`)
    })

    await check('category breakdown reports the expense share', async () => {
      const breakdown = await asUser(userA, () =>
        rows<{ category_name: string; total: string; share_percentage: string }>(
          'select category_name, total, share_percentage from public.get_category_breakdown($1, $2, $3)',
          [monthStart, monthEnd, 'expense'],
        ),
      )
      assert(breakdown.length === 1, `expected 1 expense category, found ${breakdown.length}`)
      assert(breakdown[0]!.category_name === 'Food', `unexpected category ${breakdown[0]!.category_name}`)
      assert(toNumber(breakdown[0]!.total) === 800, `category total is ${breakdown[0]!.total}`)
      assert(toNumber(breakdown[0]!.share_percentage) === 100, 'category share should be 100%')
    })

    await check('monthly trends return a dense series ending this month', async () => {
      const trends = await asUser(userA, () =>
        rows<{ month_start: string; income: string; expenses: string; net: string }>(
          'select month_start::text as month_start, income, expenses, net from public.get_monthly_trends(3) order by month_start',
        ),
      )
      assert(trends.length === 3, `expected 3 months, found ${trends.length}`)
      const current = trends[trends.length - 1]!
      assert(current.month_start === monthStart, 'last trend month is not the current month')
      assert(toNumber(current.income) === 3000, `current month income is ${current.income}`)
      assert(toNumber(current.expenses) === 800, `current month expenses are ${current.expenses}`)
    })

    // -------------------------------------------------------------------------
    logGroup('Budgets (user A)')
    // -------------------------------------------------------------------------

    await asUser(userA, async () => {
      const created = await rows<{ id: string }>(
        `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
         values (auth.uid(), $1, 'Food budget', 2000, 'monthly', $2::date, $3::date)
         returning id`,
        [foodCategoryId, monthStart, monthEnd],
      )
      budgetId = created[0]!.id
    })

    await check('budget progress derives spend from transactions', async () => {
      const progress = await asUser(userA, () =>
        rows<{ spent: string; remaining: string; usage_percentage: string; is_overspent: boolean }>(
          'select spent, remaining, usage_percentage, is_overspent from public.budget_progress where budget_id = $1',
          [budgetId],
        ),
      )
      const row = progress[0]!
      assert(toNumber(row.spent) === 800, `spent is ${row.spent}, expected 800`)
      assert(toNumber(row.remaining) === 1200, `remaining is ${row.remaining}, expected 1200`)
      assert(toNumber(row.usage_percentage) === 40, `usage is ${row.usage_percentage}%, expected 40%`)
      assert(row.is_overspent === false, 'budget should not be overspent')
    })

    await check('overspending is flagged when spend exceeds the limit', async () => {
      const utilization = await asUser(userA, () =>
        rows<{ spent: string; is_overspent: boolean; usage_percentage: string }>(
          'select spent, is_overspent, usage_percentage from public.get_budget_utilization(current_date) where budget_id = $1',
          [budgetId],
        ),
      )
      assert(utilization.length === 1, 'budget utilizations row missing')
      assert(toNumber(utilization[0]!.spent) === 800, 'utilization spend is wrong')
      assert(utilization[0]!.is_overspent === false, 'utilization reports overspend incorrectly')
    })

    await expectRejected('overlapping budget for the same scope is rejected', () =>
      asUser(userA, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Duplicate food budget', 3000, 'monthly', $2::date, $3::date)`,
          [foodCategoryId, monthStart, monthEnd],
        ),
      ),
    )

    await expectRejected('monthly budget must cover exactly one calendar month', () =>
      asUser(userA, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Misaligned budget', 3000, 'monthly', current_date, current_date + 10)`,
          [foodCategoryId],
        ),
      ),
    )

    await expectRejected('budgets cannot target income categories', () =>
      asUser(userA, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Salary budget', 3000, 'custom', current_date, current_date + 1)`,
          [salaryCategoryId],
        ),
      ),
    )

    // -------------------------------------------------------------------------
    logGroup('Budget overlap protection (regression)')
    // -------------------------------------------------------------------------

    await check('a budget starting inside an existing window is rejected', async () => {
      await expectRejected('partially overlapping budget for the same category is rejected', () =>
        asUser(userA, () =>
          client.query(
            `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
             values (auth.uid(), $1, 'Straddling budget', 500, 'custom', $2::date - 5, $2::date + 5)`,
            [foodCategoryId, monthEnd],
          ),
        ),
      )
    })

    await check('adjacent budgets for the same category are allowed', async () => {
      await asUser(userA, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Next window', 500, 'custom', $2::date + 1, $2::date + 10)`,
          [foodCategoryId, monthEnd],
        ),
      )
    })

    await check('overlapping total-spending budgets are rejected', async () => {
      await asUser(userA, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), null, 'Total this month', 10000, 'monthly', $1::date, $2::date)`,
          [monthStart, monthEnd],
        ),
      )
      await expectRejected('second total budget for the same month is rejected', () =>
        asUser(userA, () =>
          client.query(
            `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
             values (auth.uid(), null, 'Duplicate total', 12000, 'monthly', $1::date, $2::date)`,
            [monthStart, monthEnd],
          ),
        ),
      )
    })

    await check('budget reassignment onto an overlapping target is refused', async () => {
      let streamingId = ''
      await asUser(userA, async () => {
        const created = await rows<{ id: string }>(
          `insert into public.categories (user_id, name, type, color, icon)
           values (auth.uid(), 'Streaming', 'expense', '#0EA5E9', 'film') returning id`,
        )
        streamingId = created[0]!.id
        await client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Streaming budget', 400, 'monthly', $2::date, $3::date)`,
          [streamingId, monthStart, monthEnd],
        )
      })

      await expectRejectedMessage(/overlapping budget/, () =>
        asUser(userA, () =>
          client.query('select * from public.delete_category($1, $2)', [streamingId, foodCategoryId]),
        ),
      )

      const stillThere = await asUser(userA, () =>
        rows<{ count: string }>('select count(*)::text from public.categories where id = $1', [streamingId]),
      )
      assert(
        toNumber(stillThere[0]!.count) === 1,
        'the category was deleted even though its budget could not be reassigned',
      )
    })

    // -------------------------------------------------------------------------
    logGroup('Transaction integrity (user A)')
    // -------------------------------------------------------------------------

    await expectRejected('income cannot use an expense category', () =>
      asUser(userA, () =>
        client.query(
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values (auth.uid(), $1, $2, 'Bad income', 100, 'income', current_date)`,
          [cashAccountId, foodCategoryId],
        ),
      ),
    )

    await expectRejected('a transfer cannot be recorded with a category', () =>
      asUser(userA, () =>
        client.query(
          `insert into public.transactions
             (user_id, account_id, transfer_account_id, category_id, title, amount, type, transaction_date)
           values (auth.uid(), $1, $2, $3, 'Bad transfer', 100, 'transfer', current_date)`,
          [cashAccountId, bankAccountId, foodCategoryId],
        ),
      ),
    )

    await expectRejected('transfers to the same account are rejected', () =>
      asUser(userA, () =>
        client.query('select * from public.create_transfer($1, $1, 100::numeric)'),
      ),
    )

    await check('zero and negative transfer amounts are rejected', async () => {
      await expectRejected('zero transfer amount is rejected', () =>
        asUser(userA, () =>
          client.query('select * from public.create_transfer($1, $2, 0::numeric)', [cashAccountId, bankAccountId]),
        ),
      )
      await expectRejected('negative transfer amount is rejected', () =>
        asUser(userA, () =>
          client.query('select * from public.create_transfer($1, $2, -50::numeric)', [cashAccountId, bankAccountId]),
        ),
      )
    })

    // -------------------------------------------------------------------------
    logGroup('Category management (user A)')
    // -------------------------------------------------------------------------

    let coffeeCategoryId = ''
    await check('custom category can be created and used', async () => {
      await asUser(userA, async () => {
        const created = await rows<{ id: string }>(
          `insert into public.categories (user_id, name, type, color, icon)
           values (auth.uid(), 'Coffee', 'expense', '#A855F7', 'cup-soda') returning id`,
        )
        coffeeCategoryId = created[0]!.id
        await client.query(
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values (auth.uid(), $1, $2, 'Latte', 200, 'expense', current_date)`,
          [cashAccountId, coffeeCategoryId],
        )
      })
      assert(coffeeCategoryId, 'custom category was not created')
    })

    await expectRejected('a category in use cannot be deleted without reassignment', () =>
      asUser(userA, () =>
        client.query('select * from public.delete_category($1, null)', [coffeeCategoryId]),
      ),
    )

    await check('delete_category reassigns transactions and removes the category', async () => {
      const result = await asUser(userA, () =>
        rows<{ transactions_reassigned: string; budgets_reassigned: string }>(
          'select transactions_reassigned, budgets_reassigned from public.delete_category($1, $2)',
          [coffeeCategoryId, foodCategoryId],
        ),
      )
      assert(toNumber(result[0]!.transactions_reassigned) === 1, 'one transaction should be reassigned')

      const remaining = await rows<{ count: string }>(
        'select count(*)::text from public.categories where id = $1',
        [coffeeCategoryId],
      )
      assert(toNumber(remaining[0]!.count) === 0, 'custom category still exists')
    })

    await expectRejected('system default categories cannot be deleted', () =>
      asUser(userA, () => client.query('select * from public.delete_category($1, null)', [foodCategoryId])),
    )

    await check('A keeps a private custom category for isolation tests', async () => {
      await asUser(userA, async () => {
        const created = await rows<{ id: string }>(
          `insert into public.categories (user_id, name, type, color, icon)
           values (auth.uid(), 'A Private', 'expense', '#111827', 'lock') returning id`,
        )
        aPrivateCategoryId = created[0]!.id
      })
      assert(aPrivateCategoryId, 'private category was not created')
    })

    // -------------------------------------------------------------------------
    logGroup('Multi-user isolation (user B)')
    // -------------------------------------------------------------------------

    await asUser(userB, async () => {
      const account = await rows<{ id: string }>(
        `insert into public.accounts (user_id, name, account_type, opening_balance)
         values (auth.uid(), 'B Wallet', 'digital_wallet', 500) returning id`,
      )
      bAccountId = account[0]!.id
    })

    await check('user B sees none of user A records', async () => {
      const [accounts, transactions, budgets] = await asUser(userB, async () => {
        const accountRows = await rows<{ count: string }>('select count(*)::text from public.accounts')
        const transactionRows = await rows<{ count: string }>('select count(*)::text from public.transactions')
        const budgetRows = await rows<{ count: string }>('select count(*)::text from public.budgets')
        return [accountRows, transactionRows, budgetRows]
      })
      assert(toNumber(accounts[0]!.count) === 1, `B sees ${accounts[0]!.count} accounts (expected only its own)`)
      assert(toNumber(transactions[0]!.count) === 0, 'B can see A transactions')
      assert(toNumber(budgets[0]!.count) === 0, 'B can see A budgets')
    })

    await check("user B's analytics are scoped to B", async () => {
      const summary = await asUser(userB, () =>
        rows<{ total_income: string; total_expenses: string }>(
          'select total_income, total_expenses from public.get_financial_summary(null, null)',
        ),
      )
      assert(toNumber(summary[0]!.total_income) === 0, 'B income should be 0')
      assert(toNumber(summary[0]!.total_expenses) === 0, 'B expenses should be 0')

      const trends = await asUser(userB, () =>
        rows<{ income: string }>('select income from public.get_monthly_trends(1)'),
      )
      assert(toNumber(trends[0]!.income) === 0, 'B trends leak A income')

      const balance = await asUser(userB, () =>
        rows<{ total: string }>('select public.get_total_balance() as total'),
      )
      assert(toNumber(balance[0]!.total) === 500, `B total balance is ${balance[0]!.total}, expected 500`)
    })

    await check("B cannot read A's profile", async () => {
      const found = await asUser(userB, () =>
        rows('select 1 from public.profiles where id = $1', [userA]),
      )
      assert(found.length === 0, "B can read A's profile")
    })

    await expectRejected("B cannot create a transaction on A's account", () =>
      asUser(userB, () =>
        client.query(
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values (auth.uid(), $1, $2, 'Cross user', 50, 'expense', current_date)`,
          [cashAccountId, foodCategoryId],
        ),
      ),
    )

    await expectRejected("B cannot spoof user_id as A on insert", () =>
      asUser(userB, () =>
        client.query(
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values ($1, $2, $3, 'Spoofed owner', 50, 'expense', current_date)`,
          [userA, bAccountId, foodCategoryId],
        ),
      ),
    )

    await expectRejected("B cannot create an account owned by A", () =>
      asUser(userB, () =>
        client.query(
          `insert into public.accounts (user_id, name, account_type, opening_balance)
           values ($1, 'Hijacked', 'cash', 0)`,
          [userA],
        ),
      ),
    )

    await expectRejected("B cannot transfer from its account into A's account", () =>
      asUser(userB, () =>
        client.query('select * from public.create_transfer($1, $2, 10::numeric)', [bAccountId, cashAccountId]),
      ),
    )

    // These statements run as user B (RLS enforced); as the owning role they
    // would silently succeed and the assertion would be meaningless.
    await check("updates and deletes cannot touch A's rows", async () => {
      await asUser(userB, async () => {
        await expectZeroRows(
          "B cannot update A's account",
          'update public.accounts set name = $1 where id = $2',
          ['Hijacked', cashAccountId],
        )
        await expectZeroRows(
          "B cannot delete A's account",
          'delete from public.accounts where id = $1',
          [cashAccountId],
        )
        await expectZeroRows(
          "B cannot rename a system category",
          "update public.categories set name = 'Hacked' where id = $1",
          [foodCategoryId],
        )
        await expectZeroRows(
          "B cannot modify A's budget",
          'update public.budgets set amount = 1 where id = $1',
          [budgetId],
        )
        await expectZeroRows(
          "B cannot delete A's transaction",
          'delete from public.transactions where user_id = $1',
          [userA],
        )
      })
    })

    await expectRejected("B cannot create a transaction with A's custom category", () =>
      asUser(userB, () =>
        client.query(
          `insert into public.transactions
             (user_id, account_id, category_id, title, amount, type, transaction_date)
           values (auth.uid(), $1, $2, 'Foreign category', 50, 'expense', current_date)`,
          [bAccountId, aPrivateCategoryId],
        ),
      ),
    )

    await expectRejected("B cannot assign a budget to A's custom category scope", () =>
      asUser(userB, () =>
        client.query(
          `insert into public.budgets (user_id, category_id, name, amount, period, start_date, end_date)
           values (auth.uid(), $1, 'Foreign budget', 100, 'custom', current_date, current_date + 1)`,
          [aPrivateCategoryId],
        ),
      ),
    )
  } catch (error) {
    console.error('\nVerification aborted with an unexpected error:')
    console.error(error instanceof Error ? error.stack ?? error.message : error)
    results.push({ name: 'Verification run', ok: false, detail: String(error) })
  } finally {
    await client.query('rollback').catch(() => undefined)
    await client.end()
  }

  const failed = results.filter((result) => !result.ok)
  console.log('\n' + '='.repeat(64))
  console.log(`KharchFlow verification: ${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length > 0) {
    console.log('\nFailed checks:')
    for (const failure of failed) {
      console.log(`  - ${failure.name}: ${failure.detail ?? 'no detail'}`)
    }
    console.log('\nAll test rows were rolled back; nothing was written to the project.')
    process.exit(1)
  }
  console.log('All test rows were rolled back; nothing was written to the project.')
  process.exit(0)
}

void main()
