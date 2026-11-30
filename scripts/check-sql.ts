/**
 * Offline SQL syntax check.
 *
 * Parses every migration and seed file with libpg_query (the real PostgreSQL
 * grammar, compiled to WASM). This does not replace applying migrations to the
 * project, but it catches syntax errors before they reach it.
 *
 * PL/pgSQL bodies are stored as opaque strings by the parser, so they are not
 * validated here; `npx supabase db lint --linked` covers those after apply.
 *
 * Usage: npm run check:sql
 */

import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import Module from 'pg-query-emscripten'

interface PgQueryModule {
  parse(sql: string): { error?: { message?: string; cursorpos?: number } }
}

const migrationsDir = path.resolve('supabase/migrations')

const files = (await readdir(migrationsDir))
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => path.join(migrationsDir, file))

files.push(path.resolve('supabase/seed.sql'))

let failures = 0

for (const file of files) {
  const sql = await readFile(file, 'utf8')
  // A fresh WASM instance per file: reusing one leaks parser state across
  // files and aborts on the ninth migration instead of reporting a result.
  const pgQuery = (await new Module()) as PgQueryModule
  const result = pgQuery.parse(sql)
  const label = path.relative(process.cwd(), file)

  if (result.error) {
    failures += 1
    const position = result.error.cursorpos ?? 0
    const before = sql.slice(0, position)
    const line = before.split('\n').length
    const column = position - before.lastIndexOf('\n')
    console.error(`FAIL ${label}:${line}:${column} - ${result.error.message ?? 'syntax error'}`)
  } else {
    console.log(`PASS ${label}`)
  }
}

console.log(`\n${files.length - failures}/${files.length} SQL files parsed successfully.`)

if (failures > 0) process.exit(1)
