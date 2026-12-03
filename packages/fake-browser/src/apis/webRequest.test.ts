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

describe('Fake WebRequest API', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('should expose constants, runtime enums, and all webRequest events with trigger and removeAllListeners', () => {
    expect(fakeBrowser.webRequest.MAX_HANDLER_BEHAVIOR_CHANGED_CALLS_PER_10_MINUTES).toBe(20);
    expect<string>(fakeBrowser.webRequest.ResourceType.SCRIPT).toBe('script');
    expect<string>(fakeBrowser.webRequest.ResourceType.XMLHTTPREQUEST).toBe('xmlhttprequest');
    expect<string>(fakeBrowser.webRequest.OnBeforeRequestOptions.REQUEST_BODY).toBe('requestBody');
    expect<string>(fakeBrowser.webRequest.OnBeforeSendHeadersOptions.REQUEST_HEADERS).toBe(
      'requestHeaders',
    );
    expect<string>(fakeBrowser.webRequest.OnHeadersReceivedOptions.SECURITY_INFO_RAW_DER).toBe(
      'securityInfoRawDer',
    );
    expect<string>(fakeBrowser.webRequest.OnAuthRequiredOptions.ASYNC_BLOCKING).toBe(
      'asyncBlocking',
    );
    expect<string>(fakeBrowser.webRequest.IgnoredActionType.REDIRECT).toBe('redirect');

    const events = [
      fakeBrowser.webRequest.onBeforeRequest,
      fakeBrowser.webRequest.onBeforeSendHeaders,
      fakeBrowser.webRequest.onSendHeaders,
      fakeBrowser.webRequest.onHeadersReceived,
      fakeBrowser.webRequest.onAuthRequired,
      fakeBrowser.webRequest.onResponseStarted,
      fakeBrowser.webRequest.onBeforeRedirect,
      fakeBrowser.webRequest.onCompleted,
      fakeBrowser.webRequest.onErrorOccurred,
      fakeBrowser.webRequest.onActionIgnored,
    ];

    for (const event of events) {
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
      expect(fakeBrowser.webRequest.onBeforeRequest.hasListener(listener2)).toBe(true);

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
      const beforeListener = vi.fn();
      const completedListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(beforeListener, { urls: ['<all_urls>'] });
      fakeBrowser.webRequest.onCompleted.addListener(completedListener, { urls: ['<all_urls>'] });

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
    it('should filter by urls match patterns', async () => {
      const apiListener = vi.fn();
      const multiUrlListener = vi.fn();
      const emptyUrlListener = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(apiListener, {
        urls: ['https://*.example.com/api/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(multiUrlListener, {
        urls: ['http://localhost/*', 'https://other.org/v1/*'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(emptyUrlListener, {
        urls: [],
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
    });

    it('should filter by resource types', async () => {
      const scriptOrCss = vi.fn();
      const anyType = vi.fn();
      const emptyTypes = vi.fn();

      fakeBrowser.webRequest.onBeforeRequest.addListener(scriptOrCss, {
        urls: ['<all_urls>'],
        types: ['script', 'stylesheet'],
      });
      fakeBrowser.webRequest.onBeforeRequest.addListener(anyType, {
        urls: ['<all_urls>'],
      });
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

      // Default tab (id 0) belongs to default window (id 0)
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: 0 }));
      // Newly created tab belongs to newly created focused window
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ tabId: tabInNewWin.id! }),
      );
      // Background request not tied to a tab
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ tabId: -1 }));
      // Unknown tabId should not match any windowId filter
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

      // Matches everything
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails());
      // Wrong URL
      await fakeBrowser.webRequest.onBeforeRequest.trigger(
        createBaseDetails({ url: 'https://example.com/other' }),
      );
      // Wrong type
      await fakeBrowser.webRequest.onBeforeRequest.trigger(createBaseDetails({ type: 'script' }));
      // Wrong tabId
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
      expect(withoutBody).toBeCalledTimes(1);
      expect(withoutBody.mock.calls[0][0].requestBody).toBeUndefined();
      // Original details object must not be mutated
      expect(details.requestBody).toEqual({ formData: { name: ['alice'] } });
    });

    it('should include requestHeaders on onBeforeSendHeaders and onSendHeaders only when requested', async () => {
      const beforeWithHeaders = vi.fn();
      const beforeWithoutHeaders = vi.fn();
      const sendWithHeaders = vi.fn();
      const sendWithoutHeaders = vi.fn();

      fakeBrowser.webRequest.onBeforeSendHeaders.addListener(
        beforeWithHeaders,
        { urls: ['<all_urls>'] },
        ['requestHeaders'],
      );
      fakeBrowser.webRequest.onBeforeSendHeaders.addListener(beforeWithoutHeaders, {
        urls: ['<all_urls>'],
      });
      fakeBrowser.webRequest.onSendHeaders.addListener(sendWithHeaders, { urls: ['<all_urls>'] }, [
        'requestHeaders',
      ]);
      fakeBrowser.webRequest.onSendHeaders.addListener(sendWithoutHeaders, {
        urls: ['<all_urls>'],
      });

      const details: Browser.webRequest.OnBeforeSendHeadersDetails = {
        ...createBaseDetails(),
        requestHeaders: [{ name: 'Authorization', value: 'Bearer token' }],
      };

      await fakeBrowser.webRequest.onBeforeSendHeaders.trigger(details);
      await fakeBrowser.webRequest.onSendHeaders.trigger(details);

      expect(beforeWithHeaders.mock.calls[0][0].requestHeaders).toEqual(details.requestHeaders);
      expect(beforeWithoutHeaders.mock.calls[0][0].requestHeaders).toBeUndefined();
      expect(sendWithHeaders.mock.calls[0][0].requestHeaders).toEqual(details.requestHeaders);
      expect(sendWithoutHeaders.mock.calls[0][0].requestHeaders).toBeUndefined();
    });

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
      // Original object untouched
      expect(details.securityInfo?.certificates[0].rawDER).toBe(rawDER);
    });

    it('should filter responseHeaders on onResponseStarted, onBeforeRedirect, onCompleted, and onAuthRequired', async () => {
      const responseHeaders = [{ name: 'x-test', value: '1' }];

      const startedWith = vi.fn();
      const startedWithout = vi.fn();
      fakeBrowser.webRequest.onResponseStarted.addListener(startedWith, { urls: ['<all_urls>'] }, [
        'responseHeaders',
      ]);
      fakeBrowser.webRequest.onResponseStarted.addListener(startedWithout, {
        urls: ['<all_urls>'],
      });
      await fakeBrowser.webRequest.onResponseStarted.trigger({
        ...createBaseDetails(),
        fromCache: false,
        statusCode: 200,
        statusLine: 'HTTP/1.1 200 OK',
        responseHeaders,
      });
      expect(startedWith.mock.calls[0][0].responseHeaders).toEqual(responseHeaders);
      expect(startedWithout.mock.calls[0][0].responseHeaders).toBeUndefined();

      const redirectWith = vi.fn();
      const redirectWithout = vi.fn();
      fakeBrowser.webRequest.onBeforeRedirect.addListener(redirectWith, { urls: ['<all_urls>'] }, [
        'responseHeaders',
      ]);
      fakeBrowser.webRequest.onBeforeRedirect.addListener(redirectWithout, {
        urls: ['<all_urls>'],
      });
      await fakeBrowser.webRequest.onBeforeRedirect.trigger({
        ...createBaseDetails(),
        fromCache: false,
        redirectUrl: 'https://example.com/redirected',
        statusCode: 302,
        statusLine: 'HTTP/1.1 302 Found',
        responseHeaders,
      });
      expect(redirectWith.mock.calls[0][0].responseHeaders).toEqual(responseHeaders);
      expect(redirectWithout.mock.calls[0][0].responseHeaders).toBeUndefined();

      const completedWith = vi.fn();
      const completedWithout = vi.fn();
      fakeBrowser.webRequest.onCompleted.addListener(completedWith, { urls: ['<all_urls>'] }, [
        'responseHeaders',
      ]);
      fakeBrowser.webRequest.onCompleted.addListener(completedWithout, { urls: ['<all_urls>'] });
      await fakeBrowser.webRequest.onCompleted.trigger({
        ...createBaseDetails(),
        fromCache: false,
        statusCode: 200,
        statusLine: 'HTTP/1.1 200 OK',
        responseHeaders,
      });
      expect(completedWith.mock.calls[0][0].responseHeaders).toEqual(responseHeaders);
      expect(completedWithout.mock.calls[0][0].responseHeaders).toBeUndefined();

      const authWith = vi.fn();
      const authWithout = vi.fn();
      fakeBrowser.webRequest.onAuthRequired.addListener(authWith, { urls: ['<all_urls>'] }, [
        'responseHeaders',
      ]);
      fakeBrowser.webRequest.onAuthRequired.addListener(authWithout, { urls: ['<all_urls>'] });
      await fakeBrowser.webRequest.onAuthRequired.trigger({
        ...createBaseDetails(),
        challenger: { host: 'example.com', port: 443 },
        isProxy: false,
        scheme: 'basic',
        statusCode: 401,
        statusLine: 'HTTP/1.1 401 Unauthorized',
        responseHeaders,
      });
      expect(authWith.mock.calls[0][0].responseHeaders).toEqual(responseHeaders);
      expect(authWithout.mock.calls[0][0].responseHeaders).toBeUndefined();
    });
  });

  describe('blocking responses, multiple listeners, and additional events', () => {
    it('should support runtime enum values for RequestFilter.types and extraInfoSpec', async () => {
      const listener = vi.fn();
      fakeBrowser.webRequest.onBeforeRequest.addListener(
        listener,
        { urls: ['<all_urls>'], types: [fakeBrowser.webRequest.ResourceType.SCRIPT] },
        [fakeBrowser.webRequest.OnBeforeRequestOptions.REQUEST_BODY],
      );

      const details: Browser.webRequest.OnBeforeRequestDetails = {
        ...createBaseDetails({ type: 'script', method: 'POST' }),
        requestBody: { formData: { a: ['1'] } },
      };

      await fakeBrowser.webRequest.onBeforeRequest.trigger(details);

      expect(listener).toBeCalledTimes(1);
      expect(listener).toBeCalledWith(details);
    });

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
      expect(secondListener).toBeCalledTimes(1);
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
      fakeBrowser.webRequest.onBeforeRequest.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onBeforeSendHeaders.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onSendHeaders.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onHeadersReceived.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onAuthRequired.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onResponseStarted.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onBeforeRedirect.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onCompleted.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onErrorOccurred.addListener(vi.fn(), filter);
      fakeBrowser.webRequest.onActionIgnored.addListener(vi.fn());

      fakeBrowser.reset();

      expect(fakeBrowser.webRequest.onBeforeRequest.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onBeforeSendHeaders.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onSendHeaders.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onHeadersReceived.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onAuthRequired.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onResponseStarted.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onBeforeRedirect.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onCompleted.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onErrorOccurred.hasListeners()).toBe(false);
      expect(fakeBrowser.webRequest.onActionIgnored.hasListeners()).toBe(false);
    });
  });
});
