import { z } from 'zod'
import pino from 'pino'

const id = z.string().regex(/^[1-9]\d{16,19}$/)
export const runtime = z.object({
  DISCORD_TOKEN: z.string().trim().min(1).regex(/^\S+$/),
  DATABASE_PATH: z.string().trim().min(1).default('./data/suzu.sqlite'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info')
})
export const registration = runtime.extend({ APPLICATION_ID: id, GUILD_ID: id })

export function readConfig<T>(schema: z.ZodType<T>): T {
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    console.error('Revise as variáveis', parsed.error.issues.map(i => i.path.join('.')))
    process.exit(1)
  }
  return parsed.data
}

export function logger(level: string) {
  return pino({ level, base: undefined, redact: ['token', 'authorization', 'DISCORD_TOKEN'] })
}

// Erros HTTP podem conter cabeçalhos, URLs e conteúdo da interação.
export function failure(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null
  return { code: typeof code === 'number' ? code : undefined,
    kind: error instanceof TypeError ? 'TypeError' : 'Error' }
}
