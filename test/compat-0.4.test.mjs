import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import semver from 'semver';
import { buildSnapshot, dshVersionOf, readInventory, snapshotDigest } from '../lib/snapshot.js';
import { planCounts, planHasChanges, planSync } from '../lib/diff.js';
import { applyPlan } from '../lib/apply.js';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const RUNTIME = '0.4.0-rc.1';

// Shapes below are taken from the live listBundles()/listPlugins() responses of
// DSH 0.4.0-rc.1. Extra management fields must not leak into synced snapshots.
const runtimeBundles = [
  {
    name: '@deepseek-ai/dsh-base',
    version: RUNTIME,
    official: false,
    availability: 'installation',
    enabled: true,
    installed: false,
    optional: false,
    removable: false,
    listedByDefault: true,
    error: undefined,
    rows: [{ rowId: 'tool-plugin-manager', moduleName: '@deepseek-ai/dsh-plugin-manager/tools', entryId: 'include:tool-plugin-manager' }],
    overrides: [],
  },
  {
    name: '@deepseek-ai/dsh-web-app',
    version: RUNTIME,
    official: false,
    availability: 'installation',
    enabled: true,
    installed: false,
    optional: false,
    removable: false,
    listedByDefault: true,
    rows: [],
    overrides: [],
  },
  {
    name: '@deepseek-ai/dsh-experimental-session-titles-bundle',
    version: RUNTIME,
    official: true,
    availability: 'installation',
    enabled: false,
    installed: false,
    optional: true,
    removable: false,
    listedByDefault: true,
    rows: [],
    overrides: ['session-title-llm'],
  },
  {
    name: 'dsh-press',
    version: manifest.version,
    official: false,
    availability: 'profile',
    enabled: true,
    installed: true,
    optional: false,
    removable: true,
    source: 'link:/opt/plugins/dsh-press',
    listedByDefault: true,
    rows: [{ rowId: 'dsh-press', moduleName: 'dsh-press', entryId: 'include:dsh-press' }],
    overrides: [],
  },
  {
    name: 'third-party-incompatible',
    version: '0.4.1',
    official: false,
    availability: 'profile',
    enabled: true,
    installed: true,
    optional: false,
    removable: true,
    source: 'github:FrozMN/third-party-incompatible',
    error: {
      code: 'incompatible-version',
      incompatible: [{ name: 'third-party-incompatible', version: '0.4.1', runtimeVersion: RUNTIME, requirements: { 'engines.dsh': '^0.3.0-rc.2' } }],
    },
    rows: [],
    overrides: [],
  },
];

const runtimePlugins = [
  {
    entryId: 'include:ui-chat',
    patchId: 'ui-chat',
    moduleName: '@deepseek-ai/dsh-client-ui-chat',
    enabled: true,
    readOnlyReason: undefined,
    meta: { title: { zh: '对话', en: 'Chat' } },
  },
  {
    entryId: 'include:plugin-manager',
    moduleName: '@deepseek-ai/dsh-plugin-manager',
    enabled: true,
    readOnlyReason: 'management-required',
  },
  {
    entryId: 'include:deepseek-flow',
    patchId: 'deepseek-flow',
    moduleName: 'deepseek-flow',
    enabled: true,
    meta: { title: 'DeepSeek Flow' },
  },
];

test('dsh-press admits the validated DSH 0.3 and 0.4 lines', () => {
  assert.ok(semver.valid(manifest.version));
  assert.ok(semver.satisfies('0.3.0-rc.5', manifest.engines.dsh));
  assert.ok(semver.satisfies('0.4.0-rc.1', manifest.engines.dsh));
});

test('0.4.0-rc.1 bundle and row inventory becomes a portable snapshot', async () => {
  const inventory = await readInventory({
    async listBundles() {
      return runtimeBundles;
    },
    async listPlugins() {
      return runtimePlugins;
    },
  });
  assert.equal(dshVersionOf(inventory.bundles), RUNTIME);
  assert.equal(inventory.plugins.length, 3);

  const snapshot = buildSnapshot(inventory, {
    device: { id: 'device-a', name: 'workstation' },
    platform: 'win32-x64',
  });
  assert.equal(snapshot.dsh, RUNTIME);
  assert.equal(snapshot.device.name, 'workstation');
  assert.equal(snapshot.bundles.find((bundle) => bundle.name === 'dsh-press').local, true);
  assert.equal(snapshot.bundles.find((bundle) => bundle.name === 'dsh-press').version, manifest.version);
  assert.equal(snapshot.bundles.find((bundle) => bundle.name === 'third-party-incompatible').enabled, true);
  assert.equal(snapshot.bundles.find((bundle) => bundle.name === 'third-party-incompatible').spec, 'github:FrozMN/third-party-incompatible');
  assert.ok(snapshot.bundles.some((bundle) => bundle.name === '@deepseek-ai/dsh-experimental-session-titles-bundle'));

  assert.deepEqual(snapshot.rows, [
    { patchId: 'deepseek-flow', moduleName: 'deepseek-flow', enabled: true, title: 'DeepSeek Flow' },
    { patchId: 'ui-chat', moduleName: '@deepseek-ai/dsh-client-ui-chat', enabled: true, title: '对话' },
  ]);
  assert.equal('error' in snapshot.bundles[0], false);
  assert.equal(snapshotDigest(snapshot), snapshotDigest({ ...snapshot, at: snapshot.at + 1000 }));
});

test('0.4 inventory plans only real enable/disable changes and leaves local paths alone', async () => {
  const local = await readInventory({
    async listBundles() {
      return runtimeBundles;
    },
    async listPlugins() {
      return runtimePlugins;
    },
  });
  const remote = {
    dsh: RUNTIME,
    bundles: [
      ...buildSnapshot(local, { device: { id: 'b', name: 'other' } }).bundles,
      { name: 'remote-linked', version: '1.0.0', enabled: true, availability: 'profile', spec: 'link:D:\\remote-linked', local: false },
    ],
    rows: [
      { patchId: 'ui-chat', moduleName: '@deepseek-ai/dsh-client-ui-chat', enabled: false },
      { patchId: 'deepseek-flow', moduleName: 'deepseek-flow', enabled: true },
      { patchId: 'missing-row', moduleName: '@deepseek-ai/not-installed', enabled: false },
    ],
  };
  const plan = planSync(remote, local);
  assert.deepEqual(plan.disableRows.map((row) => row.entryId), ['include:ui-chat']);
  assert.equal(plan.enableRows.length, 0);
  assert.equal(plan.install.length, 0);
  assert.equal(plan.skipped.filter((item) => item.reason === 'local-path').length, 1);
  assert.equal(planHasChanges(plan), true);
  assert.equal(planCounts(plan).rowsOff, 1);
});

test('0.4 ChangeResult outcomes distinguish a required restart from failure', async () => {
  const calls = [];
  const result = await applyPlan(
    {
      async installBundle(spec, options) {
        calls.push({ spec, options });
        return { changed: true, application: 'restart-required', restartReason: 'no-hmr', stage: 'install', target: spec };
      },
      async setBundleEnabled(name, enabled) {
        calls.push({ name, enabled });
        return { changed: false, application: 'failed', stage: 'enable', target: name, enabled };
      },
      async setPluginEnabled() {
        throw new Error('must not be called');
      },
    },
    {
      install: [{ name: 'third-party', version: '1.2.3', spec: 'third-party@1.2.3', enabled: true }],
      enableBundles: [{ name: 'third-party', enabled: true }],
      disableBundles: [],
      enableRows: [],
      disableRows: [],
    },
  );
  assert.deepEqual(calls[0], { spec: 'third-party@1.2.3', options: { enabled: true, expected: { name: 'third-party', version: '1.2.3' } } });
  assert.equal(result.installs[0].ok, true);
  assert.equal(result.installs[0].application, 'restart-required');
  assert.equal(result.bundles[0].ok, false);
  assert.equal(result.errors.length, 1);
});
