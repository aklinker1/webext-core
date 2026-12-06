import { MatchPattern } from '@webext-core/match-patterns';
import type { Browser } from '@wxt-dev/browser';

import { EventForTesting } from '../types';
import { callbackOrUndefined, promiseOrCallback } from '../utils/callback-utils';
import { defineEventWithTrigger } from '../utils/defineEventWithTrigger';
import { tabList } from './tabs';
import { focusedWindowId } from './windows';

const WINDOW_ID_CURRENT = -2;
const WINDOW_ID_NONE = -1;

type WebRequestEventName =
  | 'onAuthRequired'
  | 'onBeforeRedirect'
  | 'onBeforeRequest'
  | 'onBeforeSendHeaders'
  | 'onCompleted'
  | 'onErrorOccurred'
  | 'onHeadersReceived'
  | 'onResponseStarted'
  | 'onSendHeaders';

type WebRequestEventCallback<K extends WebRequestEventName> =
  (typeof Browser.webRequest)[K] extends Browser.webRequest.WebRequestEvent<infer TCallback, any>
    ? TCallback
    : never;

type WebRequestEventExtraInfoSpec<K extends WebRequestEventName> =
  (typeof Browser.webRequest)[K] extends Browser.webRequest.WebRequestEvent<any, infer TExtra>
    ? TExtra
    : never;

type WebRequestEventWithTrigger<K extends WebRequestEventName> = Browser.webRequest.WebRequestEvent<
  WebRequestEventCallback<K>,
  WebRequestEventExtraInfoSpec<K>
> &
  EventForTesting<Parameters<WebRequestEventCallback<K>>, ReturnType<WebRequestEventCallback<K>>>;

export type WebRequestOverrides = Pick<typeof Browser.webRequest, 'handlerBehaviorChanged'> & {
  resetState(): void;
  onActionIgnored: EventForTesting<
    Parameters<Parameters<typeof Browser.webRequest.onActionIgnored.addListener>[0]>
  >;
} & {
  [K in WebRequestEventName]: EventForTesting<
    Parameters<WebRequestEventCallback<K>>,
    ReturnType<WebRequestEventCallback<K>>
  >;
};

const EXTENSION_PROTOCOLS = new Set([
  'chrome-extension:',
  'moz-extension:',
  'safari-web-extension:',
]);

function matchesUrl(pattern: string, url: string): boolean {
  try {
    const parsed = new URL(url);
    if (EXTENSION_PROTOCOLS.has(parsed.protocol)) {
      if (pattern === '<all_urls>') return true;
      const prefix = `${parsed.protocol}//`;
      if (pattern.startsWith(prefix)) {
        return new MatchPattern(`https://${pattern.slice(prefix.length)}`).includes(
          `https://${parsed.href.slice(prefix.length)}`,
        );
      }
      return false;
    }
    return new MatchPattern(pattern).includes(url);
  } catch {
    return false;
  }
}

function matchesFilter(
  filter: Browser.webRequest.RequestFilter | undefined,
  details: Pick<Browser.webRequest.WebRequestDetails, 'url' | 'type' | 'tabId'>,
): boolean {
  if (!filter) return true;

  if (filter.urls != null && !filter.urls.some((pattern) => matchesUrl(pattern, details.url))) {
    return false;
  }

  if (filter.types != null && !filter.types.includes(details.type)) {
    return false;
  }

  if (filter.tabId != null && details.tabId !== filter.tabId) {
    return false;
  }

  if (filter.windowId != null) {
    const targetWindowId =
      filter.windowId === WINDOW_ID_CURRENT ? focusedWindowId : filter.windowId;
    if (details.tabId === -1) {
      if (targetWindowId !== WINDOW_ID_NONE) return false;
    } else {
      const tab = tabList.find((t) => t.id === details.tabId);
      if (tab == null || tab.windowId !== targetWindowId) return false;
    }
  }

  return true;
}

function applyExtraInfoSpec<TDetails extends Record<string, any>>(
  details: TDetails,
  extraInfoSpec?: readonly string[],
): TDetails {
  const result = structuredClone(details);
  const has = (opt: string) => extraInfoSpec?.includes(opt) ?? false;

  if ('requestBody' in result && !has('requestBody')) delete result.requestBody;
  if ('requestHeaders' in result && !has('requestHeaders')) delete result.requestHeaders;
  if ('responseHeaders' in result && !has('responseHeaders')) delete result.responseHeaders;
  if ('securityInfo' in result && result.securityInfo) {
    if (!has('securityInfo') && !has('securityInfoRawDer')) {
      delete result.securityInfo;
    } else if (!has('securityInfoRawDer') && Array.isArray(result.securityInfo.certificates)) {
      for (const cert of result.securityInfo.certificates) {
        delete cert.rawDER;
      }
    }
  }

  return result;
}

function defineWebRequestEvent<K extends WebRequestEventName>(): WebRequestEventWithTrigger<K> {
  type TCallback = WebRequestEventCallback<K>;
  type TExtraInfoSpec = WebRequestEventExtraInfoSpec<K>;

  const listeners = new Map<
    TCallback,
    { filter: Browser.webRequest.RequestFilter; extraInfoSpec?: TExtraInfoSpec }
  >();

  return {
    hasListener: (callback) => listeners.has(callback),
    hasListeners: () => listeners.size > 0,
    addListener(callback, filter, extraInfoSpec) {
      listeners.set(callback, {
        filter: filter
          ? {
              ...filter,
              urls: filter.urls ? [...filter.urls] : filter.urls,
              types: filter.types ? [...filter.types] : filter.types,
            }
          : filter,
        extraInfoSpec: extraInfoSpec ? ([...extraInfoSpec] as TExtraInfoSpec) : undefined,
      });
    },
    removeListener(callback) {
      listeners.delete(callback);
    },
    removeAllListeners() {
      listeners.clear();
    },
    async trigger(...args) {
      const [details, ...rest] = args as unknown as [
        Browser.webRequest.WebRequestDetails,
        ...unknown[],
      ];
      const matching = [...listeners.entries()].filter(([, { filter }]) =>
        matchesFilter(filter, details),
      );
      return await Promise.all(
        matching.map(([callback, { extraInfoSpec }]) =>
          (callback as (...a: any[]) => any)(applyExtraInfoSpec(details, extraInfoSpec), ...rest),
        ),
      );
    },
    addRules() {
      throw Error('Not implemented');
    },
    getRules() {
      throw Error('Not implemented');
    },
    removeRules() {
      throw Error('Not implemented');
    },
  };
}

const events = {
  onActionIgnored:
    defineEventWithTrigger<Parameters<typeof Browser.webRequest.onActionIgnored.addListener>[0]>(),
  onAuthRequired: defineWebRequestEvent<'onAuthRequired'>(),
  onBeforeRedirect: defineWebRequestEvent<'onBeforeRedirect'>(),
  onBeforeRequest: defineWebRequestEvent<'onBeforeRequest'>(),
  onBeforeSendHeaders: defineWebRequestEvent<'onBeforeSendHeaders'>(),
  onCompleted: defineWebRequestEvent<'onCompleted'>(),
  onErrorOccurred: defineWebRequestEvent<'onErrorOccurred'>(),
  onHeadersReceived: defineWebRequestEvent<'onHeadersReceived'>(),
  onResponseStarted: defineWebRequestEvent<'onResponseStarted'>(),
  onSendHeaders: defineWebRequestEvent<'onSendHeaders'>(),
};

export const webRequest: WebRequestOverrides = {
  resetState() {
    for (const event of Object.values(events)) {
      event.removeAllListeners();
    }
  },
  handlerBehaviorChanged(arg1?) {
    const callback = callbackOrUndefined(arg1);
    return promiseOrCallback(callback, () => {
      // No-op in memory
    });
  },
  ...events,
};
