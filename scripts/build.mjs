import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import buildVersion from "./build-version.mjs";

const root = new URL("../", import.meta.url);

const dev = process.argv.includes("--dev");
const final = process.argv.includes("--release");
const preserve = process.argv.includes("--test");
if ([dev, final, preserve].filter(Boolean).length > 1) {
  throw new Error("A build cannot use more than one version mode");
}
const checkFormatting =
  preserve || (process.env.CI && process.env.CI !== "false");
execFileSync(
  process.execPath,
  [
    fileURLToPath(new URL("node_modules/prettier/bin/prettier.cjs", root)),
    ...(checkFormatting ? ["--check"] : ["--write", "--list-different"]),
    ".",
  ],
  { cwd: fileURLToPath(root), stdio: "inherit" },
);

const source = readFileSync(new URL("src/wiser-hub-panel.js", root), "utf8");
const translationNames = readdirSync(new URL("src/localize/languages/", root))
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => name.slice(0, -5));
const translations = Object.fromEntries(
  translationNames.map((language) => [
    language,
    JSON.parse(
      readFileSync(
        new URL(`src/localize/languages/${language}.json`, root),
        "utf8",
      ),
    ),
  ]),
);
const build = buildVersion({
  dev,
  final,
  preserve,
  root: fileURLToPath(root),
  releaseTag: process.env.RELEASE_TAG,
});
const token = "__WISER_HUB_PANEL_VERSION__";
if (!source.includes(token)) throw new Error(`Missing ${token} source token`);
const translationToken = "__WISER_HUB_TRANSLATIONS__";
if (!source.includes(translationToken))
  throw new Error(`Missing ${translationToken} source token`);
const output = new URL("dist/", root);
mkdirSync(output, { recursive: true });
const bundleSource = source
  .replaceAll(token, build.version)
  .replaceAll(translationToken, JSON.stringify(translations, null, 2));
const bundle = `/*! WISER-CARD-VERSION wiser-hub-panel ${build.version} */\n${bundleSource}`;
writeFileSync(new URL("wiser-hub-panel.js", output), bundle);
build.complete(fileURLToPath(output));
console.log(`Built wiser-hub-panel ${build.version}`);
console.log(`Panel resource: ${build.resourceUrl}`);
