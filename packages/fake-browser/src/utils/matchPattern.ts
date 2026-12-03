const ALL_URLS_PROTOCOLS = new Set(['http', 'https', 'file', 'ftp', 'urn', 'ws', 'wss']);
const WILDCARD_PROTOCOLS = new Set(['http', 'https', 'ws', 'wss']);

const DEFAULT_PORTS: Record<string, string> = {
  http: '80',
  https: '443',
  ws: '80',
  wss: '443',
  ftp: '21',
};

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function isValidPortPattern(port: string): boolean {
  if (port === '*') return true;
  if (!/^\d+$/.test(port)) return false;
  return Number(port) <= 65535;
}

function splitHostAndPort(hostPattern: string): { hostname: string; port?: string } | null {
  // Handle IPv6 literals like `[::1]`, `[::1]:8080`, or `[::1]:*`
  if (hostPattern.startsWith('[')) {
    const closeBracketIndex = hostPattern.indexOf(']');
    if (closeBracketIndex === -1) return null;
    const hostname = hostPattern.slice(0, closeBracketIndex + 1);
    const rest = hostPattern.slice(closeBracketIndex + 1);
    if (rest === '') return { hostname };
    if (!rest.startsWith(':')) return null;
    const port = rest.slice(1);
    if (!isValidPortPattern(port)) return null;
    return { hostname, port };
  }

  if (hostPattern.includes('[') || hostPattern.includes(']')) return null;

  const colonIndex = hostPattern.indexOf(':');
  if (colonIndex !== -1) {
    if (hostPattern.indexOf(':', colonIndex + 1) !== -1) return null;
    const hostname = hostPattern.slice(0, colonIndex);
    const port = hostPattern.slice(colonIndex + 1);
    if (!isValidPortPattern(port)) return null;
    return { hostname, port };
  }
  return { hostname: hostPattern };
}

function canonicalizeHostname(hostname: string): string | null {
  if (!hostname || /[\s@/\\?#]/.test(hostname)) return null;
  try {
    const parsed = new URL(`http://${hostname}/`);
    if (parsed.username || parsed.password || parsed.port) return null;
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

function matchesHost(patternHost: string, parsedUrl: URL, scheme: string): boolean {
  if (scheme === 'file') {
    if (patternHost === '' || patternHost === '*') return true;
    if (patternHost.toLowerCase() === 'localhost') return parsedUrl.hostname === '';
    const canonicalPatternHost = canonicalizeHostname(patternHost);
    return (
      canonicalPatternHost != null && parsedUrl.hostname.toLowerCase() === canonicalPatternHost
    );
  }

  const parsedHost = splitHostAndPort(patternHost);
  if (!parsedHost || parsedHost.hostname === '') return false;

  if (parsedHost.port != null && parsedHost.port !== '*') {
    const urlProtocol = parsedUrl.protocol.slice(0, -1).toLowerCase();
    const actualPort = parsedUrl.port || DEFAULT_PORTS[urlProtocol] || '';
    if (actualPort !== parsedHost.port) return false;
  }

  const targetHostname = parsedUrl.hostname.toLowerCase();

  if (parsedHost.hostname === '*') return true;

  if (parsedHost.hostname.startsWith('*.')) {
    const rawBaseDomain = parsedHost.hostname.slice(2);
    if (!rawBaseDomain || rawBaseDomain.includes('*')) return false;
    const baseDomain = canonicalizeHostname(rawBaseDomain);
    if (!baseDomain) return false;
    return targetHostname === baseDomain || targetHostname.endsWith(`.${baseDomain}`);
  }

  if (parsedHost.hostname.includes('*')) return false;

  const canonicalPatternHost = canonicalizeHostname(parsedHost.hostname);
  if (!canonicalPatternHost) return false;

  return targetHostname === canonicalPatternHost;
}

/**
 * Check whether a URL matches a browser extension match pattern (as used in `webRequest`
 * `RequestFilter.urls`).
 */
export function matchesUrlPattern(pattern: string, url: string): boolean {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return pattern === '<all_urls>' || pattern === url;
  }

  const urlProtocol = parsedUrl.protocol.slice(0, -1).toLowerCase();

  if (pattern === '<all_urls>') {
    return ALL_URLS_PROTOCOLS.has(urlProtocol);
  }

  const match = /^([^:]+):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!match) return false;

  const [, rawScheme, patternHost, patternPath] = match;
  const scheme = rawScheme.toLowerCase();

  if (scheme === '*') {
    if (!WILDCARD_PROTOCOLS.has(urlProtocol)) return false;
  } else if (scheme !== urlProtocol) {
    return false;
  }

  if (!matchesHost(patternHost, parsedUrl, scheme)) return false;

  const urlWithoutHash = url.split('#', 1)[0];
  const hasEmptyQuery = parsedUrl.search === '' && urlWithoutHash.endsWith('?');
  const targetPath = `${parsedUrl.pathname}${parsedUrl.search}${hasEmptyQuery ? '?' : ''}`;
  return wildcardToRegex(patternPath).test(targetPath);
}
