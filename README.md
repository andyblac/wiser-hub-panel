# Wiser Hub Panel

A Home Assistant sidebar panel bundled with [Wiser Home](https://github.com/asantaga/wiserHomeAssistantPlatform). It discovers
the entities and devices exposed by each configured Wiser hub and presents
them as an overview, live controls, diagnostics and recent history charts.

Install or update the Wiser Home integration, then open the Hub view from the
Wiser sidebar.

## Features

- Automatic per-hub discovery from Home Assistant's entity and device registries
- Dynamic groups for hub heating, hot water, seasonal comfort, environment, energy and tariffs,
  controls, actions and diagnostics
- Immediate controls for switches, lights, covers, buttons, selects and numbers
- 24-hour charts for available numeric Wiser sensors
- Availability, low-battery, disabled-device and disabled-entity summaries
- Administrator visual editor for per-hub section and entity visibility
- Responsive layouts for desktop and mobile

The **Heating** group includes supported heating-channel activity and demand
entities. On OpenTherm systems, the panel groups available boiler readings and
diagnostics separately.

The **Energy tariffs** section groups the hub’s current price, daily average,
×100 price sensors, current-day interval count and forecast interval count. It
uses registry translation keys, so renamed entities remain grouped correctly.
The section is hidden when the selected hub has no enabled tariff entities and
supports the same visibility, ordering and collapse settings as other sections.

The **Seasonal comfort** section groups the hub’s seasonal/summer comfort
switches, indoor/outdoor discomfort thresholds, comfort status and related
weather readings. It is hidden when empty and uses the same hub scope,
visibility, ordering and collapse controls as the other sections. Entities disabled
by the integration or by the user are excluded, even if old state data remains.

The panel follows Home Assistant’s language, including regional language codes.
Translations cover Danish, Dutch, English, Finnish, French, German, Hungarian,
Norwegian Bokmål, Portuguese, Spanish and Swedish. Native Home Assistant labels
continue to use HA’s own translations. All catalogue files are bundled automatically.

## Development

Use Node.js 22 or newer and install Chromium for the browser tests.

```bash
npm ci
npx playwright install chromium
npm test
npm run build:dev
```

The generated release asset is `dist/wiser-hub-panel.js`.

## Build commands

Builds format source files with Prettier locally. CI checks formatting before bundling. Test builds also check formatting.

Run from this repository with Node dependencies already installed:

```sh
node scripts/build.mjs --dev
node scripts/build.mjs --release
```

These commands are shared by all Wiser cards and panels. The dev command advances
the development version; the release command prepares its final release version.
The existing `npm run build:dev` and `npm run build:release` aliases also work.
