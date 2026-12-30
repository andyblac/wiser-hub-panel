const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const { resolve } = require("node:path");
const vm = require("node:vm");
const source = readFileSync(
  resolve(__dirname, "../src/wiser-hub-panel.js"),
  "utf8",
);
const start = source.indexOf("  const errorMessage =");
const end = source.indexOf("  const VERSION", start);
const logs = [];
const context = vm.createContext({
  console: { error: (...args) => logs.push(args) },
});
vm.runInContext(
  source.slice(start, end) + "globalThis.message=errorMessage;",
  context,
);
const languages = readdirSync(
  resolve(__dirname, "../src/localize/languages"),
).filter((name) => name.endsWith(".json"));
test("Hub errors use HA metadata in every language without changing English diagnostics", async () => {
  for (const language of languages) {
    const error = {
      message: "The hub rejected the update",
      translation_domain: "wiser",
      translation_key: "device_update_rejected",
    };
    const hass = {
      loadBackendTranslation: async (category, domains) => {
        assert.equal(category, "exceptions");
        assert.deepEqual(Array.from(domains), ["wiser"]);
        return (key) => {
          assert.equal(
            key,
            "component.wiser.exceptions.device_update_rejected.message",
          );
          return `${language}: native rejection`;
        };
      },
    };
    assert.equal(
      await context.message(hass, error, "select.select_option"),
      `${language}: native rejection`,
    );
    assert.equal(logs.at(-1).at(-1), error);
    assert.equal(error.message, "The hub rejected the update");
  }
});
test("Hub keeps raw API details if metadata cannot load and uses native generic errors when no detail exists", async () => {
  const error = {
    message: "English diagnostic",
    translation_domain: "wiser",
    translation_key: "device_update_rejected",
  };
  assert.equal(
    await context.message(
      {
        loadBackendTranslation: async () => {
          throw Error("offline");
        },
      },
      error,
      "number.set_value",
    ),
    "English diagnostic",
  );
  assert.equal(
    await context.message(
      {
        localize: (key, values) => {
          assert.equal(key, "ui.notification_toast.action_failed");
          assert.equal(values.service, "number.set_value");
          return "Native action error";
        },
      },
      {},
      "number.set_value",
    ),
    "Native action error",
  );
});
