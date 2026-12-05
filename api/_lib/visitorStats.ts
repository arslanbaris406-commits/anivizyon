import crypto from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { HAS_UPSTASH, UPSTASH_TOKEN, UPSTASH_URL } from './communityStore.ts'
import {
  getClientIp,
  getIstanbulDateKey,
  hashVoterIdentity,
  isLikelyBot,
} from './security.ts'

export interface VisitorStatsSummary {
  storage: 'upstash-redis' | 'memory'
  todayKey: string
  todayUnique: number
  yesterdayUnique: number
  totalUnique: number
  last7Days: Array<{ date: string; count: number }>
}

const memAllVisitors = new Set<string>()
const memDailyVisitors = new Map<string, Set<string>>()
let memFounderClaimed = false

async function redisPipeline(commands: Array<Array<string | number>>): Promise<unknown[] | null> {
  if (!HAS_UPSTASH) return null
  try {
    const res = await fetch(`${UPSTASH_URL}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null
    const json = (await res.json()) as Array<{ result?: unknown }>
    return json.map((item) => item?.result ?? null)
  } catch {
    return null
  }
}

function buildIpVisitorHash(req: IncomingMessage): string {
  const ip = getClientIp(req)
  const ua = (req.headers['user-agent'] || '').slice(0, 80)
  return hashVoterIdentity(`ip:${ip}:${ua}`)
}

export async function claimFounderSlot(): Promise<boolean> {
  if (HAS_UPSTASH) {
    const res = await redisPipeline([['SET', 'anivizyon:founder_claimed', '1', 'NX']])
    if (res) {
      return res[0] === 'OK'
    }
  }
  if (memFounderClaimed) return false
  memFounderClaimed = true
  return true
}

export async function recordUniqueVisit(
  req: IncomingMessage,
  sessionHash: string,
): Promise<{ counted: boolean }> {
  if (isLikelyBot(req.headers['user-agent'])) {
    return { counted: false }
  }

  const today = getIstanbulDateKey(0)
  const visitorKey = buildIpVisitorHash(req) || sessionHash
  const daySetKey = `anivizyon:uv:day:${today}`
  const allSetKey = 'anivizyon:uv:all'

  if (HAS_UPSTASH) {
    const results = await redisPipeline([
      ['SADD', daySetKey, visitorKey],
      ['EXPIRE', daySetKey, 90 * 86400],
      ['SADD', allSetKey, visitorKey],
    ])
    if (results) {
      return { counted: Number(results[0] ?? 0) > 0 }
    }
  }

  let daySet = memDailyVisitors.get(today)
  if (!daySet) {
    daySet = new Set<string>()
    memDailyVisitors.set(today, daySet)
  }
  const isNewToday = !daySet.has(visitorKey)
  daySet.add(visitorKey)
  memAllVisitors.add(visitorKey)
  return { counted: isNewToday }
}

export async function removeFounderFromTodayStats(
  req: IncomingMessage,
  sessionHash: string,
): Promise<void> {
  const today = getIstanbulDateKey(0)
  const visitorKey = buildIpVisitorHash(req) || sessionHash
  if (HAS_UPSTASH) {
    await redisPipeline([
      ['SREM', `anivizyon:uv:day:${today}`, visitorKey],
      ['SREM', 'anivizyon:uv:all', visitorKey],
      ['SREM', `anivizyon:uv:day:${today}`, sessionHash],
      ['SREM', 'anivizyon:uv:all', sessionHash],
    ])
    return
  }
  memDailyVisitors.get(today)?.delete(visitorKey)
  memAllVisitors.delete(visitorKey)
}

export async function getVisitorStatsSummary(): Promise<VisitorStatsSummary> {
  const days = Array.from({ length: 7 }, (_, i) => getIstanbulDateKey(i))

  if (HAS_UPSTASH) {
    const cmds: Array<Array<string | number>> = [
      ['SCARD', 'anivizyon:uv:all'],
      ...days.map((d) => ['SCARD', `anivizyon:uv:day:${d}`]),
    ]
    const results = await redisPipeline(cmds)
    if (results) {
      const totalUnique = Number(results[0] ?? 0)
      const last7Days = days.map((date, idx) => ({
        date,
        count: Number(results[idx + 1] ?? 0),
      }))
      return {
        storage: 'upstash-redis',
        todayKey: days[0],
        todayUnique: last7Days[0]?.count ?? 0,
        yesterdayUnique: last7Days[1]?.count ?? 0,
        totalUnique,
        last7Days,
      }
    }
  }

  const last7Days = days.map((date) => ({
    date,
    count: memDailyVisitors.get(date)?.size ?? 0,
  }))
  return {
    storage: 'memory',
    todayKey: days[0],
    todayUnique: last7Days[0]?.count ?? 0,
    yesterdayUnique: last7Days[1]?.count ?? 0,
    totalUnique: memAllVisitors.size,
    last7Days,
  }
}

export function verifyRecoveryKeyMatch(providedKey: string, expectedKey: string): boolean {
  const a = Buffer.from(providedKey)
  const b = Buffer.from(expectedKey)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}
