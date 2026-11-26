// Minimal ambient types for pg-query-emscripten (ships no .d.ts).
// Only the surface used by scripts/check-sql.ts is described.

declare module 'pg-query-emscripten' {
  interface ParseError {
    message?: string
    cursorpos?: number
  }

  interface ParseResult {
    error?: ParseError
  }

  class PgQueryModule {
    constructor()
    parse(sql: string): ParseResult
  }

  export default PgQueryModule
}
