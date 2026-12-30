const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const elements = {};
  const context = {
    console,
    Intl,
    Date,
    window: {},
    requestAnimationFrame(callback) {
      callback();
      return 1;
    },
    cancelAnimationFrame() {},
    CustomEvent: class {
      constructor(type, options) {
        this.type = type;
        Object.assign(this, options);
      }
    },
    HTMLElement: class {
      attachShadow() {
        this.shadowRoot = {
          host: this,
          activeElement: null,
          innerHTML: "",
          addEventListener() {},
          querySelector() {
            return null;
          },
        };
      }
      dispatchEvent(event) {
        this.lastEvent = event;
      }
    },
    customElements: {
      get(name) {
        return elements[name];
      },
      define(name, constructor) {
        elements[name] = constructor;
      },
    },
  };
  const languages = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => name.slice(0, -5));
  const translations = Object.fromEntries(
    languages.map((language) => [
      language,
      JSON.parse(
        fs.readFileSync(
          path.join(__dirname, `../src/localize/languages/${language}.json`),
          "utf8",
        ),
      ),
    ]),
  );
  const source = fs
    .readFileSync(path.join(__dirname, "../src/wiser-hub-panel.js"), "utf8")
    .replaceAll("__WISER_HUB_TRANSLATIONS__", JSON.stringify(translations));
  vm.runInNewContext(source, context);
  return {
    Panel: elements["wiser-hub-panel"],
    helpers: context.window.WiserHubPanelTest,
    context,
  };
}

const state = (entity_id, value, attributes = {}) => ({
  entity_id,
  state: String(value),
  attributes,
  last_changed: "2026-10-01T08:00:00Z",
});

test("registers only the Wiser Hub panel custom element", () => {
  const { Panel } = setup();
  assert.equal(typeof Panel, "function");
  assert.equal(Panel.panelApiVersion, 1);
});

test("matches responsive group columns to the available panel width", () => {
  const { helpers } = setup();
  assert.equal(helpers.groupColumnCount(0), 1);
  assert.equal(helpers.groupColumnCount(895), 1);
  assert.equal(helpers.groupColumnCount(896), 2);
  assert.equal(helpers.groupColumnCount(1311), 2);
  assert.equal(helpers.groupColumnCount(1312), 3);
  assert.equal(helpers.groupColumnCount(1727), 3);
  assert.equal(helpers.groupColumnCount(1728), 4);
  assert.equal(helpers.groupColumnCount(4000), 4);
});

test("normalizes configured section ordering", () => {
  const { helpers } = setup();
  assert.deepEqual(
    Array.from(
      helpers.orderedGroupKeys(["sensors", "controls", "sensors", "unknown"]),
    ),
    [
      "sensors",
      "controls",
      "actions",
      "heating",
      "opentherm",
      "seasonal_comfort",
      "environment",
      "energy",
      "tariffs",
      "safety",
      "diagnostics",
      "system",
    ],
  );
});

test("flows ordered sections horizontally or vertically", () => {
  const { helpers } = setup();
  const groups = [
    ["controls", 9],
    ["actions", 3],
    ["environment", 5],
    ["energy", 4],
    ["heating", 3],
    ["safety", 5],
    ["sensors", 8],
    ["diagnostics", 3],
  ].map(([key, weight]) => ({ key, weight }));
  assert.deepEqual(
    Array.from(helpers.horizontalGroupColumns(groups, 3), (column) =>
      Array.from(column, (group) => group.key),
    ),
    [
      ["controls", "diagnostics"],
      ["actions", "energy", "safety"],
      ["environment", "heating", "sensors"],
    ],
  );
  assert.deepEqual(
    Array.from(helpers.verticalGroupColumns(groups, 3), (column) =>
      Array.from(column, (group) => group.key),
    ),
    [
      ["controls", "actions"],
      ["environment", "energy", "heating"],
      ["safety", "sensors", "diagnostics"],
    ],
  );
});

test("localizes panel labels from Home Assistant's language", () => {
  const { helpers } = setup();
  assert.equal(helpers.languageFor({ locale: { language: "en-GB" } }), "en-GB");
  assert.equal(helpers.languageFor({ language: "fr-FR" }), "fr");
  assert.equal(helpers.languageFor({ language: "de-DE" }), "de");
  assert.equal(helpers.languageFor({ language: "hu-HU" }), "hu");
  assert.equal(
    helpers.localize("panel.needs_attention", {
      language: "en-GB",
      localize: () => "Native attention",
    }),
    "Native attention",
  );
  assert.equal(
    helpers.localize("panel.at_a_glance", { language: "fr" }),
    "Vue d’ensemble",
  );
  assert.equal(
    helpers.localize("group.controls", { language: "de" }),
    "Hub-Steuerung",
  );
  assert.equal(
    helpers.localize("panel.at_a_glance", { language: "hu" }),
    "Áttekintés",
  );
  assert.equal(
    helpers.localize("panel.at_a_glance", { language: "es" }),
    "De un vistazo",
  );
  assert.equal(
    helpers.localize("panel.at_a_glance", { language: "ja" }),
    "At a glance",
  );
  const nativeKeys = {
    "common.close": "ui.card.cover.close_cover",
    "common.cancel": "ui.common.cancel",
    "common.details": "ui.dialogs.more_info_control.details",
    "common.loading": "ui.common.loading",
    "common.open": "ui.card.cover.open_cover",
    "common.refresh": "ui.common.refresh",
    "common.retry": "ui.panel.app.retry",
    "common.run": "ui.card.service.run",
    "common.save": "ui.common.save",
    "common.stop": "ui.card.cover.stop_cover",
    "common.turn_off": "ui.card.common.turn_off",
    "common.turn_on": "ui.card.common.turn_on",
    "group.energy": "panel.energy",
    "group.sensors": "ui.panel.config.devices.entities.sensor",
    "panel.device_one": "ui.panel.config.devices.type.device_heading",
    "panel.device_other": "ui.panel.config.devices.caption",
    "panel.download_diagnostics":
      "ui.panel.config.devices.download_diagnostics",
    "panel.entities": "ui.panel.config.devices.entities.entities",
    "panel.entity_visibility": "ui.panel.config.devices.entities.entities",
    "panel.unavailable": "state.default.unavailable",
  };
  const nativeHass = { language: "fr", localize: (key) => `native:${key}` };
  for (const [key, nativeKey] of Object.entries(nativeKeys)) {
    assert.equal(helpers.localize(key, nativeHass), `native:${nativeKey}`);
  }
});

test("keeps translated locale keys and placeholders aligned with English", () => {
  const languages = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json") && !name.startsWith("en-"))
    .map((name) => name.slice(0, -5));
  const english = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../src/localize/languages/en-US.json"),
      "utf8",
    ),
  );
  const placeholders = (value) =>
    [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const language of languages) {
    const translated = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, `../src/localize/languages/${language}.json`),
        "utf8",
      ),
    );
    assert.deepEqual(
      Object.keys(translated).sort(),
      Object.keys(english).sort(),
      language,
    );
    for (const key of Object.keys(english)) {
      assert.deepEqual(
        placeholders(translated[key]),
        placeholders(english[key]),
        `${language}: ${key}`,
      );
    }
  }
});

test("uses Home Assistant's native entity name and state formatters", () => {
  const { Panel, helpers } = setup();
  const entity = state("sensor.boiler", 12.5, {
    friendly_name: "Fallback boiler",
  });
  let nameType;
  const hass = {
    formatEntityName: (_state, type) => {
      nameType = type;
      return "Native boiler name";
    },
    formatEntityState: (stateObject) => `Native ${stateObject.state}`,
  };
  assert.equal(
    helpers.entityName(entity, { entity_id: entity.entity_id }, hass),
    "Native boiler name",
  );
  assert.equal(nameType.type, "entity");
  assert.equal(
    helpers.entityName(entity, {
      entity_id: entity.entity_id,
      original_name: "Boiler output",
    }),
    "Boiler output",
  );
  const panel = new Panel();
  panel._hass = { ...hass, states: { [entity.entity_id]: entity } };
  assert.equal(panel._formatState(entity), "Native 12.5");
  assert.equal(panel._formatHistoryValue(entity, 10.126), "Native 10.126");

  const icon = { dataset: { stateIcon: entity.entity_id } };
  const display = { dataset: { stateDisplay: entity.entity_id } };
  panel.shadowRoot.querySelectorAll = (selector) =>
    selector === "[data-state-icon]" ? [icon] : [display];
  panel._hydrateNativeEntityElements();
  assert.equal(icon.stateObj, entity);
  assert.equal(icon.stateColor, true);
  assert.equal(display.stateObj, entity);
  assert.equal(display.hass, panel._hass);
});

test("groups dynamically discovered entity types", () => {
  const { helpers } = setup();
  const classify = (entity_id, attributes = {}, entry = {}) =>
    helpers.groupFor({ entity_id, ...entry }, state(entity_id, 1, attributes));
  assert.equal(classify("climate.lounge"), "heating");
  assert.equal(classify("switch.away_mode"), "controls");
  assert.equal(classify("cover.hub_output"), "controls");
  assert.equal(
    classify("sensor.hub_power", { device_class: "power" }),
    "energy",
  );
  assert.equal(
    classify("sensor.room_temperature", { device_class: "temperature" }),
    "environment",
  );
  assert.equal(
    classify("sensor.hub_signal", { device_class: "signal_strength" }),
    "diagnostics",
  );
  assert.equal(
    classify("select.heating_mode", {}, { entity_category: "config" }),
    "controls",
  );
  assert.equal(classify("button.identify"), "actions");
});

test("groups heating activity and demand by registry identity even after renaming", () => {
  const { helpers } = setup();
  const keys = {
    binary_sensor: [
      "heating_active",
      "heating_channel_active",
      "hot_water_circuit_active",
      "hot_water_active",
    ],
    sensor: [
      "heating",
      "heating_channel",
      "heating_demand",
      "heating_demand_channel",
      "hot_water_demand",
    ],
  };
  for (const [domain, names] of Object.entries(keys)) {
    for (const translation_key of names) {
      const entity_id = `${domain}.renamed_output`;
      const entry = { entity_id, translation_key, name: "Custom name" };
      assert.equal(
        helpers.groupFor(entry, state(entity_id, "unavailable")),
        "heating",
      );
    }
  }
  assert.equal(
    helpers.groupFor(
      { entity_id: "binary_sensor.flame", translation_key: "flame_active" },
      state("binary_sensor.flame", "on"),
    ),
    "opentherm",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "binary_sensor.other" },
      state("binary_sensor.other", "on", { friendly_name: "Heating active" }),
    ),
    "safety",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "sensor.other", translation_key: "heating_active" },
      state("sensor.other", 1),
    ),
    "sensors",
  );
  assert.equal(
    helpers.localize("group.heating", { language: "en-GB" }),
    "Heating & Hot water",
  );
});

test("OpenTherm keeps protocol readings and diagnostics together without moving circuit controls", () => {
  const { helpers } = setup();
  for (const [domain, key, attributes, category] of [
    ["sensor", "boiler_flow_temperature", { device_class: "temperature" }],
    ["sensor", "ch_return_temperature", { device_class: "temperature" }],
    ["sensor", "relative_modulation_level", {}],
    ["sensor", "estimated_boiler_output", { device_class: "power" }],
    ["sensor", "connection_status", {}, "diagnostic"],
    ["sensor", "flame_statistics", { device_class: "duration" }],
    ["binary_sensor", "flame_active", { device_class: "running" }],
    ["binary_sensor", "central_heating_active", { device_class: "running" }],
    [
      "binary_sensor",
      "boiler_fault",
      { device_class: "problem" },
      "diagnostic",
    ],
  ]) {
    const id = `${domain}.renamed`;
    assert.equal(
      helpers.groupFor(
        { entity_id: id, translation_key: key, entity_category: category },
        state(id, "unavailable", attributes),
      ),
      "opentherm",
    );
  }
  assert.equal(
    helpers.groupFor(
      { entity_id: "water_heater.opentherm_hot_water" },
      state("water_heater.opentherm_hot_water", "Auto"),
    ),
    "heating",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "binary_sensor.circuit", translation_key: "heating_active" },
      state("binary_sensor.circuit", "on"),
    ),
    "heating",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "sensor.unrelated" },
      state("sensor.unrelated", 20, { friendly_name: "OpenTherm reading" }),
    ),
    "sensors",
  );
  assert.equal(
    helpers.localize("group.opentherm", { language: "en-GB" }),
    "OpenTherm",
  );
});

test("builds bounded chart geometry for live recorder data", () => {
  const { helpers } = setup();
  const graph = helpers.chartPoints([
    { value: 10 },
    { value: 20 },
    { value: 15 },
  ]);
  assert.equal(graph.min, 10);
  assert.equal(graph.max, 20);
  assert.match(graph.points, /^0\.0,81\.0 150\.0,5\.0 300\.0,43\.0$/);
  assert.equal(helpers.chartPoints([]).points, "");
  assert.equal(helpers.chartPoints([]).min, null);
  assert.equal(helpers.chartPoints([]).max, null);
});

test("keeps fixed hub capability values out of history charts", () => {
  const { helpers } = setup();
  const capacity = state("sensor.maximum_boiler_capacity", 30, {
    friendly_name: "Wiser HeatHub Maximum boiler capacity",
    device_class: "power",
  });
  const output = state("sensor.estimated_boiler_output", 12, {
    friendly_name: "Wiser HeatHub Estimated boiler output",
    device_class: "power",
  });
  assert.equal(
    helpers.chartable({ entity_id: capacity.entity_id }, capacity),
    false,
  );
  assert.equal(
    helpers.chartable({ entity_id: output.entity_id }, output),
    true,
  );
});

test("does not report an unpressed Home Assistant button as unavailable", () => {
  const { helpers } = setup();
  assert.equal(
    helpers.unavailable(state("button.boost_all", "unknown")),
    false,
  );
  assert.equal(
    helpers.unavailable(state("sensor.offline", "unavailable")),
    true,
  );
  assert.equal(helpers.unavailable(undefined), true);
});

test("discovers only enabled Wiser entities for the selected hub", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  const requests = [];
  panel._hass = {
    states: {
      "sensor.temperature": state("sensor.temperature", 20, {
        device_class: "temperature",
      }),
      "sensor.disabled": state("sensor.disabled", 10),
      "sensor.room_offline": state("sensor.room_offline", "unavailable", {
        friendly_name: "Room sensor",
      }),
      "sensor.other": state("sensor.other", 5),
    },
    callWS: async ({ type }) => {
      requests.push(type);
      return {
        "config/entity_registry/list": [
          {
            entity_id: "sensor.temperature",
            platform: "wiser",
            config_entry_id: "hub-a",
            device_id: "device-a",
          },
          {
            entity_id: "sensor.disabled",
            platform: "wiser",
            config_entry_id: "hub-a",
            device_id: "device-a",
            disabled_by: "integration",
          },
          {
            entity_id: "sensor.child",
            platform: "wiser",
            config_entry_id: "hub-a",
            device_id: "device-child",
          },
          {
            entity_id: "sensor.room_offline",
            platform: "wiser",
            config_entry_id: "hub-a",
            device_id: "room-a",
          },
          {
            entity_id: "sensor.other",
            platform: "wiser",
            config_entry_id: "hub-b",
            device_id: "device-b",
          },
          {
            entity_id: "sensor.foreign",
            platform: "other",
            config_entry_id: "hub-a",
          },
        ],
        "config/device_registry/list": [
          {
            id: "device-a",
            config_entries: ["hub-a"],
            manufacturer: "Drayton",
            model: "HubR",
          },
          {
            id: "device-child",
            config_entries: ["hub-a"],
            via_device_id: "device-a",
            model: "Smart plug",
            disabled_by: "user",
          },
          {
            id: "room-a",
            config_entries: ["hub-a"],
            via_device_id: "device-a",
            identifiers: [["wiser", "Home room 7"]],
            model: "Room",
          },
        ],
      }[type];
    },
  };
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  panel._loadHistory = () => {};
  await panel._discover();
  assert.deepEqual(requests.sort(), [
    "config/device_registry/list",
    "config/entity_registry/list",
  ]);
  assert.deepEqual(
    Array.from(panel._hubEntries(), (entry) => entry.entity_id),
    ["sensor.temperature"],
  );
  assert.equal(panel._hubEntries(true).length, 2);
  assert.equal(panel._hubDevices().length, 1);
  assert.equal(panel._integrationDevices().length, 3);
  assert.equal(panel._roomDevices().length, 1);
  const summary = panel._summary();
  assert.equal(summary.devices.length, 3);
  assert.equal(summary.disabledDevices.length, 1);
  assert.equal(summary.rooms.length, 1);
  assert.equal(summary.enabled.length, 1);
  assert.equal(summary.disabled.length, 1);
  assert.equal(summary.offline.length, 1);
  assert.equal(summary.offline[0].entry.entity_id, "sensor.room_offline");
});

test("reads the hub hardware generation from entity attributes", () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._hubEntries = () => [
    { entity_id: "sensor.hub_signal" },
    { entity_id: "sensor.other" },
  ];
  panel._hass = {
    states: {
      "sensor.hub_signal": state("sensor.hub_signal", 80, {
        hardware_generation: 2,
      }),
      "sensor.other": state("sensor.other", 1, {
        hardware_generation: "unknown",
      }),
    },
  };

  assert.equal(panel._hubGeneration(), 2);
  panel._hass.states["sensor.hub_signal"].attributes.hardware_generation = 0;
  assert.equal(panel._hubGeneration(), null);
});

test("discovers when panel configuration arrives before Home Assistant", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  const requests = [];
  panel._loadHistory = () => {};
  panel.panel = { config: { hubs: ["Home"], hub_ids: { Home: "hub-a" } } };
  assert.equal(requests.length, 0);

  panel.hass = {
    states: {},
    callWS: async (message) => {
      requests.push(message.type);
      return [];
    },
  };
  while (panel._discovering)
    await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(requests.sort(), [
    "config/device_registry/list",
    "config/entity_registry/list",
  ]);
  panel.panel = { config: { hubs: ["Home"], hub_ids: { Home: "hub-a" } } };
  assert.equal(requests.length, 2);
});

test("ignores Home Assistant updates unrelated to the selected hub", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const hubState = state("sensor.hub_temperature", 20, {
    device_class: "temperature",
  });
  const previous = {
    states: {
      [hubState.entity_id]: hubState,
      "sensor.unrelated": state("sensor.unrelated", 1),
    },
  };
  panel._hass = previous;
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  panel._entries = [
    {
      entity_id: hubState.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-a",
    },
  ];
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];
  let renders = 0;
  panel._renderSoon = () => {
    renders += 1;
  };

  panel.hass = {
    ...previous,
    states: {
      ...previous.states,
      "sensor.unrelated": state("sensor.unrelated", 2),
    },
  };

  assert.equal(renders, 0);
});

test("refreshes discovery when Home Assistant registries change", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const entities = {};
  const devices = {};
  panel._hass = { states: {}, entities, devices };
  let forced;
  panel._discover = (force) => {
    forced = force;
  };
  panel._renderSoon = () =>
    assert.fail("registry changes should rediscover before rendering");

  panel.hass = { states: {}, entities: { ...entities }, devices };

  assert.equal(forced, true);
});

test("renders when a selected hub state changes", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const hubState = state("sensor.hub_temperature", 20, {
    device_class: "temperature",
  });
  const previous = { states: { [hubState.entity_id]: hubState } };
  panel._hass = previous;
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  panel._entries = [
    {
      entity_id: hubState.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-a",
    },
  ];
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];
  let renders = 0;
  panel._renderSoon = () => {
    renders += 1;
  };

  panel.hass = {
    ...previous,
    states: {
      ...previous.states,
      [hubState.entity_id]: state(hubState.entity_id, 21, hubState.attributes),
    },
  };

  assert.equal(renders, 1);
});

test("renders when a child device attention state changes", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const childState = state("switch.smart_plug", "off");
  const previous = { states: { [childState.entity_id]: childState } };
  panel._hass = previous;
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  panel._entries = [
    {
      entity_id: childState.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-child",
    },
  ];
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
    {
      id: "device-child",
      config_entries: ["hub-a"],
      via_device_id: "device-a",
      model: "Smart plug",
    },
  ];
  let renders = 0;
  panel._renderSoon = () => {
    renders += 1;
  };

  panel.hass = {
    ...previous,
    states: {
      ...previous.states,
      [childState.entity_id]: state(childState.entity_id, "unavailable"),
    },
  };

  assert.equal(renders, 1);
});

test("switches hub tabs with standard keyboard navigation", () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._config = { hubs: ["Home", "Workshop", "Office"] };
  panel._hub = "Home";
  panel._query = "temperature";
  let histories = 0;
  let renders = 0;
  panel._loadHistory = () => {
    histories += 1;
  };
  panel._renderSoon = () => {
    renders += 1;
  };
  let prevented = false;
  const tab = { dataset: { action: "hub", hub: "Home" } };

  panel._keydown({
    key: "ArrowLeft",
    target: { closest: () => tab },
    preventDefault: () => {
      prevented = true;
    },
  });

  assert.equal(panel._hub, "Office");
  assert.equal(panel._query, "");
  assert.equal(panel._pendingHubFocus, "Office");
  assert.equal(histories, 1);
  assert.equal(renders, 1);
  assert.equal(prevented, true);
});

test("preserves the selected hub when Home Assistant recreates the panel", () => {
  const { Panel } = setup();
  const config = {
    panel_id: "registry-panel",
    hubs: ["Home", "Workshop"],
    hub_ids: { Home: "hub-a", Workshop: "hub-b" },
  };
  const firstPanel = new Panel();
  firstPanel.panel = { config };
  firstPanel._loadHistory = () => {};
  firstPanel._renderSoon = () => {};

  firstPanel._selectHub("Workshop");

  const replacementPanel = new Panel();
  replacementPanel.panel = {
    config: {
      ...config,
      card_configs: { Workshop: { show_entity_ids: true } },
    },
  };
  assert.equal(replacementPanel._hub, "Workshop");
});

test("toggles attention details from the summary", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  let focusOptions;
  let scrollOptions;
  const details = {
    hidden: true,
    focus: (options) => {
      focusOptions = options;
    },
    scrollIntoView: (options) => {
      scrollOptions = options;
    },
  };
  panel.shadowRoot.querySelector = (selector) =>
    selector === "#attention-details" ? details : null;
  const attributes = {};
  const target = {
    dataset: { action: "attention" },
    setAttribute: (name, value) => {
      attributes[name] = value;
    },
  };

  await panel._click({ target: { closest: () => target } });

  assert.equal(details.hidden, false);
  assert.equal(attributes["aria-expanded"], "true");
  assert.equal(focusOptions.preventScroll, true);
  assert.equal(scrollOptions.behavior, "smooth");
  assert.equal(scrollOptions.block, "nearest");

  await panel._click({ target: { closest: () => target } });

  assert.equal(details.hidden, true);
  assert.equal(attributes["aria-expanded"], "false");
});

test("downloads diagnostics for the selected hub through a signed path", async () => {
  const { Panel, context } = setup();
  const panel = new Panel();
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  let request;
  panel._hass = {
    callWS: async (message) => {
      request = message;
      return { path: "/signed-diagnostics" };
    },
  };
  let clicked = 0;
  let removed = 0;
  let link;
  context.document = {
    createElement: (tag) => {
      assert.equal(tag, "a");
      link = {
        click: () => {
          clicked += 1;
        },
        remove: () => {
          removed += 1;
        },
      };
      return link;
    },
  };
  let renders = 0;
  panel._renderSoon = () => {
    renders += 1;
  };

  await panel._downloadDiagnostics();

  assert.equal(request.type, "auth/sign_path");
  assert.equal(request.path, "/api/diagnostics/config_entry/hub-a");
  assert.equal(link.href, "/signed-diagnostics");
  assert.equal(link.download, "");
  assert.equal(link.rel, "noopener");
  assert.equal(clicked, 1);
  assert.equal(removed, 1);
  assert.equal(renders, 2);
  assert.equal(panel._diagnosticsBusy, false);
});

test("shows switch changes immediately while Home Assistant confirms the service", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  let release;
  let calls = 0;
  panel._hass = {
    states: { "switch.plug": state("switch.plug", "off") },
    callService: () => {
      calls += 1;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
  };
  panel._renderSoon = () => {};
  const target = {
    dataset: {
      action: "service",
      domain: "switch",
      service: "turn_on",
      entity: "switch.plug",
    },
  };
  const request = panel._click({ target: { closest: () => target } });
  assert.equal(panel._displayState("switch.plug").state, "on");
  assert.equal(panel._busy.has("switch.plug"), true);
  assert.match(
    panel._control(
      { entity_id: "switch.plug" },
      panel._hass.states["switch.plug"],
    ),
    /disabled aria-busy="true"/,
  );
  await panel._click({ target: { closest: () => target } });
  assert.equal(calls, 1);
  release();
  await request;
  assert.equal(panel._busy.has("switch.plug"), false);
});

test("clears a stale error after a successful service action", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._error = "Previous failure";
  panel._hass = { callService: async () => {} };
  let renders = 0;
  panel._renderSoon = () => {
    renders += 1;
  };
  const target = {
    dataset: {
      action: "service",
      domain: "button",
      service: "press",
      entity: "button.identify",
    },
  };

  await panel._click({ target: { closest: () => target } });

  assert.equal(panel._error, "");
  assert.equal(renders, 2);
});

test("clears a stale error after a successful value update", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._error = "Previous failure";
  panel._hass = { callService: async () => {} };
  panel._renderSoon = () => {};

  await panel._change({
    target: {
      dataset: { action: "select", entity: "select.mode" },
      value: "Auto",
    },
  });

  assert.equal(panel._error, "");
});

test("applies per-hub section and entity visibility settings", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const temperature = state("sensor.temperature", 20, {
    device_class: "temperature",
  });
  const output = state("switch.output", "off");
  panel._hass = {
    states: {
      [temperature.entity_id]: temperature,
      [output.entity_id]: output,
    },
  };
  panel._config = {
    hubs: ["Home"],
    hub_ids: { Home: "hub-a" },
    card_configs: {
      Home: {
        hidden_sections: ["history", "controls"],
        hidden_entities: [output.entity_id],
      },
    },
  };
  panel._hub = "Home";
  panel._entries = [
    {
      entity_id: temperature.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-a",
    },
    {
      entity_id: output.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-a",
    },
  ];
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];

  assert.deepEqual(
    Array.from(panel._visibleEntities(), (item) => item.entry.entity_id),
    [temperature.entity_id],
  );
  assert.equal(panel._charts(), "");
  assert.equal(
    panel._groups([{ entry: panel._entries[1], state: output }]),
    "",
  );
  assert.doesNotMatch(
    panel._entityRow({ entry: panel._entries[0], state: temperature }),
    /<small>sensor\.temperature<\/small>/,
  );
  panel._config.card_configs.Home.show_entity_ids = true;
  assert.match(
    panel._entityRow({ entry: panel._entries[0], state: temperature }),
    /<small>sensor\.temperature<\/small>/,
  );
});

test("saves visual visibility settings through the shared panel API", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  let request;
  panel._hass = {
    callWS: async (message) => {
      request = message;
    },
  };
  panel._config = {
    panel_id: "registry-panel",
    hubs: ["Home", "Workshop"],
    card_configs: { Home: { existing: true }, Workshop: { layout: "compact" } },
  };
  panel._hub = "Home";
  panel._editorHub = "Home";
  panel._editorOpen = true;
  panel._editorDrafts = {
    Home: {
      hidden_sections: ["controls"],
      hidden_entities: ["sensor.hidden"],
      show_entity_ids: true,
      section_order: ["actions", "controls"],
      section_flow: "vertical",
    },
  };
  panel._loadHistory = () => {};
  panel._renderSoon = () => {};

  await panel._saveEditor();

  assert.deepEqual(JSON.parse(JSON.stringify(request)), {
    type: "wiser/panel/configure",
    panel_id: "registry-panel",
    configs: {
      Home: {
        existing: true,
        hidden_sections: ["controls"],
        hidden_entities: ["sensor.hidden"],
        show_entity_ids: true,
        section_order: [
          "actions",
          "controls",
          "heating",
          "opentherm",
          "seasonal_comfort",
          "environment",
          "energy",
          "tariffs",
          "safety",
          "sensors",
          "diagnostics",
          "system",
        ],
        section_flow: "vertical",
      },
      Workshop: { layout: "compact" },
    },
  });
  assert.equal(panel._config.card_configs.Home.existing, true);
  assert.equal(panel._config.card_configs.Workshop.layout, "compact");
  assert.equal(panel._editorOpen, false);
  assert.equal(panel._editorDrafts, null);
});

test("opens the visual editor for only the currently selected hub", () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._hass = { user: { is_admin: true } };
  panel._config = {
    panel_id: "registry-panel",
    hubs: ["Home", "Workshop"],
    card_configs: {
      Home: { hidden_sections: ["history"] },
      Workshop: { show_entity_ids: true, section_flow: "vertical" },
    },
  };
  panel._hub = "Workshop";
  panel._renderEditor = () => {};
  panel._ensureSectionFlowControl = () => Promise.resolve(false);

  panel._openEditor();

  assert.equal(panel._editorHub, "Workshop");
  assert.deepEqual(Object.keys(panel._editorDrafts), ["Workshop"]);
  assert.equal(panel._editorDrafts.Workshop.show_entity_ids, true);
  assert.equal(panel._editorDrafts.Workshop.section_flow, "vertical");
});

test("adds accessible labels to search and history charts", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const temperature = state("sensor.hub_temperature", 20, {
    device_class: "temperature",
    friendly_name: "Hub temperature",
  });
  panel._hass = {
    states: { [temperature.entity_id]: temperature },
    localize: (key) =>
      key === "ui.common.refresh" ? "Native refresh charts" : "",
  };
  panel._config = { hubs: ["Home"], hub_ids: { Home: "hub-a" } };
  panel._hub = "Home";
  panel._entries = [
    {
      entity_id: temperature.entity_id,
      platform: "wiser",
      config_entry_id: "hub-a",
      device_id: "device-a",
    },
  ];
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];
  const charts = panel._charts();
  assert.match(charts, /role="img"/);
  assert.match(charts, /aria-label="24-hour history for Hub temperature"/);
  assert.ok(charts.indexOf("</summary>") < charts.indexOf('class="refresh"'));
  assert.match(
    charts,
    /class="refresh"[\s\S]*aria-label="Native refresh charts"/,
  );

  panel._visibleEntities = () => [];
  panel._summary = () => ({
    devices: [],
    disabledDevices: [],
    rooms: [],
    enabled: [],
    disabled: [],
    offline: [],
    batteries: [],
  });
  panel._groups = () => "";
  panel._charts = () => "";
  panel._render();
  assert.match(
    panel.shadowRoot.innerHTML,
    /id="search"[\s\S]*aria-label="Find a hub control or sensor…"/,
  );
  assert.match(
    panel._control(
      { entity_id: "number.target_temperature" },
      state("number.target_temperature", 20, {
        friendly_name: "Target temperature",
        min: 5,
        max: 30,
      }),
    ),
    /aria-label="Target temperature"/,
  );
});

test("allows rendering to resume after the panel reconnects", () => {
  const { Panel, context } = setup();
  const panel = new Panel();
  let cancelled;
  context.cancelAnimationFrame = (frame) => {
    cancelled = frame;
  };
  panel._renderFrame = 42;

  panel.disconnectedCallback();

  assert.equal(cancelled, 42);
  assert.equal(panel._renderFrame, 0);
});

test("restores scroll only after collapsed sections regain their state", () => {
  const { Panel } = setup();
  const panel = new Panel();
  const operations = [];
  let rendered = false;
  let scrollTop = 640;
  const nextGroup = {
    dataset: { group: "diagnostics" },
    _open: true,
    set open(value) {
      this._open = value;
      operations.push(`group:${value}`);
    },
    get open() {
      return this._open;
    },
  };
  const host = {
    get scrollTop() {
      return scrollTop;
    },
    set scrollTop(value) {
      scrollTop = value;
      operations.push(`scroll:${value}`);
    },
  };
  Object.defineProperty(panel.shadowRoot, "innerHTML", {
    get: () => "",
    set: () => {
      rendered = true;
    },
  });
  panel.shadowRoot.host = host;
  panel.shadowRoot.activeElement = null;
  panel.shadowRoot.querySelector = () => null;
  panel.shadowRoot.querySelectorAll = (selector) => {
    if (selector === "details.entity-group") return rendered ? [nextGroup] : [];
    return [];
  };
  panel._hass = { states: {} };
  panel._config = { hubs: ["Home"] };
  panel._hub = "Home";
  panel._sectionStates.set("Home", {
    closedGroups: new Set(["diagnostics"]),
    chartsOpen: true,
  });
  panel._visibleEntities = () => [];
  panel._summary = () => ({
    devices: [],
    disabledDevices: [],
    rooms: [],
    enabled: [],
    disabled: [],
    offline: [],
    batteries: [],
  });
  panel._hubDevice = () => null;
  panel._groups = () => "";
  panel._charts = () => "";
  panel._hydrateNativeEntityElements = () => {};

  panel._render();

  assert.deepEqual(operations, ["group:false", "scroll:640"]);
});

test("persists collapsed sections per panel and hub", () => {
  const { Panel, context } = setup();
  const values = new Map();
  context.window.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const first = new Panel();
  first._config = { panel_id: "panel-a", hubs: ["Home", "Workshop"] };
  first._hub = "Home";
  const home = first._sectionState("Home");
  home.closedGroups.add("diagnostics");
  home.chartsOpen = false;
  first._persistSectionState("Home");

  const restored = new Panel();
  restored._config = { panel_id: "panel-a", hubs: ["Home", "Workshop"] };
  const restoredHome = restored._sectionState("Home");
  const restoredWorkshop = restored._sectionState("Workshop");

  assert.deepEqual(Array.from(restoredHome.closedGroups), ["diagnostics"]);
  assert.equal(restoredHome.chartsOpen, false);
  assert.deepEqual(Array.from(restoredWorkshop.closedGroups), []);
  assert.equal(restoredWorkshop.chartsOpen, true);
});

test("does not rewrite unchanged collapsed state during normal renders", () => {
  const { Panel, context } = setup();
  const panel = new Panel();
  let writes = 0;
  context.window.localStorage = {
    getItem: () => null,
    setItem: () => {
      writes += 1;
    },
  };
  panel._config = { panel_id: "panel-a", hubs: ["Home"] };
  panel._hub = "Home";
  const group = { dataset: { group: "controls" }, open: true };
  const charts = { open: true };
  const content = {
    dataset: { hub: "Home" },
    querySelectorAll: () => [group],
    querySelector: (selector) =>
      selector === "details.charts-section" ? charts : null,
  };
  panel.shadowRoot.querySelector = (selector) =>
    selector === "#hub-panel-content" ? content : null;

  panel._captureSectionState();
  assert.equal(writes, 0);
  group.open = false;
  panel._captureSectionState();
  assert.equal(writes, 1);
});

test("groups all tariff metrics by registry identity even after renaming", () => {
  const { helpers } = setup();
  for (const key of [
    "current_price",
    "current_price_100_multiplier",
    "daily_average",
    "daily_average_100_multiplier",
    "current_day",
    "forecast",
  ]) {
    const entry = {
      entity_id: "sensor.renamed_rate",
      translation_key: `energy_tariff_${key}`,
      name: "My custom name",
    };
    assert.equal(helpers.groupFor(entry, state(entry.entity_id, 0)), "tariffs");
    assert.equal(
      helpers.groupFor(entry, state(entry.entity_id, "unavailable")),
      "tariffs",
    );
  }
  assert.equal(
    helpers.groupFor(
      { entity_id: "sensor.energy_tariff_fake" },
      state("sensor.energy_tariff_fake", 1),
    ),
    "sensors",
  );
  assert.equal(
    helpers.localize("group.tariffs", { language: "en-GB" }),
    "Energy tariffs",
  );
  assert.equal(
    helpers.localize("group.tariffs", { language: "fr" }),
    "Tarifs de l’énergie",
  );
});

test("tariff section is empty by default and obeys hub, disabled and visibility filters", () => {
  const { Panel, helpers } = setup();
  const panel = new Panel();
  panel._hub = "Home";
  panel._config = {
    hubs: ["Home"],
    hub_ids: { Home: "hub-a" },
    card_configs: { Home: {} },
  };
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];
  const entry = {
    entity_id: "sensor.renamed_rate",
    platform: "wiser",
    device_id: "device-a",
    config_entry_id: "hub-a",
    translation_key: "energy_tariff_current_price",
  };
  panel._entries = [];
  panel._hass = { states: {}, language: "en-GB" };
  assert.doesNotMatch(
    panel._groups(panel._visibleEntities()),
    /data-group="tariffs"/,
  );
  panel._entries = [
    entry,
    { ...entry, entity_id: "sensor.disabled_rate", disabled_by: "user" },
    {
      ...entry,
      entity_id: "sensor.foreign_rate",
      config_entry_id: "hub-b",
      device_id: "device-b",
    },
  ];
  panel._hass.states = Object.fromEntries(
    panel._entries.map((item) => [item.entity_id, state(item.entity_id, 0)]),
  );
  const visible = panel._visibleEntities();
  assert.equal(visible.length, 1);
  assert.match(panel._groups(visible), /data-group="tariffs"/);
  assert.match(panel._groups(visible), /Energy tariffs/);
  panel._config.card_configs.Home.hidden_sections = ["tariffs"];
  assert.doesNotMatch(panel._groups(visible), /data-group="tariffs"/);
  const originalOrder = ["system", "energy", "sensors"];
  const order = Array.from(helpers.orderedGroupKeys(originalOrder));
  assert.deepEqual(order.slice(0, 3), originalOrder);
  assert.ok(order.includes("tariffs"));
});

test("includes every Wiser language and resolves regional codes and Norwegian aliases", () => {
  const { helpers } = setup();
  const names = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5))
    .sort();
  for (const language of [
    "da",
    "de",
    "en-GB",
    "en-US",
    "es",
    "fi",
    "fr",
    "hu",
    "nb",
    "nl",
    "pt",
    "sv",
  ]) {
    assert.ok(names.includes(language), `Missing Wiser language: ${language}`);
  }
  for (const [locale, language, label] of [
    ["da-DK", "da", "Energitariffer"],
    ["es-MX", "es", "Tarifas de energía"],
    ["fi-FI", "fi", "Energiatariffit"],
    ["no-NO", "nb", "Energitariffer"],
    ["nb-NO", "nb", "Energitariffer"],
    ["nl-NL", "nl", "Energietarieven"],
    ["pt-BR", "pt", "Tarifas de energia"],
    ["sv-SE", "sv", "Energitariffer"],
  ]) {
    const hass = { locale: { language: locale } };
    assert.equal(helpers.languageFor(hass), language);
    assert.equal(helpers.localize("group.tariffs", hass), label);
    assert.equal(
      helpers
        .localize("panel.chart_history", hass, { name: "Kitchen" })
        .includes("Kitchen"),
      true,
    );
  }
});

test("seasonal comfort groups related controls and weather using registry identity", () => {
  const { helpers, Panel } = setup();
  for (const [domain, key, attributes, category] of [
    ["switch", "seasonal_comfort_enabled", {}, "config"],
    ["switch", "summer_comfort_enabled", {}, "config"],
    [
      "number",
      "indoor_discomfort_temperature",
      { device_class: "temperature" },
      "config",
    ],
    [
      "number",
      "outdoor_discomfort_temperature",
      { device_class: "temperature" },
      "config",
    ],
    ["binary_sensor", "summer_comfort_available", {}, undefined],
    ["binary_sensor", "summer_discomfort_prevention", {}, undefined],
    [
      "sensor",
      "weather_temperature",
      { device_class: "temperature" },
      undefined,
    ],
    [
      "sensor",
      "weather_next_day_2pm_temperature",
      { device_class: "temperature" },
      undefined,
    ],
    ["switch", "respect_seasonal_comfort", {}, undefined],
    ["switch", "respect_summer_comfort", {}, undefined],
    ["switch", "include_in_summer_comfort", {}, undefined],
  ]) {
    const id = `${domain}.renamed_control`;
    assert.equal(
      helpers.groupFor(
        { entity_id: id, translation_key: key, entity_category: category },
        state(id, "unavailable", attributes),
      ),
      "seasonal_comfort",
    );
  }
  assert.equal(
    helpers.groupFor(
      {
        entity_id: "sensor.unrelated",
        translation_key: "seasonal_comfort_enabled",
      },
      state("sensor.unrelated", 20),
    ),
    "sensors",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "switch.comfort", translation_key: "comfort_mode" },
      state("switch.comfort", "on"),
    ),
    "controls",
  );
  assert.equal(
    helpers.groupFor(
      { entity_id: "sensor.seasonal_comfort" },
      state("sensor.seasonal_comfort", 20),
    ),
    "sensors",
  );
  const panel = new Panel();
  panel._hub = "Home";
  panel._config = { hubs: ["Home"], card_configs: { Home: {} } };
  panel._hass = { language: "en-GB", states: {} };
  assert.doesNotMatch(panel._groups([]), /data-group="seasonal_comfort"/);
  const item = {
    entry: {
      entity_id: "switch.custom_name",
      translation_key: "seasonal_comfort_enabled",
    },
    state: state("switch.custom_name", "off"),
  };
  assert.match(panel._groups([item]), /Seasonal comfort/);
  panel._config.card_configs.Home.hidden_sections = ["seasonal_comfort"];
  assert.doesNotMatch(panel._groups([item]), /data-group="seasonal_comfort"/);
});

test("seasonal comfort hides integration-disabled entities even with stale states", () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._hub = "Home";
  panel._config = {
    hubs: ["Home"],
    hub_ids: { Home: "hub-a" },
    card_configs: { Home: {} },
  };
  panel._devices = [
    {
      id: "device-a",
      config_entries: ["hub-a"],
      manufacturer: "Drayton",
      model: "HubR",
    },
  ];
  const entry = {
    entity_id: "binary_sensor.comfort_ready",
    platform: "wiser",
    device_id: "device-a",
    config_entry_id: "hub-a",
    translation_key: "summer_comfort_available",
  };
  panel._hass = {
    language: "en-GB",
    states: { [entry.entity_id]: state(entry.entity_id, "off") },
  };
  for (const disabled_by of ["integration", "user"]) {
    panel._entries = [{ ...entry, disabled_by }];
    assert.equal(panel._visibleEntities().length, 0);
    assert.doesNotMatch(
      panel._groups(panel._visibleEntities()),
      /data-group="seasonal_comfort"/,
    );
  }
  panel._entries = [entry];
  assert.match(
    panel._groups(panel._visibleEntities()),
    /data-group="seasonal_comfort"/,
  );
});

test("default entity labels reuse HA catalogues in the user's language without renaming entities", () => {
  const { helpers } = setup();
  const entity = state("sensor.boiler", 12.5, {
    friendly_name: "Estimated boiler output",
  });
  const entry = {
    entity_id: entity.entity_id,
    platform: "wiser",
    translation_key: "estimated_boiler_output",
    original_name: "Estimated boiler output",
    name: null,
  };
  const hass = {
    localize: (key) =>
      key === "component.wiser.entity.sensor.estimated_boiler_output.name"
        ? "Puissance estimée de la chaudière"
        : "",
    formatEntityName: () => "Estimated boiler output",
  };
  assert.equal(
    helpers.entityName(entity, entry, hass),
    "Puissance estimée de la chaudière",
  );
  assert.equal(
    helpers.entityName(entity, { ...entry, name: "My boiler" }, hass),
    "My boiler",
  );
  assert.equal(entry.original_name, "Estimated boiler output");
  entity.attributes.device_class = "signal_strength";
  assert.equal(
    helpers.entityName(
      entity,
      { ...entry, translation_key: null },
      {
        localize: (key) =>
          key === "component.sensor.entity_component.signal_strength.name"
            ? "Force du signal"
            : "",
      },
    ),
    "Force du signal",
  );
});

test("HA-owned Hub labels have no maintained catalogue copies or English fallback", () => {
  const { helpers } = setup();
  const source = fs.readFileSync(
    path.join(__dirname, "../src/wiser-hub-panel.js"),
    "utf8",
  );
  const block = source.split("const NATIVE_KEYS = {")[1].split("\n  };")[0];
  const keys = [...block.matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]);
  assert.equal(new Set(keys).size, keys.length);
  for (const name of fs.readdirSync(
    path.join(__dirname, "../src/localize/languages"),
  )) {
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "../src/localize/languages", name),
        "utf8",
      ),
    );
    assert.deepEqual(
      keys.filter((key) => Object.hasOwn(catalogue, key)),
      [],
      name,
    );
  }
  for (const key of keys) {
    assert.equal(
      helpers
        .localize(key, {
          language: "fr",
          localize: (native) => `native:${native}`,
        })
        .startsWith("native:"),
      true,
      key,
    );
    assert.equal(
      helpers.localize(key, { language: "fr", localize: (native) => native }),
      "",
      key,
    );
  }
});

test("Hub loads native translations once per language and retries failed loads", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._renderSoon = () => {};
  const calls = [];
  panel._hass = {
    language: "fr",
    loadFragmentTranslation: async (key) => calls.push(key),
    loadBackendTranslation: async (key) => calls.push(key),
  };
  await panel._ensureTranslations();
  await panel._ensureTranslations();
  assert.deepEqual(calls, ["config", "lovelace", "entity", "entity_component"]);
  panel._hass = { ...panel._hass, language: "de" };
  await panel._ensureTranslations();
  assert.equal(calls.length, 8);
  panel._hass = {
    ...panel._hass,
    language: "es",
    loadFragmentTranslation: async () => {
      throw Error("Retry");
    },
  };
  await panel._ensureTranslations();
  assert.equal(panel._translationPromise, undefined);
  panel._hass = {
    ...panel._hass,
    loadFragmentTranslation: async (key) => calls.push(key),
  };
  await panel._ensureTranslations();
  assert.ok(panel._translationPromise);
});

test("attribute-only translation metadata preserves the native device-class name", () => {
  const { helpers } = setup();
  const state = {
    entity_id: "sensor.battery",
    state: "90",
    attributes: { device_class: "battery" },
  };
  const entry = {
    platform: "wiser",
    translation_key: "battery",
    original_name: "Battery",
    name: null,
  };
  const hass = {
    localize: (key) =>
      key === "component.sensor.entity_component.battery.name"
        ? "Batterie"
        : "",
  };
  assert.equal(helpers.entityName(state, entry, hass), "Batterie");
});

test("dynamic HA entity names never format without their required placeholders", () => {
  const { helpers } = setup();
  const entityName = helpers.entityName;
  for (const [domain, key, template, original] of [
    [
      "sensor",
      "heating_demand_channel",
      "Demande de chauffage canal {channel}",
      "Heating demand channel 4",
    ],
    ["button", "moment", "Moment : {name}", "Moment: Evening"],
    [
      "switch",
      "sensor_interacts_with_room_climate",
      "{sensor} interagit avec le climat",
      "Sensor interacts with room climate",
    ],
  ]) {
    const translationKey = `component.wiser.entity.${domain}.${key}.name`;
    const entity = {
      entity_id: `${domain}.example`,
      state: "off",
      attributes: {},
    };
    const entry = {
      platform: "wiser",
      translation_key: key,
      original_name: original,
      name: null,
    };
    let calls = 0;
    const hass = {
      localize: (requested, values) => {
        if (requested !== translationKey) return "";
        calls++;
        return template.replace(/\{(\w+)\}/g, (_, placeholder) => {
          assert.ok(
            values && Object.hasOwn(values, placeholder),
            `Missing ${placeholder} for ${key}`,
          );
          return values[placeholder];
        });
      },
    };
    assert.equal(entityName(entity, entry, hass), entry.original_name);
    assert.equal(calls, 1);
    entry.name = "My custom name";
    assert.equal(entityName(entity, entry, hass), "My custom name");
    assert.equal(calls, 1);
  }
});

test("history samples retain precision for native entity formatting in every language", () => {
  const { Panel } = setup();
  const entity = state("sensor.reading", 12.3456, {
    device_class: "power",
    unit_of_measurement: "W",
  });
  for (const language of [
    "da",
    "de",
    "en-GB",
    "en-US",
    "es",
    "fi",
    "fr",
    "hu",
    "nb",
    "nl",
    "pt",
    "sv",
  ]) {
    const panel = new Panel();
    panel._hass = {
      locale: { language },
      formatEntityState: (sample) => {
        assert.equal(sample.entity_id, entity.entity_id);
        assert.equal(sample.attributes, entity.attributes);
        assert.equal(sample.state, "10.123456");
        return `${language}: native precision`;
      },
    };
    assert.equal(
      panel._formatHistoryValue(entity, 10.123456),
      `${language}: native precision`,
    );
    assert.equal(entity.state, "12.3456");
  }
});

test("summary counts use HA formatting in every language without changing plural selection", () => {
  const { Panel, helpers } = setup();
  const languages = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5));
  for (const language of languages) {
    for (const numberFormat of [
      "language",
      "decimal_comma",
      "decimal_dot",
      "space_comma",
      "none",
    ]) {
      const locale = { language, number_format: numberFormat };
      const calls = [];
      const panel = new Panel();
      const format = (count) =>
        numberFormat === "none"
          ? String(count)
          : new Intl.NumberFormat(
              { decimal_comma: "de", decimal_dot: "en-US", space_comma: "fr" }[
                numberFormat
              ] || language,
            ).format(count);
      panel._hass = {
        locale,
        formatEntityAttributeValue: (source, key, value) => {
          assert.equal(key, "count");
          assert.equal(source.attributes.count, value);
          assert.equal(source.state, String(value));
          assert.equal(typeof value, "number");
          calls.push(value);
          return `native:${format(value)}`;
        },
      };
      for (const count of [0, 1, 2, 1000]) {
        assert.equal(panel._formatCount(count), `native:${format(count)}`);
        for (const prefix of [
          "panel.low_battery",
          "panel.disabled_device",
          "panel.disabled_entity",
        ]) {
          // Use a formatter-free catalogue lookup to check plural choice independently.
          const form =
            new Intl.PluralRules(language).select(count) === "one"
              ? "one"
              : "other";
          const template = helpers.localize(
            `${prefix}_${form}`,
            { locale },
            { count: "{count}" },
          );
          assert.equal(
            panel._plural(prefix, count),
            template.replace("{count}", `native:${format(count)}`),
          );
        }
        for (const key of [
          "panel.unavailable_count",
          "panel.hub_entities_shown",
        ]) {
          const template = helpers.localize(
            key,
            { locale },
            { count: "{count}" },
          );
          assert.equal(
            panel._t(key, { count }),
            template.replace("{count}", `native:${format(count)}`),
          );
        }
      }
      const before = calls.length;
      assert.equal(
        panel._t("panel.generation", { generation: "1000" }),
        helpers.localize(
          "panel.generation",
          { locale },
          { generation: "1000" },
        ),
      );
      assert.equal(calls.length, before);
      delete panel._hass.formatEntityAttributeValue;
      assert.equal(panel._formatCount(1000), "1000");
    }
  }
});

test("summary tiles and alerts render native counts including zero", () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._hass = {
    states: {},
    formatEntityAttributeValue: (_state, key, value) => `native:${value}`,
  };
  panel._config = { hubs: ["Home"] };
  panel._hub = "Home";
  panel._loading = false;
  const summary = {
    devices: new Array(1002),
    disabledDevices: new Array(2),
    rooms: new Array(1000),
    enabled: new Array(1000),
    disabled: new Array(2),
    offline: new Array(1000),
    batteries: new Array(2),
  };
  panel._summary = () => summary;
  panel._visibleEntities = () => new Array(1000);
  panel._hubDevice = () => null;
  panel._groups = () => "";
  panel._charts = () => "";
  panel._hydrateNativeEntityElements = () => {};
  panel._render();
  assert.ok(
    panel.shadowRoot.innerHTML.includes(
      "<strong>native:1000 / native:2</strong>",
    ),
  );
  assert.ok(
    panel.shadowRoot.innerHTML.includes("<strong>native:1000</strong>"),
  );
  assert.ok(
    panel.shadowRoot.innerHTML.includes("<strong>native:1002</strong>"),
  );
  assert.ok(
    panel.shadowRoot.innerHTML.includes(
      panel._t("panel.hub_entities_shown", { count: 1000 }),
    ),
  );
  summary.disabledDevices = [];
  summary.disabled = [];
  summary.offline = [];
  summary.batteries = [];
  panel._render();
  assert.ok(
    panel.shadowRoot.innerHTML.includes(
      "<strong>native:1002 / native:0</strong>",
    ),
  );
  assert.ok(
    panel.shadowRoot.innerHTML.includes(
      "<strong>native:1000 / native:0</strong>",
    ),
  );
  assert.ok(panel.shadowRoot.innerHTML.includes("<strong>native:0</strong>"));
});

test("loading and disabled-entity details use native HA 2026.7 labels with numeric placeholders in every language", () => {
  const { helpers } = setup();
  const languages = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5));
  for (const language of languages) {
    const hass = {
      locale: { language },
      localize: (key, values) => {
        if (key === "ui.common.loading") return `${language}: native loading`;
        assert.equal(key, "ui.panel.config.devices.entities.disabled_entities");
        assert.equal(typeof values.count, "number");
        return `${language}: native disabled ${values.count}`;
      },
    };
    assert.equal(
      helpers.localize("common.loading", hass),
      `${language}: native loading`,
    );
    for (const count of [0, 1, 2, 1000]) {
      assert.equal(
        helpers.localize("panel.disabled_entities_details", hass, { count }),
        `${language}: native disabled ${count}`,
      );
    }
  }
});

test("cold Hub labels and entity names use returned native localizers in every language and connection", async () => {
  const { Panel, helpers } = setup();
  const languages = fs
    .readdirSync(path.join(__dirname, "../src/localize/languages"))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5));
  for (const language of languages) {
    const panel = new Panel();
    panel._renderSoon = () => {};
    let loads = 0;
    const key = "ui.panel.config.devices.entities.sensor";
    const names = {
      [key]: `${language}: sensors`,
      "component.sensor.entity_component.power.name": `${language}: power`,
    };
    const native = (key, values) =>
      key === "ui.panel.config.devices.entities.disabled_entities"
        ? `${language}: disabled ${values.count}`
        : names[key];
    panel._hass = {
      connection: {},
      locale: { language },
      localize: () => "",
      loadFragmentTranslation: async (fragment) => {
        loads++;
        return (key) => (key.startsWith("ui.") ? native(key) : undefined);
      },
      loadBackendTranslation: async () => {
        loads++;
        return (key) =>
          key.startsWith("component.") ? native(key) : undefined;
      },
    };
    // ICU values must reach HA intact, including numeric zero.
    panel._hass.loadFragmentTranslation = async () => {
      loads++;
      return native;
    };
    assert.equal(panel._t("group.sensors"), "");
    await panel._ensureTranslations();
    assert.equal(panel._t("group.sensors"), `${language}: sensors`);
    assert.equal(
      panel._t("panel.disabled_entities_details", { count: 0 }),
      `${language}: disabled 0`,
    );
    assert.equal(
      helpers.entityName(
        state("sensor.power", 1, { device_class: "power" }),
        { platform: "wiser", original_name: "Power" },
        panel._hass,
      ),
      `${language}: power`,
    );
    panel._hass = { ...panel._hass, states: {} };
    assert.equal(panel._t("group.sensors"), `${language}: sensors`);
    await panel._ensureTranslations();
    assert.equal(loads, 4);
    panel._hass = { ...panel._hass, connection: {} };
    assert.equal(panel._t("group.sensors"), "");
    await panel._ensureTranslations();
    assert.equal(loads, 8);
    assert.equal(panel._t("group.sensors"), `${language}: sensors`);
  }
});

test("late Hub failures cannot clear a newer connection's translation cache", async () => {
  const { Panel } = setup();
  const panel = new Panel();
  panel._renderSoon = () => {};
  let failOld;
  panel._hass = {
    connection: {},
    locale: { language: "fr" },
    localize: () => "",
    loadFragmentTranslation: () =>
      new Promise((resolve, reject) => {
        failOld = reject;
      }),
  };
  const old = panel._ensureTranslations();
  // A rejected fragment must not invalidate the newer connection.
  failOld(new Error("English old connection diagnostic"));
  panel._hass = {
    connection: {},
    locale: { language: "fr" },
    localize: () => "",
    loadFragmentTranslation: async () => () => "FR new connection",
  };
  const current = panel._ensureTranslations();
  await current;
  await old;
  assert.equal(panel._translationPromise, current);
  assert.equal(panel._t("group.sensors"), "FR new connection");
});
