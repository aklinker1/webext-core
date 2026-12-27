/**
 * Class for parsing and performing operations on match patterns.
 *
 * @example
 *   const pattern = new MatchPattern('*://google.com/*');
 *
 *   pattern.includes('https://google.com'); // true
 *   pattern.includes('http://youtube.com/watch?v=123'); // false
 */
export class MatchPattern {
  static PROTOCOLS = ['http', 'https', 'file', 'ftp', 'urn', 'ws', 'wss'];

  private protocolMatches: string[];
  private hostnameMatch: string | undefined;
  private pathnameMatch: string | undefined;
  private isAllUrls?: boolean;

  /**
   * Parse a match pattern string. If it is invalid, the constructor will throw an
   * `InvalidMatchPattern` error.
   *
   * @param matchPattern The match pattern to parse.
   */
  constructor(matchPattern: string) {
    if (matchPattern === '<all_urls>') {
      this.isAllUrls = true;
      this.protocolMatches = [...MatchPattern.PROTOCOLS];
      this.hostnameMatch = '*';
      this.pathnameMatch = '*';
    } else {
      const groups = /(.*):\/\/(.*?)(\/.*)/.exec(matchPattern);
      if (groups == null) throw new InvalidMatchPattern(matchPattern, 'Incorrect format');

      const [_, protocol, hostname, pathname] = groups;
      validateProtocol(matchPattern, protocol);
      validateHostname(matchPattern, hostname);
      validatePathname(matchPattern, pathname);

      this.protocolMatches = protocol === '*' ? ['http', 'https', 'ws', 'wss'] : [protocol];
      this.hostnameMatch = hostname;
      this.pathnameMatch = pathname;
    }
  }

  /** Check if a URL is included in a pattern. */
  includes(url: string | URL | Location): boolean {
    const u: URL =
      typeof url === 'string' ? new URL(url) : url instanceof Location ? new URL(url.href) : url;

    if (this.isAllUrls) {
      return !this.isUnknownProtocol(u);
    }

    return !!this.protocolMatches.find((protocol) => {
      if (protocol === 'http') return this.isHttpMatch(u);
      if (protocol === 'https') return this.isHttpsMatch(u);
      if (protocol === 'ws') return this.isWsMatch(u);
      if (protocol === 'wss') return this.isWssMatch(u);
      if (protocol === 'file') return this.isFileMatch(u);
      if (protocol === 'ftp') return this.isFtpMatch(u);
      if (protocol === 'urn') return this.isUrnMatch(u);
    });
  }

  private isHttpMatch(url: URL): boolean {
    return url.protocol === 'http:' && this.isHostPathMatch(url);
  }

  private isHttpsMatch(url: URL): boolean {
    return url.protocol === 'https:' && this.isHostPathMatch(url);
  }

  private isWsMatch(url: URL): boolean {
    return url.protocol === 'ws:' && this.isHostPathMatch(url);
  }

  private isWssMatch(url: URL): boolean {
    return url.protocol === 'wss:' && this.isHostPathMatch(url);
  }

  private isHostPathMatch(url: URL): boolean {
    if (!this.hostnameMatch || !this.pathnameMatch) return false;

    const hostnameMatchRegexs = [
      this.convertPatternToRegex(this.hostnameMatch),
      this.convertPatternToRegex(this.hostnameMatch.replace(/^\*\./, '')),
    ];
    const pathnameMatchRegex = this.convertPatternToRegex(this.pathnameMatch);
    return (
      !!hostnameMatchRegexs.find((regex) => regex.test(url.hostname)) &&
      pathnameMatchRegex.test(url.pathname)
    );
  }

  private isUnknownProtocol(url: URL): boolean {
    return !this.protocolMatches.includes(url.protocol.slice(0, -1));
  }

  private isPathMatch(url: URL): boolean {
    if (!this.pathnameMatch) return false;
    const pathnameMatchRegex = this.convertPatternToRegex(this.pathnameMatch);
    return pathnameMatchRegex.test(url.pathname);
  }

  private isFileMatch(url: URL): boolean {
    return url.protocol === 'file:' && this.isPathMatch(url);
  }

  private isFtpMatch(_url: URL): boolean {
    throw Error('Not implemented: ftp:// pattern matching. Open a PR to add support');
  }

  private isUrnMatch(_url: URL): boolean {
    throw Error('Not implemented: urn:// pattern matching. Open a PR to add support');
  }

  private convertPatternToRegex(pattern: string): RegExp {
    const escaped = this.escapeForRegex(pattern);
    const starsReplaced = escaped.replace(/\\\*/g, '.*');
    return RegExp(`^${starsReplaced}$`);
  }

  private escapeForRegex(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

export class InvalidMatchPattern extends Error {
  constructor(matchPattern: string, reason: string) {
    super(`Invalid match pattern "${matchPattern}": ${reason}`);
  }
}

function validateProtocol(matchPattern: string, protocol: string): void {
  if (!MatchPattern.PROTOCOLS.includes(protocol) && protocol !== '*')
    throw new InvalidMatchPattern(
      matchPattern,
      `${protocol} not a valid protocol (${MatchPattern.PROTOCOLS.join(', ')})`,
    );
}

function validateHostname(matchPattern: string, hostname: string): void {
  if (hostname.includes(':'))
    throw new InvalidMatchPattern(matchPattern, `Hostname cannot include a port`);

  if (hostname.includes('*') && hostname.length > 1 && !hostname.startsWith('*.'))
    throw new InvalidMatchPattern(
      matchPattern,
      `If using a wildcard (*), it must go at the start of the hostname`,
    );
}

function validatePathname(_matchPattern: string, _pathname: string): void {
  return;
}
