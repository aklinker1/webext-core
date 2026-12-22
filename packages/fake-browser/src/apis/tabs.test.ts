import { describe, it, expect, vi, beforeEach } from 'bun:test';

import { fakeBrowser } from '../index';

describe('tabs', () => {
  beforeEach(fakeBrowser.reset);

  describe('create', () => {
    it('should create a new tab and add it to tabList', async () => {
      const newTab = await fakeBrowser.tabs.create({ url: 'https://example.com' });

      expect(newTab).toBeDefined();
      expect(newTab.id).toBe(1);
      expect(newTab.url).toBe('https://example.com');

      const tabs = await fakeBrowser.tabs.query({});
      expect(tabs).toHaveLength(2); // default tab + new tab
    });

    it('should trigger onCreated event', async () => {
      const listener = vi.fn();
      fakeBrowser.tabs.onCreated.addListener(listener);

      const newTab = await fakeBrowser.tabs.create({ url: 'https://example.com' });

      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          id: newTab.id,
          url: 'https://example.com',
        }),
      );
    });
  });

  describe('query', () => {
    it('should filter tabs by windowId', async () => {
      const window2 = await fakeBrowser.windows.create();
      await fakeBrowser.tabs.create({ url: 'https://window1.com' });
      await fakeBrowser.tabs.create({
        url: 'https://window2.com',
        windowId: window2!.id,
      });

      const window1Tabs = await fakeBrowser.tabs.query({ windowId: 0 });
      expect(window1Tabs).toHaveLength(2); // default + tab1

      const window2Tabs = await fakeBrowser.tabs.query({ windowId: window2!.id });
      expect(window2Tabs).toHaveLength(1);
      expect(window2Tabs[0].url).toBe('https://window2.com');
    });
  });

  describe('remove', () => {
    it('should remove the tab and trigger onRemoved with its windowId', async () => {
      const listener = vi.fn();
      fakeBrowser.tabs.onRemoved.addListener(listener);
      const tab = await fakeBrowser.tabs.create({ url: 'https://example.com' });

      await fakeBrowser.tabs.remove(tab.id!);

      const tabs = await fakeBrowser.tabs.query({});
      expect(tabs.map((t) => t.id)).toEqual([0]); // default tab
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(tab.id, {
        windowId: tab.windowId,
        isWindowClosing: false,
      });
    });

    it("should not affect another window whose id matches the tab's id", async () => {
      const listener = vi.fn();
      fakeBrowser.tabs.onRemoved.addListener(listener);
      const window1 = await fakeBrowser.windows.create();
      const window2 = await fakeBrowser.windows.create();
      const tab = await fakeBrowser.tabs.create({ windowId: window2!.id });
      expect(tab.id).toBe(window1!.id);

      await fakeBrowser.tabs.remove(tab.id!);

      expect(listener).toHaveBeenCalledWith(tab.id, {
        windowId: window2!.id,
        isWindowClosing: false,
      });
      const windows = await fakeBrowser.windows.getAll();
      expect(windows.map((w) => w.id)).toEqual([0, window1!.id]); // default window + window1
    });
  });
});
