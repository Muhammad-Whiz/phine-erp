import { PrismaClient } from '@prisma/client'
import { PrismaNeonHTTP } from '@prisma/adapter-neon'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Cloudflare Workers / edge-safe Prisma: driver adapter over the
// Neon serverless HTTP driver — same Neon Postgres, zero data change.
function build(): PrismaClient {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) {
    throw new Error('DATABASE_URL is not set')
  }
  // Neon HTTP driver (fetch-based — native fit for Workers; the ERP uses no interactive transactions).
  const adapter = new PrismaNeonHTTP(url)
  return new PrismaClient({ adapter, log: ['error', 'warn'] })
}

// Lazy construction: Workers populate process.env from bindings per
// request, so we must not build the client at module-init time. The
// Proxy resolves the real client on first property access instead.
function lazyDb(): PrismaClient {
  const cached = globalForPrisma.prisma
  if (cached) return cached
  const client = build()
  globalForPrisma.prisma = client
  return client
}

export const db = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const real = lazyDb() as unknown as Record<string | symbol, unknown>
    const value = real[prop]
    if (typeof value === 'function') {
      return (value as (...args: unknown[]) => unknown).bind(real)
    }
    return value
  },
}) as PrismaClient
