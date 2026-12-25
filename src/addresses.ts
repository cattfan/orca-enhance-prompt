// Which addresses are the person's own: this machine, or a machine on their own network. Told by the
// address alone (no name is looked up), for the panel and the worker alike.

/** Names that stand for a network of one's own: no public name ends in them. */
const OWN_NETWORK_SUFFIXES = ['.localhost', '.local', '.lan', '.home', '.home.arpa', '.internal', '.intranet', '.corp', '.ts.net']

function ipv4(host: string): number[] | null {
  const parts = host.split('.')
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null
  const bytes = parts.map(Number)
  return bytes.every((byte) => byte <= 255) ? bytes : null
}

/** The IPv4 address an IPv4-mapped IPv6 address carries (`::ffff:c0a8:105`), else null. */
function mappedIpv4(host: string): number[] | null {
  const match = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
  if (!match) return null
  const [high, low] = [parseInt(match[1], 16), parseInt(match[2], 16)]
  return [high >> 8, high & 255, low >> 8, low & 255]
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '')
  } catch {
    return null
  }
}

/** This machine: `localhost`, a name under `.localhost`, 127.0.0.0/8 or ::1. */
export function isThisMachineHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (name === 'localhost' || name.endsWith('.localhost') || name === '::1') return true
  const bytes = ipv4(name) ?? mappedIpv4(name)
  return bytes !== null && bytes[0] === 127
}

/**
 * This machine, or one on the person's own network: a private IPv4 address (10/8, 172.16/12,
 * 192.168/16), link-local (169.254/16, fe80::/10), the shared range VPNs such as Tailscale use
 * (100.64/10), an IPv6 unique local address (fc00::/7), a name without a dot (`gpu-box`) or a name
 * under a suffix no public name has (`.local`, `.lan`, `.home.arpa`, `.internal`, `.ts.net`…).
 */
export function isOwnNetworkHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (!name) return false
  if (isThisMachineHost(name)) return true
  const bytes = ipv4(name) ?? mappedIpv4(name)
  if (bytes) {
    const [a, b] = bytes
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
  }
  if (name.includes(':')) return /^f[cd][0-9a-f]{0,2}:/.test(name) || /^fe[89ab][0-9a-f]?:/.test(name)
  if (!name.includes('.')) return true
  return OWN_NETWORK_SUFFIXES.some((suffix) => name.endsWith(suffix))
}

/** Whether a URL points at this machine. False for one that is not a URL. */
export function isThisMachineUrl(url: string): boolean {
  const host = hostOf(url)
  return host !== null && isThisMachineHost(host)
}

/** Whether a URL points at this machine or at a machine on the person's own network. False for one that is not a URL. */
export function isOwnNetworkUrl(url: string): boolean {
  const host = hostOf(url)
  return host !== null && isOwnNetworkHost(host)
}
