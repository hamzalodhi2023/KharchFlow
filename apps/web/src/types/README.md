# Generated database types

`database.types.ts` in this folder is **generated from the live Supabase
schema**, then extended by hand for the parts of the schema that exist in
`supabase/migrations/` but not yet in the remote project:

```bash
# after `npx supabase link --project-ref <project-ref>`
npm run db:types

# or without linking, using the project id
SUPABASE_PROJECT_ID=<project-ref> npm run db:types:project
```

Keep it regenerated after every migration. The file is committed so CI and the
frontend typecheck can run without Supabase credentials.

## Hand-extended entries

Regeneration overwrites the whole file, so re-apply these entries afterwards.
Each one is a schema object that the client already handles at runtime — the
entry exists so the call sites typecheck without `as never` casts.

| Entry | Source | Runtime behaviour until applied |
| --- | --- | --- |
| `accounts.Row/Insert/Update.opening_date` | migration `008_account_opening_date.sql` | the account form validates the date in the browser and reports that the column is not installed |
| `accounts.Relationships` for `opening_date` | migration `008_account_opening_date.sql` | same |
| view `account_balances` columns `opening_date`, `opening_balance` | migration `008_account_opening_date.sql` | balances still come from the previously installed view |
| `Functions.delete_account_with_data` | migration `009_account_delete_with_data.sql` | PostgREST answers `42883`/`PGRST202`, and `deleteAccountWithData` reports that migration 009 is missing instead of deleting anything |

Migrations `008` and `009` are in the repository and are **not** in this
table's remote counterpart yet; applying them needs the project owner's
approval. Everything else in the file is generated output and must not be
edited by hand.
