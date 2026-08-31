import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { auditProject } from '../src/audit.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name) => join(here, 'fixtures', name);
const ids = (result) => result.findings.map((f) => `${f.id}:${f.severity}`).sort();
const cli = join(here, '..', 'bin', 'stripe-webhook-audit.js');

test('flags a success page that unlocks access with no webhook', () => {
  const result = auditProject(fixture('vulnerable-nextjs'));
  assert.deepEqual(ids(result), ['SWA001:high', 'SWA004:high']);
  const page = result.findings.find((f) => f.id === 'SWA004');
  assert.equal(page.file, 'app/success/page.tsx');
  assert.equal(page.line, 8);
});

test('flags a webhook that trusts unsigned events', () => {
  const result = auditProject(fixture('unverified-webhook'));
  assert.deepEqual(ids(result), ['SWA002:high']);
  assert.equal(result.findings[0].file, 'app/api/webhook/route.ts');
});

test('flags signature checks on a parsed body and missing cancellation handling', () => {
  const result = auditProject(fixture('raw-body-bug'));
  assert.deepEqual(ids(result), ['SWA003:medium', 'SWA005:medium']);
});

test('flags express.json() in front of constructEvent', () => {
  const result = auditProject(fixture('express-json-bug'));
  assert.deepEqual(ids(result), ['SWA003:medium']);
  assert.equal(result.findings[0].line, 5);
});

test('accepts a correctly wired Next.js + Supabase project', () => {
  const result = auditProject(fixture('secure'));
  assert.equal(result.usesStripe, true);
  assert.deepEqual(result.webhooks, ['app/api/webhook/route.ts']);
  assert.deepEqual(result.findings, []);
});

test('accepts a Supabase Edge Function webhook using constructEventAsync', () => {
  const result = auditProject(fixture('supabase-edge'));
  assert.deepEqual(result.webhooks, ['supabase/functions/stripe-webhook/index.ts']);
  assert.deepEqual(result.findings, []);
});

test('downgrades a success page that verifies payment_status when a webhook exists', () => {
  const result = auditProject(fixture('verified-success-page'));
  assert.deepEqual(ids(result), ['SWA004:medium']);
});

test('reports nothing for a project without Stripe', () => {
  const result = auditProject(fixture('no-stripe'));
  assert.equal(result.usesStripe, false);
  assert.deepEqual(result.findings, []);
});

test('flags a hardcoded webhook signing secret', () => {
  const files = [
    {
      relPath: 'api/webhook.js',
      content: [
        "const stripe = require('stripe')(process.env.KEY);",
        "const secret = 'whsec_" + 'a1B2c3D4e5F6g7H8i9J0' + "';",
        "const event = stripe.webhooks.constructEvent(rawBody, sig, secret);",
        "if (event.type === 'checkout.session.completed') {}",
      ].join('\n'),
    },
  ];
  const result = auditProject(null, { files });
  assert.deepEqual(ids(result), ['SWA006:high']);
  assert.equal(result.findings[0].line, 2);
});

test('CLI exits 1 on high findings and 0 when clean', () => {
  const bad = spawnSync(process.execPath, [cli, fixture('vulnerable-nextjs')], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /SWA004/);

  const good = spawnSync(process.execPath, [cli, fixture('secure')], { encoding: 'utf8' });
  assert.equal(good.status, 0);
  assert.match(good.stdout, /No issues found/);
});

test('CLI --json output is valid JSON and --fail-on none never fails', () => {
  const run = spawnSync(process.execPath, [cli, fixture('raw-body-bug'), '--json', '--fail-on', 'none'], { encoding: 'utf8' });
  assert.equal(run.status, 0);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.summary.medium, 2);
});

test('CLI --fail-on medium fails on medium findings', () => {
  const run = spawnSync(process.execPath, [cli, fixture('raw-body-bug'), '--fail-on', 'medium'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
});

test('CLI rejects a missing folder with exit code 2', () => {
  const run = spawnSync(process.execPath, [cli, fixture('does-not-exist')], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /Not a folder/);
});
