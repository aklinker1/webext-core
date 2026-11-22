# Changelog

## v2.0.2

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v2.0.1...fake-browser-v2.0.2)

### 🩹 Fixes

- Include `LICENSE` in NPM package ([`4b07207`](https://github.com/aklinker1/webext-core/commit/4b0720741de63631f0c712636ea3b9d6ff8a7fd8))

### 🏡 Chore

- **deps**: Upgrade `@aklinker1/buildc` to v2 ([`57e3745`](https://github.com/aklinker1/webext-core/commit/57e3745a649fa78cf84bd4f6fa8d3fda8c1531fe))

### ❤️ Contributors

- [@aklinker1](https://github.com/aklinker1)

## v2.0.1

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v2.0.0...fake-browser-v2.0.1)

### 🩹 Fixes

- Respect `active: true` in `tabs.create` ([`4d7bde0`](https://github.com/aklinker1/webext-core/commit/4d7bde0e24226147b9689436a462d7f5282a6533))
- Make `runtime.id` writable ([`004b120`](https://github.com/aklinker1/webext-core/commit/004b12029f4ca06b09c98a9155bb297d6c063649))

### ❤️ Contributors

- [@aklinker1](https://github.com/aklinker1)

## v2.0.0

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.5.2...fake-browser-v2.0.0)

### 🚀 Features

- Add callback support for implementing the `chrome` API ([#163](https://github.com/aklinker1/webext-core/pull/163))

### 🏡 Chore

- Reduce size of generated code (ESM: 253 -> 138 kB) ([`5a4a617`](https://github.com/aklinker1/webext-core/commit/5a4a617be6464aed9e8d448aa390dab2ec0432cb))
- Cleanup types, update docs ([`0ed8fa2`](https://github.com/aklinker1/webext-core/commit/0ed8fa25c60145fc2e8cd32093897b0caee70514))
- Drop CJS support ([#164](https://github.com/aklinker1/webext-core/pull/164))
- Standardize `IIFE` filenames `lib/index.global.js` -> `dist/index.iife.js` ([#165](https://github.com/aklinker1/webext-core/pull/165))

### ⚠️ Breaking Changes

- Migrating from the `webextension-polyfill` API to `@types/chrome` has a few gotchas:
  1.  Messaging has changed - use `sendResponse` instead of returning a promise in the `onMessage` callback. If you use `@webext-core/messaging`, update to v4 you don't need to worry about this. If you mocked any of the messaging APIs, convert to using callbacks in the mocks as well.
  2.  API types have changed - they're now based on `@wxt-dev/browser` (based on `@types/chrome`), so firefox APIs present in the polyfill are missing. Mock them or [extend the shape of the `browser` variable manually](https://wxt.dev/guide/essentials/extension-apis.html#add-firefox-types)
- Drop CJS support
- Standardize `IIFE` filenames `lib/index.global.js` -> `dist/index.iife.js`

### ❤️ Contributors

- [@aklinker1](https://github.com/aklinker1)

## v1.5.2

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.5.1...fake-browser-v1.5.2)

### 🩹 Fixes

- Relax `webextension-polyfill` version range (#153)

### ❤️ Contributors

- Aaron <aaronklinker1@gmail.com>

## v1.5.1

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.5.0...fake-browser-v1.5.1)

### 🩹 Fixes

- Don't use directory import for auto-setup module ([`8168516`](https://github.com/aklinker1/webext-core/commit/816851683f3bf7fd5d79e938ec213a5eabb5140d))

### 📖 Documentation

- Add historical release notes to CHANGELOG.md files ([`e9762ad`](https://github.com/aklinker1/webext-core/commit/e9762adc1dad49f44812759a4fade8e326fe78fa))

### 🏡 Chore

- Use `oxlint` and `oxfmt` (#152)
- Move to `tsdown`, add `publint`, cleanup `package.json`s (#149)
- Move to `bun test` (#148)
- Cleanup dependencies (#147)

### ❤️ Contributors

- Aaron <aaronklinker1@gmail.com>

## v1.5.0

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.4.1...fake-browser-v1.5.0)

### 🚀 Features

- Add `/auto` submodule for auto-stubbing (#146)

### ❤️ Contributors

- Aaron <aaronklinker1@gmail.com>

## v1.4.1

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.4.0...fake-browser-v1.4.1)

### 🩹 Fixes

- Add prepack script to fix new publish workflow ([`536c73e`](https://github.com/aklinker1/webext-core/commit/536c73e710cbebf41d0afeeca7a2100d904401ac))

### ❤️ Contributors

- Aaron <aaronklinker1@gmail.com>

## v1.4.0

[compare changes](https://github.com/aklinker1/webext-core/compare/fake-browser-v1.3.4...fake-browser-v1.4.0)

### 🚀 Features

- **fake-browser**: Action API in-memory implementation. (#101)

### 🩹 Fixes

- Make `@types/webextension-polyfill` a production dependency

### 📖 Documentation

- Fix redirects (#127)

### ❤️ Contributors

- spookyuser <spookyuser@users.noreply.github.com>
- Gliches <nishumurmu017@gmail.com>
- Aaron <aaronklinker1@gmail.com>
- Artem Prokop <44642024+ExposedCat@users.noreply.github.com>

## v1.3.4

### Bug Fixes

- No changes, force a new release (35eadb09ccdd599df01aea886ce7d63c3237d42a)

## v1.3.3

### Bug Fixes

- Push new tabs to tabList on creation (#106) (ec71c77f2f4daa696c3a6c1247a58cfe91acbb46)
- Removing window fires event handler (#107) (5e411c322561be3561222ca248e8226972d526e1)

## v1.3.2

### Bug Fixes

- ensure nested objects are not mutated on set operation (#84) (b93210fd80fe4126ae6ea7d9dba89f97e51a630e)

## v1.3.1

### Bug Fixes

- Correctly handle when a key is set to `null` in storage (cb5dec730a7bee96394610a210083447de1e22d7)

## v1.3.0

### Features

- Upgrade `webextension-polyfill` types to 0.10.5 (#46) (cbfc4e515909087e9129ae90061457fb8ad5923e)

## v1.2.2

### Bug Fixes

- Return first response from multiple message listeners (bbce903530310f94a230d59a8c6addff693dd792)

## v1.2.1

### Bug Fixes

- Implement `runtime.getURL` (270bd8f99de4884c6149cfe6caf402f7fc2e5aef)

## v1.2.0

### Features

- Implement notifications API (#17) (735fe02875521284e0c60df160982d542155cd3e)

## v1.1.0

### Features

- Add `webNavigation` implementation (35255acc3afdcee9c86f3cb5eef3a3f3d5c5cdad)

## v1.0.4

### Bug Fixes

- reset the `runtime.id` (aeedf4edee5289d7338831c026c37cec9857c2aa)

## v1.0.3

### Bug Fixes

- Output iife format (209433fed82378dff8d33eb23118ee4f2bbc6e03)

## v1.0.2

### Bug Fixes

- **fake-browser:** Fix typos in README (249627b1ce912a201057ac783fbaef3c47b9a0d1)

## v1.0.1

### Bug Fixes

- **fake-browser:** add missing metadata to package.json (af7e6471f8bed397bfe061d8ec326d990b848cd1)
- **fake-browser:** Generate base implementation (#3) (6c7e3dfac7fc426406514bbb415a6deaf4de4cb4)

## v1.0.0

### Features

- Implement `alarms` API
- Implement `storage` API
- Implement `runtime` messaging
- Implement some `runtime` events (`onStartup`, `onSuspend`, `onSuspendCanceled`, `onInstalled`, `onUpdateAvailable`)
