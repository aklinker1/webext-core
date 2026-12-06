import { beforeEach, describe, expect, it, vi } from 'bun:test';

import type { Browser } from '@wxt-dev/browser';

import { fakeBrowser } from '..';

function createBaseDetails(
  overrides: Partial<Browser.webRequest.WebRequestDetails> = {},
): Browser.webRequest.WebRequestDetails {
  return {
    documentLifecycle: 'active',
    frameId: 0,
    frameType: 'outermost_frame',
    method: 'GET',
    parentFrameId: -1,
    requestId: 'req-1',
    tabId: 0,
    timeStamp: 1700000000000,
    type: 'xmlhttprequest',
    url: 'https://example.com/api/data',
    ...overrides,
  };
}

const filteredEventNames = [
  'onBeforeRequest',
  'onBeforeSendHeaders',
  'onSendHeaders',
  'onHeadersReceived',
  'onAuthRequired',
  'onResponseStarted',
  'onBeforeRedirect',
  'onCompleted',
  'onErrorOccurred',
] as const;

describe('Fake WebRequest API', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('should expose constants and all webRequest events with trigger and removeAllListeners', () => {
    expect(fakeBrowser.webRequest.MAX_HANDLER_BEHAVIOR_CHANGED_CALLS_PER_10_MINUTES).toBe(20);

    for (const name of [...filteredEventNames, 'onActionIgnored'] as const) {
      const event = fakeBrowser.webRequest[name];
      expect(event.addListener).toBeTypeOf('function');
      expect(event.removeListener).toBeTypeOf('function');
      expect(event.hasListener).toBeTypeOf('function');
      expect(event.hasListeners).toBeTypeOf('function');
      expect(event.removeAllListeners).toBeTypeOf('function');
      expect(event.trigger).toBeTypeOf('function');
    }
  });

  describe('listener registration and removal', () => {
    it('should register, check, and remove listeners', async () => {
      const listener1 = vi.fn();
      const listener2 = vi.fn();
      const filter: Browser.webRequest.RequestFilter = { urls: ['<all_urls>'] };

      expect(fakeBrowser.webRequest.onBeforeRequest.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onBeforeRequest.hasListener(listener1)).toBe(false);

      fakeBrowser.webRequest.onBeforeRequest.addListener(listener1, filter);
      fakeBrowser.webRequest.onBeforeRequest.addListener(listener2, filter);

      expect(fakeBrowser.webRequest.onBeforeRequest.hasListeners()).toBe(true);
      expect(fakeBrowser.webRequest.onBeforeRequest.hasListener(listener1)).toBe(true);
      expect(fakeBrowser.webRequest.onBeforeRequest.hasListener(listener2)).toBe(true);

      fakeBrowser.webRequest.onBeforeRequest.removeListener(listener1);
      expect(fakeBrowser.webRequest.onBeforeRequest.hasListener(listener1)).toBe(false);

      const details = createBaseDetails();
      await fakeBrowser.webRequest.onBeforeRequest.trigger(details);

      expect(listener1).not.toBeCalled();
      expect(listener2).toBeCalledTimes(1);
      expect(listener2).toBeCalledWith(details);
    });

    it('should update filter and extraInfoSpec when re-adding the same listener', async () => {
      const listener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(listener, {
        urls: ['https://old.example.com/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(
        listener,
        { urls: ['https://new.example.com/*'] },
        ['requestBody'],
      );

      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://old.example.com/a' }),
      );
      expect(listener).not.toBeCalled();

      const matchingDetails: Browser.webRequest.OnBeforeRequestDetails = {
        ...createBaseDetails({ url: 'https://new.example.com/a' }),
        requestBody: { formData: { key: ['value'] } },
      };
      await fakeBrowser.webRequest.onBeforeRequest.trigger(matchingDetails);

      expect(listener).toBeCalledTimes(1);
      expect(listener).toBeCalledWith(matchingDetails);
    });

    it('should not be affected by external mutations to filter or extraInfoSpec', async () => {
      const listener = vi.fn();
      const filter: Browser.webRequest.RequestFilter = {
        urls: ['https://example.com/*'],
        types: ['xmlhttprequest'],
      };
      const extraInfoSpec: `${Browser.webRequest.OnBeforeRequestOptions}`[] = ['requestBody'];

      fakeBrowser.webRequest.onBeforeRequest.addListener(listener, filter, extraInfoSpec);

      filter.urls.push('https://other.com/*');
      filter.types!.push('image');
      extraInfoSpec.length = 0;

      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://other.com/img.png', type: 'image' }),
      );
      expect(listener).not.toBeCalled();

      const matchingDetails: Browser.webRequest.OnBeforeRequestDetails = {
        ...createBaseDetails(),
        requestBody: { formData: { a: ['1'] } },
      };
      await fakeBrowser.webRequest.onBeforeRequest.trigger(matchingDetails);
      expect(listener).toBeCalledTimes(1);
      expect(listener).toBeCalledWith(matchingDetails);
    });

    it('should remove all listeners for a single event with removeAllListeners', () => {
      fakeBrowser.webRequest.onBeforeRequest.addListener(vi.fn(), { urls: ['<all_urls>'] });
      fakeBrowser.webRequest.onCompleted.addListener(vi.fn(), { urls: ['<all_urls>'] });

      fakeBrowser.webRequest.onBeforeRequest.removeAllListeners();

      expect(fakeBrowser.webRequest.onBeforeRequest.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onCompleted.hasListeners()).toBe(true);
    });

    it('should throw Not implemented for rule methods', () => {
      expect(() => fakeBrowser.webRequest.onBeforeRequest.addRules([])).toThrow('Not implemented');
      expect(() => fakeBrowser.webRequest.onBeforeRequest.getRules(() => {})).toThrow(
        'Not implemented',
      );
      expect(() => fakeBrowser.webRequest.onBeforeRequest.removeRules()).toThrow('Not implemented');
    });
  });

  describe('RequestFilter matching', () => {
    it('should filter by urls match patterns and ignore invalid patterns', async () => {
      const apiListener = vi.fn();
      const multiUrlListener = vi.fn();
      const emptyUrlListener = vi.fn();
      const invalidPatternListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(apiListener, {
        urls: ['https://*.example.com/api/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(multiUrlListener, {
        urls: ['http://localhost/*', 'https://other.org/v1/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(emptyUrlListener, { urls: [] });
      fakeBrowser.webRequest.onBeforeRequest.addListener(invalidPatternListener, {
        urls: ['not-a-valid-pattern'],
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://sub.example.com/api/users?active=true' }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://other.org/v1/items' }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://unmatched.net/test' }),
      );

      expect(apiListener).toBeCalledTimes(1);
      expect(multiUrlListener).toBeCalledTimes(1);
      expect(emptyUrlListener).not.toBeCalled();
      expect(invalidPatternListener).not.toBeCalled();
    });

    it('should match extension-scheme URLs for <all_urls> and explicit extension patterns', async () => {
      const allUrlsListener = vi.fn();
      const httpWildcardListener = vi.fn();
      const specificExtensionListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(allUrlsListener, {
        urls: ['<all_urls>'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(httpWildcardListener, {
        urls: ['*://*/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(specificExtensionListener, {
        urls: ['chrome-extension://abcdef/*'],
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'chrome-extension://abcdef/chunk.js' }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'moz-extension://1234-5678/background.js' }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://abcdef/chunk.js' }),
      );

      expect(allUrlsListener).toBeCalledTimes(3);
      expect(httpWildcardListener).toBeCalledTimes(1);
      expect(specificExtensionListener).toBeCalledTimes(1);
    });

    it('should filter by resource types', async () => {
      const scriptOrCss = vi.fn();
      const anyType = vi.fn();
      const emptyTypes = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(scriptOrCss, {
        urls: ['<all_urls>'],
        types: ['script', 'stylesheet'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(anyType, { urls: ['<all_urls>'] });
      fakeBrowser.webRequest.onBeforeRequest.addListener(emptyTypes, {
        urls: ['<all_urls>'],
        types: [],
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ type: 'script' }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ type: 'image' }));

      expect(scriptOrCss).toBeCalledTimes(1);
      expect(anyType).toBeCalledTimes(2);
      expect(emptyTypes).not.toBeCalled();
    });

    it('should filter by tabId including 0 and -1', async () => {
      const tab0Listener = vi.fn();
      const tab5Listener = vi.fn();
      const nonTabListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(tab0Listener, {
        urls: ['<all_urls>'],
        tabId: 0,
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(tab5Listener, {
        urls: ['<all_urls>'],
        tabId: 5,
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(nonTabListener, {
        urls: ['<all_urls>'],
        tabId: -1,
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 0 }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 5 }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: -1 }));

      expect(tab0Listener).toBeCalledTimes(1);
      expect(tab5Listener).toBeCalledTimes(1);
      expect(nonTabListener).toBeCalledTimes(1);
    });

    it('should filter by windowId using in-memory tabs and windows', async () => {
      const win = await fakeBrowser.windows.create({ focused: true });
      const tabInNewWin = await fakeBrowser.tabs.create({ windowId: win!.id });

      const defaultWinListener = vi.fn();
      const newWinListener = vi.fn();
      const currentWinListener = vi.fn();
      const noWinListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(defaultWinListener, {
        urls: ['<all_urls>'],
        windowId: 0,
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(newWinListener, {
        urls: ['<all_urls>'],
        windowId: win!.id,
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(currentWinListener, {
        urls: ['<all_urls>'],
        windowId: fakeBrowser.windows.WINDOW_ID_CURRENT,
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(noWinListener, {
        urls: ['<all_urls>'],
        windowId: fakeBrowser.windows.WINDOW_ID_NONE,
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 0 }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ tabId: tabInNewWin.id! }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: -1 }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 999 }));

      expect(defaultWinListener).toBeCalledTimes(1);
      expect(newWinListener).toBeCalledTimes(1);
      expect(currentWinListener).toBeCalledTimes(1);
      expect(noWinListener).toBeCalledTimes(1);
    });

    it('should require all specified RequestFilter fields to match', async () => {
      const listener = vi.fn();
      fakeBrowser.webRequest.onBeforeRequest.addListener(listener, {
        urls: ['https://example.com/api/*'],
        types: ['xmlhttprequest'],
        tabId: 0,
        windowId: 0,
      });

      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails());
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://example.com/other' }),
      );
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ type: 'script' }));
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 2 }));

      expect(listener).toBeCalledTimes(1);
    });
  });

  describe('extraInfoSpec filtering', () => {
    it('should include requestBody on onBeforeRequest only when requested', async () => {
      const withBody = vi.fn();
      const withoutBody = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(withBody, { urls: ['<all_urls>'] }, [
        'requestBody',
      ]);
      fakeBrowser.webRequest.onBeforeRequest.addListener(withoutBody, { urls: ['<all_urls>'] });

      const details: Browser.webRequest.OnBeforeRequestDetails = {
        ...createBaseDetails({ method: 'POST' }),
        requestBody: { formData: { name: ['alice'] } },
      };

      await fakeBrowser.webRequest.onBeforeRequest.trigger(details);

      expect(withBody).toBeCalledWith(details);
      expect(withoutBody.mock.calls[0][0].requestBody).toBeUndefined();
      expect(details.requestBody).toEqual({ formData: { name: ['alice'] } });
    });

    it.each(['onBeforeSendHeaders', 'onSendHeaders'] as const)(
      'should include requestHeaders on %s only when requested',
      async (eventName) => {
        const withHeaders = vi.fn();
        const withoutHeaders = vi.fn();
        const event = fakeBrowser.webRequest[eventName];

        event.addListener(withHeaders, { urls: ['<all_urls>'] }, ['requestHeaders']);
        event.addListener(withoutHeaders, { urls: ['<all_urls>'] });

        const details: Browser.webRequest.OnBeforeSendHeadersDetails = {
          ...createBaseDetails(),
          requestHeaders: [{ name: 'Authorization', value: 'Bearer token' }],
        };

        await event.trigger(details);

        expect(withHeaders.mock.calls[0][0].requestHeaders).toEqual(details.requestHeaders);
        expect(withoutHeaders.mock.calls[0][0].requestHeaders).toBeUndefined();
      },
    );

    it('should filter responseHeaders and securityInfo on onHeadersReceived', async () => {
      const withAll = vi.fn();
      const withSecurityInfoOnly = vi.fn();
      const withNone = vi.fn();

      fakeBrowser.webRequest.onHeadersReceived.addListener(withAll, { urls: ['<all_urls>'] }, [
        'responseHeaders',
        'securityInfoRawDer',
      ]);
      fakeBrowser.webRequest.onHeadersReceived.addListener(
        withSecurityInfoOnly,
        { urls: ['<all_urls>'] },
        ['securityInfo'],
      );
      fakeBrowser.webRequest.onHeadersReceived.addListener(withNone, { urls: ['<all_urls>'] });

      const rawDER = new ArrayBuffer(4);
      const details: Browser.webRequest.OnHeadersReceivedDetails = {
        ...createBaseDetails(),
        statusCode: 200,
        statusLine: 'HTTP/1.1 200 OK',
        responseHeaders: [{ name: 'content-type', value: 'application/json' }],
        securityInfo: {
          state: 'secure',
          certificates: [{ fingerprint: { sha256: 'abc' }, rawDER }],
        },
      };

      await fakeBrowser.webRequest.onHeadersReceived.trigger(details);

      expect(withAll.mock.calls[0][0].responseHeaders).toEqual(details.responseHeaders);
      expect(withAll.mock.calls[0][0].securityInfo?.certificates[0].rawDER).toEqual(rawDER);
      expect(withAll.mock.calls[0][0].securityInfo?.certificates[0].rawDER).not.toBe(rawDER);

      expect(withSecurityInfoOnly.mock.calls[0][0].responseHeaders).toBeUndefined();
      expect(withSecurityInfoOnly.mock.calls[0][0].securityInfo).toEqual({
        state: 'secure',
        certificates: [{ fingerprint: { sha256: 'abc' } }],
      });

      expect(withNone.mock.calls[0][0].responseHeaders).toBeUndefined();
      expect(withNone.mock.calls[0][0].securityInfo).toBeUndefined();
      expect(details.securityInfo?.certificates[0].rawDER).toBe(rawDER);
    });

    it.each([
      ['onResponseStarted', { fromCache: false, statusCode: 200, statusLine: 'HTTP/1.1 200 OK' }],
      [
        'onBeforeRedirect',
        {
          fromCache: false,
          redirectUrl: 'https://example.com/redirected',
          statusCode: 302,
          statusLine: 'HTTP/1.1 302 Found',
        },
      ],
      ['onCompleted', { fromCache: false, statusCode: 200, statusLine: 'HTTP/1.1 200 OK' }],
      [
        'onAuthRequired',
        {
          challenger: { host: 'example.com', port: 443 },
          isProxy: false,
          scheme: 'basic',
          statusCode: 401,
          statusLine: 'HTTP/1.1 401 Unauthorized',
        },
      ],
    ] as const)('should filter responseHeaders on %s', async (eventName, extraDetails) => {
      const responseHeaders = [{ name: 'x-test', value: '1' }];
      const withHeaders = vi.fn();
      const withoutHeaders = vi.fn();
      const event = fakeBrowser.webRequest[eventName] as any;

      event.addListener(withHeaders, { urls: ['<all_urls>'] }, ['responseHeaders']);
      event.addListener(withoutHeaders, { urls: ['<all_urls>'] });

      await event.trigger({ ...createBaseDetails(), ...extraDetails, responseHeaders });

      expect(withHeaders.mock.calls[0][0].responseHeaders).toEqual(responseHeaders);
      expect(withoutHeaders.mock.calls[0][0].responseHeaders).toBeUndefined();
    });
  });

  describe('blocking responses, multiple listeners, and additional events', () => {
    it('should isolate details per listener so in-place header mutations do not affect caller or sibling listeners', async () => {
      const secondListener = vi.fn();

      fakeBrowser.webRequest.onBeforeSendHeaders.addListener(
        (details) => {
          details.requestHeaders![0].value = 'Modified-UA';
          details.requestHeaders!.push({ name: 'X-Injected', value: '1' });
          return { requestHeaders: details.requestHeaders };
        },
        { urls: ['<all_urls>'] },
        ['blocking', 'requestHeaders'],
      );
      fakeBrowser.webRequest.onBeforeSendHeaders.addListener(
        secondListener,
        { urls: ['<all_urls>'] },
        ['requestHeaders'],
      );

      const callerDetails: Browser.webRequest.OnBeforeSendHeadersDetails = {
        ...createBaseDetails(),
        requestHeaders: [{ name: 'User-Agent', value: 'Original-UA' }],
      };

      const responses = await fakeBrowser.webRequest.onBeforeSendHeaders.trigger(callerDetails);

      expect(callerDetails.requestHeaders).toEqual([{ name: 'User-Agent', value: 'Original-UA' }]);
      expect(secondListener.mock.calls[0][0].requestHeaders).toEqual([
        { name: 'User-Agent', value: 'Original-UA' },
      ]);
      expect(secondListener.mock.calls[0][0].requestHeaders).not.toBe(callerDetails.requestHeaders);
      expect(responses[0]).toEqual({
        requestHeaders: [
          { name: 'User-Agent', value: 'Modified-UA' },
          { name: 'X-Injected', value: '1' },
        ],
      });
    });

    it('should return responses from all matching listeners', async () => {
      const cancelListener = vi.fn((): Browser.webRequest.BlockingResponse => ({ cancel: true }));
      const redirectListener = vi.fn(
        (): Browser.webRequest.BlockingResponse => ({
          redirectUrl: 'https://redirect.example.com/',
        }),
      );
      const nonMatchingListener = vi.fn(
        (): Browser.webRequest.BlockingResponse => ({ cancel: false }),
      );

      fakeBrowser.webRequest.onBeforeRequest.addListener(
        cancelListener,
        { urls: ['https://example.com/*'] },
        ['blocking'],
      );
      fakeBrowser.webRequest.onBeforeRequest.addListener(
        redirectListener,
        { urls: ['<all_urls>'] },
        ['blocking'],
      );
      fakeBrowser.webRequest.onBeforeRequest.addListener(
        nonMatchingListener,
        { urls: ['https://other.com/*'] },
        ['blocking'],
      );

      const responses = await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails());

      expect(responses).toEqual([
        { cancel: true },
        { redirectUrl: 'https://redirect.example.com/' },
      ]);
      expect(nonMatchingListener).not.toBeCalled();
    });

    it('should forward asyncCallback on onAuthRequired', async () => {
      const asyncCallback = vi.fn();
      const listener = vi.fn(
        (
          _details: Browser.webRequest.OnAuthRequiredDetails,
          cb?: (response: Browser.webRequest.BlockingResponse) => void,
        ): Browser.webRequest.BlockingResponse | undefined => {
          cb?.({ authCredentials: { username: 'u', password: 'p' } });
          return undefined;
        },
      );

      fakeBrowser.webRequest.onAuthRequired.addListener(listener, { urls: ['<all_urls>'] }, [
        'asyncBlocking',
      ]);

      await fakeBrowser.webRequest.onAuthRequired.trigger(
        {
          ...createBaseDetails(),
          challenger: { host: 'example.com', port: 443 },
          isProxy: false,
          scheme: 'basic',
          statusCode: 401,
          statusLine: 'HTTP/1.1 401 Unauthorized',
        },
        asyncCallback,
      );

      expect(asyncCallback).toBeCalledWith({
        authCredentials: { username: 'u', password: 'p' },
      });
    });

    it('should trigger onErrorOccurred and onActionIgnored', async () => {
      const errorListener = vi.fn();
      const actionIgnoredListener = vi.fn();

      fakeBrowser.webRequest.onErrorOccurred.addListener(errorListener, { urls: ['<all_urls>'] }, [
        'extraHeaders',
      ]);
      fakeBrowser.webRequest.onActionIgnored.addListener(actionIgnoredListener);

      const errorDetails: Browser.webRequest.OnErrorOccurredDetails = {
        ...createBaseDetails(),
        error: 'net::ERR_BLOCKED_BY_CLIENT',
        fromCache: false,
      };
      await fakeBrowser.webRequest.onErrorOccurred.trigger(errorDetails);
      expect(errorListener).toBeCalledWith(errorDetails);

      const ignoredDetails = { action: 'redirect' as const, requestId: 'req-1' };
      await fakeBrowser.webRequest.onActionIgnored.trigger(ignoredDetails);
      expect(actionIgnoredListener).toBeCalledWith(ignoredDetails);
    });
  });

  describe('handlerBehaviorChanged', () => {
    it('should resolve when called without a callback', async () => {
      await expect(fakeBrowser.webRequest.handlerBehaviorChanged()).resolves.toBeUndefined();
    });

    it('should invoke the callback when provided', () => {
      const callback = vi.fn();
      const result = fakeBrowser.webRequest.handlerBehaviorChanged(callback);

      expect(result).toBeUndefined();
      expect(callback).toBeCalledTimes(1);
    });
  });

  describe('reset', () => {
    it('should clear all webRequest listeners on fakeBrowser.reset()', () => {
      const filter: Browser.webRequest.RequestFilter = { urls: ['<all_urls>'] };
      for (const name of filteredEventNames) {
        fakeBrowser.webRequest[name].addListener(vi.fn(), filter);
      }
      fakeBrowser.webRequest.onActionIgnored.addListener(vi.fn());

      fakeBrowser.reset();

      for (const name of [...filteredEventNames, 'onActionIgnored'] as const) {
        expect(fakeBrowser.webRequest[name].hasListeners()).toBe(false);
      }
    });
  });
});
