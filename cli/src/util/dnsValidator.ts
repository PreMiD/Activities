import { resolve as resolveDns } from 'node:dns/promises'
import { setTimeout } from 'node:timers/promises'

export interface DnsCheckResult {
  domain: string
  valid: boolean
  inconclusive?: boolean
  error?: string
  message?: string
  aRecords?: number
  aaaaRecords?: number
}

/**
 * Sanitize domain: remove protocols, paths, ports, query params
 */
export function sanitizeDomain(url: string): string {
  // Remove protocols (https://, http://, etc.)
  let domain = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')

  // Remove paths, query params, fragments
  domain = domain.split('/')[0].split('?')[0].split('#')[0]

  // Remove port numbers
  domain = domain.split(':')[0]

  // Trim whitespace
  return domain.trim()
}

/**
 * Validate domain format
 */
export function isValidDomain(domain: string): boolean {
  // Ignore localhost and local domains
  if (
    domain === 'localhost'
    || domain.endsWith('.localhost')
    || domain.endsWith('.local')
  ) {
    return false
  }

  // Ignore localhost IP addresses
  if (
    domain === '127.0.0.1'
    || domain.startsWith('127.')
    || domain === '::1'
    || domain === '0.0.0.0'
  ) {
    return false
  }

  // Ignore all IP addresses (IPv4 and IPv6)
  if (
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(domain)
    || /^[0-9a-f:]+$/i.test(domain)
  ) {
    return false
  }

  // Basic domain validation regex
  const domainRegex
    = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i

  return (
    domain.length > 0
    && domain.length <= 253
    && domainRegex.test(domain)
    && domain.includes('.') // Must have at least one dot
  )
}

/**
 * Check domain DNS with retry logic
 * A domain is only invalid if both lookups definitively answer that there are no records
 */
export async function checkDomainDns(
  domain: string,
  maxRetries = 3,
): Promise<DnsCheckResult> {
  const delays = [1000, 3000, 5000] // Progressive backoff: 1s, 3s, 5s

  for (let attempt = 0; ; attempt++) {
    // Check for both A and AAAA records
    const lookups = await Promise.allSettled([
      resolveDns(domain, 'A'),
      resolveDns(domain, 'AAAA'),
    ])

    const [aRecords, aaaaRecords] = lookups.map(lookup =>
      lookup.status === 'fulfilled'
        ? lookup.value.length
        : 0,
    )

    // Consider valid if EITHER A or AAAA records exist
    if (aRecords || aaaaRecords) {
      return {
        domain,
        valid: true,
        aRecords,
        aaaaRecords,
      }
    }

    const codes: string[] = lookups.flatMap(lookup =>
      lookup.status === 'rejected'
        ? [lookup.reason?.code || 'UNKNOWN']
        : [],
    )

    // SERVFAIL, timeout, refused etc. say nothing about whether the domain exists
    const failure = codes.find(code => code !== 'ENOTFOUND' && code !== 'ENODATA')

    if (failure) {
      if (attempt < maxRetries - 1) {
        await setTimeout(delays[attempt])
        continue
      }

      return {
        domain,
        valid: true,
        inconclusive: true,
        error: failure,
        message: `Lookup inconclusive (${failure}), keeping URL`,
      }
    }

    if (codes.includes('ENOTFOUND')) {
      return {
        domain,
        valid: false,
        error: 'ENOTFOUND',
        message: 'Domain does not exist',
      }
    }

    return {
      domain,
      valid: false,
      error: 'NO_RECORDS',
      message: 'Domain exists but has no A or AAAA records',
    }
  }
}
