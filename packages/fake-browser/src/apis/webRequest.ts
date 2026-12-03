import type { Browser } from '@wxt-dev/browser';

import { EventForTesting } from '../types';
import { callbackOrUndefined, promiseOrCallback } from '../utils/callback-utils';
import { defineEventWithTrigger } from '../utils/defineEventWithTrigger';
import { matchesUrlPattern } from '../utils/matchPattern';
import { tabList } from './tabs';
import { focusedWindowId } from './windows';

const WINDOW_ID_CURRENT = -2;
const WINDOW_ID_NONE = -1;

const IgnoredActionType = {
  AUTH_CREDENTIALS: 'auth_credentials',
  REDIRECT: 'redirect',
  REQUEST_HEADERS: 'request_headers',
  RESPONSE_HEADERS: 'response_headers',
} as typeof Browser.webRequest.IgnoredActionType;

const OnAuthRequiredOptions = {
  RESPONSE_HEADERS: 'responseHeaders',
  BLOCKING: 'blocking',
  ASYNC_BLOCKING: 'asyncBlocking',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnAuthRequiredOptions;

const OnBeforeRedirectOptions = {
  RESPONSE_HEADERS: 'responseHeaders',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnBeforeRedirectOptions;

const OnBeforeRequestOptions = {
  BLOCKING: 'blocking',
  REQUEST_BODY: 'requestBody',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnBeforeRequestOptions;

const OnBeforeSendHeadersOptions = {
  REQUEST_HEADERS: 'requestHeaders',
  BLOCKING: 'blocking',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnBeforeSendHeadersOptions;

const OnCompletedOptions = {
  RESPONSE_HEADERS: 'responseHeaders',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnCompletedOptions;

const OnErrorOccurredOptions = {
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnErrorOccurredOptions;

const OnHeadersReceivedOptions = {
  BLOCKING: 'blocking',
  EXTRA_HEADERS: 'extraHeaders',
  RESPONSE_HEADERS: 'responseHeaders',
  SECURITY_INFO: 'securityInfo',
  SECURITY_INFO_RAW_DER: 'securityInfoRawDer',
} as typeof Browser.webRequest.OnHeadersReceivedOptions;

const OnResponseStartedOptions = {
  RESPONSE_HEADERS: 'responseHeaders',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnResponseStartedOptions;

const OnSendHeadersOptions = {
  REQUEST_HEADERS: 'requestHeaders',
  EXTRA_HEADERS: 'extraHeaders',
} as typeof Browser.webRequest.OnSendHeadersOptions;

const ResourceType = {
  MAIN_FRAME: 'main_frame',
  SUB_FRAME: 'sub_frame',
  STYLESHEET: 'stylesheet',
  SCRIPT: 'script',
  IMAGE: 'image',
  FONT: 'font',
  OBJECT: 'object',
  XMLHTTPREQUEST: 'xmlhttprequest',
  PING: 'ping',
  CSP_REPORT: 'csp_report',
  MEDIA: 'media',
  WEBSOCKET: 'websocket',
  WEBBUNDLE: 'webbundle',
  OTHER: 'other',
} as typeof Browser.webRequest.ResourceType;

export type WebRequestOverrides = Pick<
  typeof Browser.webRequest,
  | 'handlerBehaviorChanged'
  | 'IgnoredActionType'
  | 'OnAuthRequiredOptions'
  | 'OnBeforeRedirectOptions'
  | 'OnBeforeRequestOptions'
  | 'OnBeforeSendHeadersOptions'
  | 'OnCompletedOptions'
  | 'OnErrorOccurredOptions'
  | 'OnHeadersReceivedOptions'
  | 'OnResponseStartedOptions'
  | 'OnSendHeadersOptions'
  | 'ResourceType'
> & {
  resetState(): void;
  onActionIgnored: EventForTesting<
    [
      details: {
        action: `${Browser.webRequest.IgnoredActionType}`;
        requestId: string;
      },
    ]
  >;
  onAuthRequired: EventForTesting<
    [
      details: Browser.webRequest.OnAuthRequiredDetails,
      asyncCallback?: (response: Browser.webRequest.BlockingResponse) => void,
    ],
    Browser.webRequest.BlockingResponse | undefined
  >;
  onBeforeRedirect: EventForTesting<[details: Browser.webRequest.OnBeforeRedirectDetails]>;
  onBeforeRequest: EventForTesting<
    [details: Browser.webRequest.OnBeforeRequestDetails],
    Browser.webRequest.BlockingResponse | undefined
  >;
  onBeforeSendHeaders: EventForTesting<
    [details: Browser.webRequest.OnBeforeSendHeadersDetails],
    Browser.webRequest.BlockingResponse | undefined
  >;
  onCompleted: EventForTesting<[details: Browser.webRequest.OnCompletedDetails]>;
  onErrorOccurred: EventForTesting<[details: Browser.webRequest.OnErrorOccurredDetails]>;
  onHeadersReceived: EventForTesting<
    [details: Browser.webRequest.OnHeadersReceivedDetails],
    Browser.webRequest.BlockingResponse | undefined
  >;
  onResponseStarted: EventForTesting<[details: Browser.webRequest.OnResponseStartedDetails]>;
  onSendHeaders: EventForTesting<[details: Browser.webRequest.OnSendHeadersDetails]>;
};

type WebRequestCallback<TDetails extends WebRequestDetailFields> = (
  details: TDetails,
  ...rest: any[]
) => any;

type WebRequestDetailFields = Pick<Browser.webRequest.WebRequestDetails, 'url' | 'type' | 'tabId'>;

type WebRequestEventWithTrigger<
  TDetails extends WebRequestDetailFields,
  TCallback extends WebRequestCallback<TDetails>,
  TExtraInfoSpec extends string[],
> = Browser.webRequest.WebRequestEvent<TCallback, TExtraInfoSpec> & {
  /** Manually trigger the event and return the results from all matching active listeners. */
  trigger(...args: Parameters<TCallback>): Promise<ReturnType<TCallback>[]>;
  /** Remove all listeners from the event. */
  removeAllListeners(): void;
};

interface RegisteredListener<TCallback, TExtraInfoSpec extends string[]> {
  callback: TCallback;
  filter: Browser.webRequest.RequestFilter;
  extraInfoSpec?: TExtraInfoSpec;
}

interface DefineWebRequestEventOptions<TDetails, TExtraInfoSpec extends string[]> {
  /**
   * Maps optional detail properties to the `extraInfoSpec` value(s) required to include them in the
   * `details` object delivered to listeners.
   */
  extraInfoFields?: Partial<Record<keyof TDetails, TExtraInfoSpec[number][]>>;
  /** Optional hook to further filter `details` based on `extraInfoSpec`. */
  transformDetails?: (details: TDetails, extraInfoSpec?: TExtraInfoSpec) => TDetails;
}

function matchesFilter(
  filter: Browser.webRequest.RequestFilter | undefined,
  details: WebRequestDetailFields,
): boolean {
  if (!filter) return true;

  if (
    filter.urls != null &&
    !filter.urls.some((pattern) => matchesUrlPattern(pattern, details.url))
  ) {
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

function cloneFilter(filter: Browser.webRequest.RequestFilter): Browser.webRequest.RequestFilter {
  if (!filter) return filter;
  return {
    ...filter,
    urls: filter.urls ? [...filter.urls] : filter.urls,
    types: filter.types ? [...filter.types] : filter.types,
  };
}

function applyExtraInfoSpec<
  TDetails extends WebRequestDetailFields,
  TExtraInfoSpec extends string[],
>(
  details: TDetails,
  extraInfoSpec: TExtraInfoSpec | undefined,
  options?: DefineWebRequestEventOptions<TDetails, TExtraInfoSpec>,
): TDetails {
  let result = structuredClone(details);

  if (options?.extraInfoFields) {
    for (const [field, requiredOptions] of Object.entries(options.extraInfoFields) as [
      keyof TDetails,
      TExtraInfoSpec[number][] | undefined,
    ][]) {
      if (!requiredOptions || !(field in result) || result[field] === undefined) continue;
      const isAllowed = requiredOptions.some((opt) => extraInfoSpec?.includes(opt));
      if (!isAllowed) {
        delete result[field];
      }
    }
  }

  if (options?.transformDetails) {
    result = options.transformDetails(result, extraInfoSpec);
  }

  return result;
}

function defineWebRequestEvent<
  TDetails extends WebRequestDetailFields,
  TCallback extends WebRequestCallback<TDetails>,
  TExtraInfoSpec extends string[],
>(
  options?: DefineWebRequestEventOptions<TDetails, TExtraInfoSpec>,
): WebRequestEventWithTrigger<TDetails, TCallback, TExtraInfoSpec> {
  const listeners: RegisteredListener<TCallback, TExtraInfoSpec>[] = [];

  return {
    hasListener(callback) {
      return listeners.some((l) => l.callback === callback);
    },
    hasListeners() {
      return listeners.length > 0;
    },
    addListener(callback, filter, extraInfoSpec) {
      const entry: RegisteredListener<TCallback, TExtraInfoSpec> = {
        callback,
        filter: cloneFilter(filter),
        extraInfoSpec: extraInfoSpec ? ([...extraInfoSpec] as TExtraInfoSpec) : undefined,
      };
      const existingIndex = listeners.findIndex((l) => l.callback === callback);
      if (existingIndex >= 0) {
        listeners[existingIndex] = entry;
      } else {
        listeners.push(entry);
      }
    },
    removeListener(callback) {
      const index = listeners.findIndex((l) => l.callback === callback);
      if (index >= 0) listeners.splice(index, 1);
    },
    removeAllListeners() {
      listeners.length = 0;
    },
    async trigger(...args) {
      const [details, ...rest] = args;
      const matchingListeners = listeners.filter((l) => matchesFilter(l.filter, details));
      return await Promise.all(
        matchingListeners.map((l) => {
          const filteredDetails = applyExtraInfoSpec(details, l.extraInfoSpec, options);
          return l.callback(filteredDetails, ...rest);
        }),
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

const onActionIgnored =
  defineEventWithTrigger<
    (details: { action: `${Browser.webRequest.IgnoredActionType}`; requestId: string }) => void
  >();

const onAuthRequired = defineWebRequestEvent<
  Browser.webRequest.OnAuthRequiredDetails,
  (
    details: Browser.webRequest.OnAuthRequiredDetails,
    asyncCallback?: (response: Browser.webRequest.BlockingResponse) => void,
  ) => Browser.webRequest.BlockingResponse | undefined,
  `${Browser.webRequest.OnAuthRequiredOptions}`[]
>({
  extraInfoFields: {
    responseHeaders: ['responseHeaders'],
  },
});

const onBeforeRedirect = defineWebRequestEvent<
  Browser.webRequest.OnBeforeRedirectDetails,
  (details: Browser.webRequest.OnBeforeRedirectDetails) => void,
  `${Browser.webRequest.OnBeforeRedirectOptions}`[]
>({
  extraInfoFields: {
    responseHeaders: ['responseHeaders'],
  },
});

const onBeforeRequest = defineWebRequestEvent<
  Browser.webRequest.OnBeforeRequestDetails,
  (
    details: Browser.webRequest.OnBeforeRequestDetails,
  ) => Browser.webRequest.BlockingResponse | undefined,
  `${Browser.webRequest.OnBeforeRequestOptions}`[]
>({
  extraInfoFields: {
    requestBody: ['requestBody'],
  },
});

const onBeforeSendHeaders = defineWebRequestEvent<
  Browser.webRequest.OnBeforeSendHeadersDetails,
  (
    details: Browser.webRequest.OnBeforeSendHeadersDetails,
  ) => Browser.webRequest.BlockingResponse | undefined,
  `${Browser.webRequest.OnBeforeSendHeadersOptions}`[]
>({
  extraInfoFields: {
    requestHeaders: ['requestHeaders'],
  },
});

const onCompleted = defineWebRequestEvent<
  Browser.webRequest.OnCompletedDetails,
  (details: Browser.webRequest.OnCompletedDetails) => void,
  `${Browser.webRequest.OnCompletedOptions}`[]
>({
  extraInfoFields: {
    responseHeaders: ['responseHeaders'],
  },
});

const onErrorOccurred = defineWebRequestEvent<
  Browser.webRequest.OnErrorOccurredDetails,
  (details: Browser.webRequest.OnErrorOccurredDetails) => void,
  `${Browser.webRequest.OnErrorOccurredOptions}`[]
>();

const onHeadersReceived = defineWebRequestEvent<
  Browser.webRequest.OnHeadersReceivedDetails,
  (
    details: Browser.webRequest.OnHeadersReceivedDetails,
  ) => Browser.webRequest.BlockingResponse | undefined,
  `${Browser.webRequest.OnHeadersReceivedOptions}`[]
>({
  extraInfoFields: {
    responseHeaders: ['responseHeaders'],
    securityInfo: ['securityInfo', 'securityInfoRawDer'],
  },
  transformDetails(details, extraInfoSpec) {
    if (
      details.securityInfo &&
      !extraInfoSpec?.includes('securityInfoRawDer') &&
      details.securityInfo.certificates.some((cert) => 'rawDER' in cert)
    ) {
      return {
        ...details,
        securityInfo: {
          ...details.securityInfo,
          certificates: details.securityInfo.certificates.map(({ rawDER: _, ...cert }) => cert),
        },
      };
    }
    return details;
  },
});

const onResponseStarted = defineWebRequestEvent<
  Browser.webRequest.OnResponseStartedDetails,
  (details: Browser.webRequest.OnResponseStartedDetails) => void,
  `${Browser.webRequest.OnResponseStartedOptions}`[]
>({
  extraInfoFields: {
    responseHeaders: ['responseHeaders'],
  },
});

const onSendHeaders = defineWebRequestEvent<
  Browser.webRequest.OnSendHeadersDetails,
  (details: Browser.webRequest.OnSendHeadersDetails) => void,
  `${Browser.webRequest.OnSendHeadersOptions}`[]
>({
  extraInfoFields: {
    requestHeaders: ['requestHeaders'],
  },
});

export const webRequest: WebRequestOverrides = {
  // Enums
  IgnoredActionType,
  OnAuthRequiredOptions,
  OnBeforeRedirectOptions,
  OnBeforeRequestOptions,
  OnBeforeSendHeadersOptions,
  OnCompletedOptions,
  OnErrorOccurredOptions,
  OnHeadersReceivedOptions,
  OnResponseStartedOptions,
  OnSendHeadersOptions,
  ResourceType,
  resetState() {
    onActionIgnored.removeAllListeners();
    onAuthRequired.removeAllListeners();
    onBeforeRedirect.removeAllListeners();
    onBeforeRequest.removeAllListeners();
    onBeforeSendHeaders.removeAllListeners();
    onCompleted.removeAllListeners();
    onErrorOccurred.removeAllListeners();
    onHeadersReceived.removeAllListeners();
    onResponseStarted.removeAllListeners();
    onSendHeaders.removeAllListeners();
  },
  handlerBehaviorChanged(arg1?) {
    const callback = callbackOrUndefined(arg1);
    return promiseOrCallback(callback, () => {
      // No-op in memory
    });
  },
  onActionIgnored,
  onAuthRequired,
  onBeforeRedirect,
  onBeforeRequest,
  onBeforeSendHeaders,
  onCompleted,
  onErrorOccurred,
  onHeadersReceived,
  onResponseStarted,
  onSendHeaders,
};
