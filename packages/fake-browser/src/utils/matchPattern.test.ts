import { describe, expect, it } from 'bun:test';

import { matchesUrlPattern } from './matchPattern';

describe('matchesUrlPattern', () => {
  describe('<all_urls>', () => {
    it.each([
      'http://example.com/',
      'https://example.com/path?foo=bar',
      'ws://sockets.example.com/',
      'wss://sockets.example.com/live',
      'ftp://files.example.com/archive.zip',
      'file:///Users/test/index.html',
      'urn:isbn:0451450523',
    ])('should match %s', (url) => {
      expect(matchesUrlPattern('<all_urls>', url)).toBe(true);
    });

    it.each(['resource://a/b/c/', 'ftps://files.example.com/', 'about:blank'])(
      'should not match %s',
      (url) => {
        expect(matchesUrlPattern('<all_urls>', url)).toBe(false);
      },
    );
  });

  describe('scheme matching', () => {
    it('should match http, https, ws, and wss with * scheme', () => {
      expect(matchesUrlPattern('*://example.com/*', 'http://example.com/a')).toBe(true);
      expect(matchesUrlPattern('*://example.com/*', 'https://example.com/a')).toBe(true);
      expect(matchesUrlPattern('*://example.com/*', 'ws://example.com/a')).toBe(true);
      expect(matchesUrlPattern('*://example.com/*', 'wss://example.com/a')).toBe(true);
      expect(matchesUrlPattern('*://example.com/*', 'ftp://example.com/a')).toBe(false);
      expect(matchesUrlPattern('*://example.com/*', 'file:///example.com/a')).toBe(false);
    });

    it('should match exact schemes including file, ftp, and extension URLs', () => {
      expect(matchesUrlPattern('https://example.com/*', 'https://example.com/a')).toBe(true);
      expect(matchesUrlPattern('https://example.com/*', 'http://example.com/a')).toBe(false);
      expect(matchesUrlPattern('file:///foo*', 'file:///foo/bar.html')).toBe(true);
      expect(matchesUrlPattern('file:///foo*', 'file:///bar/foo.html')).toBe(false);
      expect(matchesUrlPattern('ftp://files.example.com/*', 'ftp://files.example.com/a')).toBe(
        true,
      );
      expect(
        matchesUrlPattern('chrome-extension://abcdef/*', 'chrome-extension://abcdef/popup.html'),
      ).toBe(true);
    });
  });

  describe('host matching', () => {
    it('should match wildcard subdomains and apex domain for *.host', () => {
      expect(matchesUrlPattern('*://*.example.com/*', 'https://example.com/')).toBe(true);
      expect(matchesUrlPattern('*://*.example.com/*', 'https://api.example.com/v1')).toBe(true);
      expect(matchesUrlPattern('*://*.example.com/*', 'https://a.b.example.com/v1')).toBe(true);
      expect(matchesUrlPattern('*://*.example.com/*', 'https://notexample.com/')).toBe(false);
      expect(matchesUrlPattern('*://*.example.com/*', 'https://example.org/')).toBe(false);
    });

    it('should match any host for *', () => {
      expect(matchesUrlPattern('https://*/*', 'https://example.com/foo')).toBe(true);
      expect(matchesUrlPattern('https://*/*', 'https://sub.domain.org/bar')).toBe(true);
    });

    it('should match host regardless of port when pattern omits port', () => {
      expect(matchesUrlPattern('http://localhost/*', 'http://localhost:3000/test.html')).toBe(true);
      expect(matchesUrlPattern('http://127.0.0.1/*', 'http://127.0.0.1:8080/api')).toBe(true);
    });

    it('should match port when pattern explicitly includes a port', () => {
      expect(matchesUrlPattern('http://localhost:3000/*', 'http://localhost:3000/test')).toBe(true);
      expect(matchesUrlPattern('http://localhost:3000/*', 'http://localhost:4000/test')).toBe(
        false,
      );
      expect(matchesUrlPattern('https://example.com:443/*', 'https://example.com/')).toBe(true);
    });

    it('should support wildcard port patterns (:* )', () => {
      expect(matchesUrlPattern('http://localhost:*/*', 'http://localhost:3000/api')).toBe(true);
      expect(matchesUrlPattern('http://localhost:*/*', 'http://localhost/api')).toBe(true);
      expect(matchesUrlPattern('*://*:*/*', 'https://example.com/a')).toBe(true);
      expect(matchesUrlPattern('http://[::1]:*/*', 'http://[::1]:8080/api')).toBe(true);
    });

    it('should support IPv6 hosts, canonicalized IPv6, IDN hosts, and file://localhost', () => {
      expect(matchesUrlPattern('http://[::1]/*', 'http://[::1]:8080/api')).toBe(true);
      expect(matchesUrlPattern('http://[::1]:8080/*', 'http://[::1]:8080/api')).toBe(true);
      expect(matchesUrlPattern('http://[::1]:8080/*', 'http://[::1]:9090/api')).toBe(false);
      expect(matchesUrlPattern('http://[2001:0db8::1]/*', 'http://[2001:0db8::1]/api')).toBe(true);
      expect(matchesUrlPattern('http://[0:0:0:0:0:0:0:1]/*', 'http://[::1]/api')).toBe(true);
      expect(matchesUrlPattern('https://münchen.de/*', 'https://münchen.de/foo')).toBe(true);
      expect(matchesUrlPattern('https://*.münchen.de/*', 'https://sub.münchen.de/foo')).toBe(true);
      expect(matchesUrlPattern('file://localhost/foo/bar', 'file://localhost/foo/bar')).toBe(true);
      expect(matchesUrlPattern('file://localhost/foo/bar', 'file:///foo/bar')).toBe(true);
    });
  });

  describe('path and query matching', () => {
    it('should support wildcards in paths and query strings while ignoring fragments', () => {
      expect(
        matchesUrlPattern('https://*.google.com/foo*bar', 'https://www.google.com/foo/baz/bar'),
      ).toBe(true);
      expect(
        matchesUrlPattern('https://*.google.com/foo*bar', 'https://docs.google.com/foobar'),
      ).toBe(true);
      expect(matchesUrlPattern('https://example.com/path', 'https://example.com/path')).toBe(true);
      expect(matchesUrlPattern('https://example.com/path', 'https://example.com/path?foo=1')).toBe(
        false,
      );
      expect(
        matchesUrlPattern('https://example.com/path?foo=*', 'https://example.com/path?foo=1'),
      ).toBe(true);
      expect(matchesUrlPattern('https://example.com/path?*', 'https://example.com/path?')).toBe(
        true,
      );
      expect(matchesUrlPattern('https://example.com/path?', 'https://example.com/path?')).toBe(
        true,
      );
      expect(matchesUrlPattern('https://example.com/path?', 'https://example.com/path?#sec')).toBe(
        true,
      );
      expect(
        matchesUrlPattern('https://example.com/a/b/', 'https://example.com/a/b/#section'),
      ).toBe(true);
      expect(
        matchesUrlPattern('https://example.com/*/b/*/', 'https://example.com/a/b/c/?foo=/'),
      ).toBe(true);
      expect(
        matchesUrlPattern('https://example.com/*/b/*/', 'https://example.com/a/b/c/?foo=bar'),
      ).toBe(false);
    });
  });

  describe('invalid patterns and URLs', () => {
    it.each([
      '',
      '*',
      '*://*',
      'https://example.com',
      'https://foo*.example.com/*',
      'invalid',
      'http://[::1]garbage/*',
      'http://[::1]foo:9999/*',
      'http://[::1/*',
      'chrome-extension://abcdef:/*',
      'http://example.com:abc/*',
      'http://:8080/*',
    ])('should return false for malformed pattern "%s"', (pattern) => {
      expect(matchesUrlPattern(pattern, 'https://example.com/')).toBe(false);
      expect(matchesUrlPattern(pattern, 'http://[::1]/')).toBe(false);
      expect(matchesUrlPattern(pattern, 'http://[::1]:8080/')).toBe(false);
      expect(matchesUrlPattern(pattern, 'chrome-extension://abcdef/popup.html')).toBe(false);
    });

    it('should handle non-parseable URLs gracefully', () => {
      expect(matchesUrlPattern('<all_urls>', 'not-a-valid-url')).toBe(true);
      expect(matchesUrlPattern('not-a-valid-url', 'not-a-valid-url')).toBe(true);
      expect(matchesUrlPattern('https://example.com/*', 'not-a-valid-url')).toBe(false);
    });
  });
});
