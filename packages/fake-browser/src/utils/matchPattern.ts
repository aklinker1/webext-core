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

function splitHostAndPort(hostPattern: string): { hostname: string; port?: string } {
  // Handle IPv6 literals like `[::1]` or `[::1]:8080`
  if (hostPattern.startsWith('[')) {
    const closeBracketIndex = hostPattern.indexOf(']');
    if (closeBracketIndex === -1) return { hostname: hostPattern };
    const hostname = hostPattern.slice(0, closeBracketIndex + 1);
    const rest = hostPattern.slice(closeBracketIndex + 1);
    if (rest.startsWith(':')) return { hostname, port: rest.slice(1) };
    return { hostname };
  }

  const colonIndex = hostPattern.lastIndexOf(':');
  if (colonIndex !== -1) {
    return {
      hostname: hostPattern.slice(0, colonIndex),
      port: hostPattern.slice(colonIndex + 1),
    };
  }
  return { hostname: hostPattern };
}

function matchesHost(patternHost: string, parsedUrl: URL, scheme: string): boolean {
  if (scheme === 'file') {
    if (patternHost === '' || patternHost === '*') return true;
    return parsedUrl.hostname.toLowerCase() === patternHost.toLowerCase();
  }

  if (patternHost === '') return false;
  if (patternHost === '*') return true;

  const { hostname: patternHostname, port: patternPort } = splitHostAndPort(patternHost);

  if (patternPort != null) {
    const urlProtocol = parsedUrl.protocol.slice(0, -1);
    const actualPort = parsedUrl.port || DEFAULT_PORTS[urlProtocol] || '';
    if (actualPort !== patternPort) return false;
  }

  const targetHostname = parsedUrl.hostname.toLowerCase();

  if (patternHostname === '*') return true;

  if (patternHostname.startsWith('*.')) {
    const baseDomain = patternHostname.slice(2).toLowerCase();
    if (!baseDomain || baseDomain.includes('*')) return false;
    return targetHostname === baseDomain || targetHostname.endsWith(`.${baseDomain}`);
  }

  if (patternHostname.includes('*')) return false;

  return targetHostname === patternHostname.toLowerCase();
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

  const targetPath = `${parsedUrl.pathname}${parsedUrl.search}`;
  return wildcardToRegex(patternPath).test(targetPath);
}
