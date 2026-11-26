# Generated database types

`database.types.ts` in this folder is generated from the live Supabase schema and
is never written by hand:

```bash
# after `npx supabase link --project-ref <project-ref>`
npm run db:types

# or without linking, using the project id
SUPABASE_PROJECT_ID=<project-ref> npm run db:types:project
```

Keep it regenerated after every migration. The file is committed so CI and the
frontend typecheck can run without Supabase credentials.
