import { beforeEach, describe, expect, it, vi } from 'bun:test';

import type { Browser } from '@wxt-dev/browser';

import { fakeBrowser } from '..';

const ALL_URLS: Browser.webRequest.RequestFilter = { urls: ['<all_urls>'] };

const filteredEvents = [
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

function baseDetails(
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

  it('should expose constants, all events, and throw for rule methods', () => {
    const wr = fakeBrowser.webRequest;
    expect(wr.MAX_HANDLER_BEHAVIOR_CHANGED_CALLS_PER_10_MINUTES).toBe(20);

    for (const name of [...filteredEvents, 'onActionIgnored'] as const) {
      expect(wr[name].addListener).toBeTypeOf('function');
      expect(wr[name].removeListener).toBeTypeOf('function');
      expect(wr[name].hasListener).toBeTypeOf('function');
      expect(wr[name].hasListeners).toBeTypeOf('function');
      expect(wr[name].removeAllListeners).toBeTypeOf('function');
      expect(wr[name].trigger).toBeTypeOf('function');
    }

    expect(() => wr.onBeforeRequest.addRules([])).toThrow('Not implemented');
    expect(() => wr.onBeforeRequest.getRules(() => {})).toThrow('Not implemented');
    expect(() => wr.onBeforeRequest.removeRules()).toThrow('Not implemented');
  });

  describe('listener registration and removal', () => {
    it('should register, check, remove, and clear listeners', async () => {
      const { onBeforeRequest, onCompleted } = fakeBrowser.webRequest;
      const listener1 = vi.fn();
      const listener2 = vi.fn();

      expect(onBeforeRequest.hasListeners()).toBe(false);
      expect(onBeforeRequest.hasListener(listener1)).toBe(false);

      onBeforeRequest.addListener(listener1, ALL_URLS);
      onBeforeRequest.addListener(listener2, ALL_URLS);
      onCompleted.addListener(vi.fn(), ALL_URLS);

      expect(onBeforeRequest.hasListeners()).toBe(true);
      expect(onBeforeRequest.hasListener(listener1)).toBe(true);

      onBeforeRequest.removeListener(listener1);
      expect(onBeforeRequest.hasListener(listener1)).toBe(false);

      const details = baseDetails();
      await onBeforeRequest.trigger(details);
      expect(listener1).not.toBeCalled();
      expect(listener2).toBeCalledWith(details);

      onBeforeRequest.removeAllListeners();
      expect(onBeforeRequest.hasListeners()).toBe(false);
      expect(onCompleted.hasListeners()).toBe(true);
    });

    it('should update filter and extraInfoSpec when re-adding the same listener', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const listener = vi.fn();

      onBeforeRequest.addListener(listener, { urls: ['https://old.example.com/*'] });
      onBeforeRequest.addListener(listener, { urls: ['https://new.example.com/*'] }, [
        'requestBody',
      ]);

      await onBeforeRequest.trigger(baseDetails({ url: 'https://old.example.com/a' }));
      expect(listener).not.toBeCalled();

      const details = {
        ...baseDetails({ url: 'https://new.example.com/a' }),
        requestBody: { formData: { key: ['value'] } },
      };
      await onBeforeRequest.trigger(details);
      expect(listener).toBeCalledWith(details);
    });

    it('should not be affected by external mutations to filter or extraInfoSpec', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const listener = vi.fn();
      const filter: Browser.webRequest.RequestFilter = {
        urls: ['https://example.com/*'],
        types: ['xmlhttprequest'],
      };
      const extraInfoSpec: `${Browser.webRequest.OnBeforeRequestOptions}`[] = ['requestBody'];

      onBeforeRequest.addListener(listener, filter, extraInfoSpec);
      filter.urls.push('https://other.com/*');
      filter.types!.push('image');
      extraInfoSpec.length = 0;

      await onBeforeRequest.trigger(baseDetails({ url: 'https://other.com/a.png', type: 'image' }));
      expect(listener).not.toBeCalled();

      const details = { ...baseDetails(), requestBody: { formData: { a: ['1'] } } };
      await onBeforeRequest.trigger(details);
      expect(listener).toBeCalledWith(details);
    });
  });

  describe('RequestFilter matching', () => {
    it('should filter by urls match patterns, extension schemes, and ignore invalid patterns', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const api = vi.fn();
      const allUrls = vi.fn();
      const httpWildcard = vi.fn();
      const chromeExt = vi.fn();
      const empty = vi.fn();
      const invalid = vi.fn();

      onBeforeRequest.addListener(api, { urls: ['https://*.example.com/api/*'] });
      onBeforeRequest.addListener(allUrls, ALL_URLS);
      onBeforeRequest.addListener(httpWildcard, { urls: ['*://*/*'] });
      onBeforeRequest.addListener(chromeExt, { urls: ['chrome-extension://abcdef/*'] });
      onBeforeRequest.addListener(empty, { urls: [] });
      onBeforeRequest.addListener(invalid, { urls: ['not-a-valid-pattern'] });

      await onBeforeRequest.trigger(baseDetails({ url: 'https://sub.example.com/api/users?a=1' }));
      await onBeforeRequest.trigger(baseDetails({ url: 'chrome-extension://abcdef/chunk.js' }));
      await onBeforeRequest.trigger(baseDetails({ url: 'moz-extension://1234/bg.js' }));

      expect(api).toBeCalledTimes(1);
      expect(allUrls).toBeCalledTimes(3);
      expect(httpWildcard).toBeCalledTimes(1);
      expect(chromeExt).toBeCalledTimes(1);
      expect(empty).not.toBeCalled();
      expect(invalid).not.toBeCalled();
    });

    it('should filter by resource types and tabId', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const scriptOnly = vi.fn();
      const emptyTypes = vi.fn();
      const tab0 = vi.fn();
      const nonTab = vi.fn();

      onBeforeRequest.addListener(scriptOnly, { ...ALL_URLS, types: ['script', 'stylesheet'] });
      onBeforeRequest.addListener(emptyTypes, { ...ALL_URLS, types: [] });
      onBeforeRequest.addListener(tab0, { ...ALL_URLS, tabId: 0 });
      onBeforeRequest.addListener(nonTab, { ...ALL_URLS, tabId: -1 });

      await onBeforeRequest.trigger(baseDetails({ type: 'script', tabId: 0 }));
      await onBeforeRequest.trigger(baseDetails({ type: 'image', tabId: -1 }));

      expect(scriptOnly).toBeCalledTimes(1);
      expect(emptyTypes).not.toBeCalled();
      expect(tab0).toBeCalledTimes(1);
      expect(nonTab).toBeCalledTimes(1);
    });

    it('should filter by windowId using in-memory tabs and windows', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const win = await fakeBrowser.windows.create({ focused: true });
      const tabInWin = await fakeBrowser.tabs.create({ windowId: win!.id });

      const defaultWin = vi.fn();
      const newWin = vi.fn();
      const currentWin = vi.fn();
      const noWin = vi.fn();

      onBeforeRequest.addListener(defaultWin, { ...ALL_URLS, windowId: 0 });
      onBeforeRequest.addListener(newWin, { ...ALL_URLS, windowId: win!.id });
      onBeforeRequest.addListener(currentWin, {
        ...ALL_URLS,
        windowId: fakeBrowser.windows.WINDOW_ID_CURRENT,
      });
      onBeforeRequest.addListener(noWin, {
        ...ALL_URLS,
        windowId: fakeBrowser.windows.WINDOW_ID_NONE,
      });

      await onBeforeRequest.trigger(baseDetails({ tabId: 0 }));
      await onBeforeRequest.trigger(baseDetails({ tabId: tabInWin.id! }));
      await onBeforeRequest.trigger(baseDetails({ tabId: -1 }));
      await onBeforeRequest.trigger(baseDetails({ tabId: 999 }));

      expect(defaultWin).toBeCalledTimes(1);
      expect(newWin).toBeCalledTimes(1);
      expect(currentWin).toBeCalledTimes(1);
      expect(noWin).toBeCalledTimes(1);
    });

    it('should require all specified RequestFilter fields to match', async () => {
      const { onBeforeRequest } = fakeBrowser.webRequest;
      const listener = vi.fn();
      onBeforeRequest.addListener(listener, {
        urls: ['https://example.com/api/*'],
        types: ['xmlhttprequest'],
        tabId: 0,
        windowId: 0,
      });

      await onBeforeRequest.trigger(baseDetails());
      await onBeforeRequest.trigger(baseDetails({ url: 'https://example.com/other' }));
      await onBeforeRequest.trigger(baseDetails({ type: 'script' }));
      await onBeforeRequest.trigger(baseDetails({ tabId: 2 }));

      expect(listener).toBeCalledTimes(1);
    });
  });

  describe('extraInfoSpec filtering', () => {
    it('should filter requestBody and requestHeaders unless requested', async () => {
      const { onBeforeRequest, onBeforeSendHeaders } = fakeBrowser.webRequest;
      const withBody = vi.fn();
      const withoutBody = vi.fn();
      onBeforeRequest.addListener(withBody, ALL_URLS, ['requestBody']);
      onBeforeRequest.addListener(withoutBody, ALL_URLS);

      const reqDetails = { ...baseDetails(), requestBody: { formData: { name: ['alice'] } } };
      await onBeforeRequest.trigger(reqDetails);
      expect(withBody).toBeCalledWith(reqDetails);
      expect(withoutBody.mock.calls[0][0].requestBody).toBeUndefined();

      const withHeaders = vi.fn();
      const withoutHeaders = vi.fn();
      onBeforeSendHeaders.addListener(withHeaders, ALL_URLS, ['requestHeaders']);
      onBeforeSendHeaders.addListener(withoutHeaders, ALL_URLS);

      const hdrDetails = {
        ...baseDetails(),
        requestHeaders: [{ name: 'Authorization', value: 'Bearer token' }],
      };
      await onBeforeSendHeaders.trigger(hdrDetails);
      expect(withHeaders.mock.calls[0][0].requestHeaders).toEqual(hdrDetails.requestHeaders);
      expect(withoutHeaders.mock.calls[0][0].requestHeaders).toBeUndefined();
    });

    it('should filter responseHeaders, securityInfo, and rawDER on onHeadersReceived', async () => {
      const { onHeadersReceived } = fakeBrowser.webRequest;
      const withAll = vi.fn();
      const withSecOnly = vi.fn();
      const withNone = vi.fn();

      onHeadersReceived.addListener(withAll, ALL_URLS, ['responseHeaders', 'securityInfoRawDer']);
      onHeadersReceived.addListener(withSecOnly, ALL_URLS, ['securityInfo']);
      onHeadersReceived.addListener(withNone, ALL_URLS);

      const rawDER = new ArrayBuffer(4);
      const details: Browser.webRequest.OnHeadersReceivedDetails = {
        ...baseDetails(),
        statusCode: 200,
        statusLine: 'HTTP/1.1 200 OK',
        responseHeaders: [{ name: 'content-type', value: 'application/json' }],
        securityInfo: {
          state: 'secure',
          certificates: [{ fingerprint: { sha256: 'abc' }, rawDER }],
        },
      };
      await onHeadersReceived.trigger(details);

      expect(withAll.mock.calls[0][0].responseHeaders).toEqual(details.responseHeaders);
      expect(withAll.mock.calls[0][0].securityInfo?.certificates[0].rawDER).toEqual(rawDER);
      expect(withAll.mock.calls[0][0].securityInfo?.certificates[0].rawDER).not.toBe(rawDER);

      expect(withSecOnly.mock.calls[0][0].responseHeaders).toBeUndefined();
      expect(withSecOnly.mock.calls[0][0].securityInfo).toEqual({
        state: 'secure',
        certificates: [{ fingerprint: { sha256: 'abc' } }],
      });

      expect(withNone.mock.calls[0][0].responseHeaders).toBeUndefined();
      expect(withNone.mock.calls[0][0].securityInfo).toBeUndefined();
      expect(details.securityInfo?.certificates[0].rawDER).toBe(rawDER);
    });
  });

  describe('isolation, responses, and other events', () => {
    it('should isolate details per listener and return all matching responses', async () => {
      const { onBeforeSendHeaders } = fakeBrowser.webRequest;
      const second = vi.fn((_d: Browser.webRequest.OnBeforeSendHeadersDetails) => ({
        cancel: true,
      }));
      const unmatched = vi.fn();

      onBeforeSendHeaders.addListener(
        (d) => {
          d.requestHeaders![0].value = 'Modified';
          return { requestHeaders: d.requestHeaders };
        },
        ALL_URLS,
        ['blocking', 'requestHeaders'],
      );
      onBeforeSendHeaders.addListener(second, ALL_URLS, ['blocking', 'requestHeaders']);
      onBeforeSendHeaders.addListener(unmatched, { urls: ['https://other.com/*'] });

      const caller = {
        ...baseDetails(),
        requestHeaders: [{ name: 'User-Agent', value: 'Original' }],
      };
      const responses = await onBeforeSendHeaders.trigger(caller);

      expect(caller.requestHeaders).toEqual([{ name: 'User-Agent', value: 'Original' }]);
      expect(second.mock.calls[0][0].requestHeaders).toEqual([
        { name: 'User-Agent', value: 'Original' },
      ]);
      expect(responses).toEqual([
        { requestHeaders: [{ name: 'User-Agent', value: 'Modified' }] },
        { cancel: true },
      ]);
      expect(unmatched).not.toBeCalled();
    });

    it('should forward asyncCallback on onAuthRequired and trigger onActionIgnored', async () => {
      const { onAuthRequired, onActionIgnored } = fakeBrowser.webRequest;
      const asyncCb = vi.fn();
      onAuthRequired.addListener(
        (_d, cb) => {
          cb?.({ authCredentials: { username: 'u', password: 'p' } });
          return undefined;
        },
        ALL_URLS,
        ['asyncBlocking'],
      );

      await onAuthRequired.trigger(
        {
          ...baseDetails(),
          challenger: { host: 'example.com', port: 443 },
          isProxy: false,
          scheme: 'basic',
          statusCode: 401,
          statusLine: 'HTTP/1.1 401 Unauthorized',
        },
        asyncCb,
      );
      expect(asyncCb).toBeCalledWith({ authCredentials: { username: 'u', password: 'p' } });

      const ignoredListener = vi.fn();
      onActionIgnored.addListener(ignoredListener);
      await onActionIgnored.trigger({ action: 'redirect', requestId: 'req-1' });
      expect(ignoredListener).toBeCalledWith({ action: 'redirect', requestId: 'req-1' });
    });

    it('should support handlerBehaviorChanged with promise or callback', async () => {
      await expect(fakeBrowser.webRequest.handlerBehaviorChanged()).resolves.toBeUndefined();

      const cb = vi.fn();
      expect(fakeBrowser.webRequest.handlerBehaviorChanged(cb)).toBeUndefined();
      expect(cb).toBeCalledTimes(1);
    });

    it('should clear all webRequest listeners on fakeBrowser.reset()', () => {
      for (const name of filteredEvents) {
        fakeBrowser.webRequest[name].addListener(vi.fn(), ALL_URLS);
      }
      fakeBrowser.webRequest.onActionIgnored.addListener(vi.fn());

      fakeBrowser.reset();

      for (const name of [...filteredEvents, 'onActionIgnored'] as const) {
        expect(fakeBrowser.webRequest[name].hasListeners()).toBe(false);
      }
    });
  });
});
