import {
  registerDecorator,
  type ValidationOptions,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * A user-supplied base URL is an authenticated server-side egress primitive. This
 * feature is dual-use on purpose: a local Ollama or a self-hosted endpoint must
 * keep working, so we deliberately ALLOW localhost and private ranges. The
 * realistic, high-value defense is narrow: require http(s), reject embedded
 * credentials, and block only cloud-metadata endpoints.
 *
 * Residual SSRF (DNS rebinding, redirect-to-internal) is not mitigated here and is
 * documented as a known limitation in the README.
 */
const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254', // AWS / Azure / GCP / DigitalOcean / Oracle / OpenStack
  '100.100.100.200', // Alibaba Cloud
  'metadata.google.internal',
  'metadata',
  'fd00:ec2::254',
]);

function isLinkLocalIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!match) return false;
  return Number(match[1]) === 169 && Number(match[2]) === 254;
}

function isBlockedIpv4(host: string): boolean {
  return BLOCKED_METADATA_HOSTS.has(host) || isLinkLocalIpv4(host);
}

/**
 * Expand any IPv6 literal (including `::` compression and a trailing IPv4
 * dotted-quad) into 8 numeric hextets, or null if it is not a parseable IPv6.
 */
function ipv6ToHextets(host: string): number[] | null {
  if (!host.includes(':') || !/^[0-9a-f:.]+$/.test(host)) return null;

  let s = host;
  // Rewrite a trailing IPv4 dotted-quad (e.g. ::ffff:169.254.169.254) as two hextets.
  const v4 = s.match(/^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const octets = [v4[2], v4[3], v4[4], v4[5]].map(Number);
    if (octets.some((n) => n > 255)) return null;
    const g1 = ((octets[0] << 8) | octets[1]).toString(16);
    const g2 = ((octets[2] << 8) | octets[3]).toString(16);
    s = `${v4[1]}${g1}:${g2}`;
  } else if (s.includes('.')) {
    return null;
  }

  const halves = s.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 ? (halves[1] ? halves[1].split(':') : []) : null;

  let groups: string[];
  if (right === null) {
    groups = left;
  } else {
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  }
  if (groups.length !== 8) return null;

  const hextets = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return hextets.some(Number.isNaN) ? null : hextets;
}

/**
 * The IPv4 embedded in an IPv4-mapped (::ffff:a.b.c.d) or IPv4-compatible
 * (::a.b.c.d) IPv6 literal, as a dotted quad. These route to the embedded IPv4 on
 * a dual-stack host, so the metadata/link-local checks must see through them.
 */
function embeddedIpv4(hextets: number[]): string | null {
  const headIsZero = hextets.slice(0, 5).every((h) => h === 0);
  const mapped = headIsZero && hextets[5] === 0xffff;
  const compatible = headIsZero && hextets[5] === 0;
  if (!mapped && !compatible) return null;
  return [hextets[6] >> 8, hextets[6] & 0xff, hextets[7] >> 8, hextets[7] & 0xff].join('.');
}

export function isSafeProviderUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  // Reject http://user:pass@host credential smuggling / parser confusion.
  if (url.username !== '' || url.password !== '') return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (BLOCKED_METADATA_HOSTS.has(host)) return false;
  if (isLinkLocalIpv4(host)) return false;

  // An IPv4-mapped/compatible IPv6 literal is just an alternate encoding of an
  // IPv4 address, so re-check the embedded IPv4 against the same rules.
  const hextets = ipv6ToHextets(host);
  if (hextets) {
    const v4 = embeddedIpv4(hextets);
    if (v4 && isBlockedIpv4(v4)) return false;
  }
  return true;
}

@ValidatorConstraint({ name: 'isSafeProviderUrl', async: false })
export class IsSafeProviderUrlConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isSafeProviderUrl(value);
  }

  defaultMessage(): string {
    return 'baseUrl must be an http(s) URL with no embedded credentials and not a cloud metadata endpoint';
  }
}

export function IsSafeProviderUrl(options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options,
      constraints: [],
      validator: IsSafeProviderUrlConstraint,
    });
  };
}
