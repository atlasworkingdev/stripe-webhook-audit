import { collectSourceFiles } from './walk.js';
import { PATTERNS, factsFor, lineOf } from './rules.js';

export const SEVERITY_ORDER = { high: 3, medium: 2, low: 1 };

/**
 * Audits a project folder and returns { files, findings, summary }.
 * `files` can be passed directly (used by tests).
 */
export function auditProject(root, { files } = {}) {
  const sourceFiles = files ?? collectSourceFiles(root);
  const scanned = sourceFiles.map((file) => ({ file, facts: factsFor(file) }));
  const findings = [];

  const any = (key) => scanned.some((s) => s.facts[key]);
  const first = (key) => scanned.find((s) => s.facts[key]);

  const webhooks = scanned.filter((s) => s.facts.isWebhook);
  const usesStripe = any('usesStripe') || any('createsCheckout');

  // SWA001: payments are taken but nothing listens to Stripe.
  if (any('createsCheckout') && webhooks.length === 0) {
    const s = first('createsCheckout');
    findings.push({
      id: 'SWA001',
      severity: 'high',
      title: 'Checkout is created but no Stripe webhook handler was found',
      file: s.file.relPath,
      line: lineOf(s.file.content, PATTERNS.createsCheckout),
      detail:
        'Without a webhook, the only signal that a payment happened is the user landing on the success page. ' +
        'If they close the tab, lose connection, or pay with a delayed method, your app never learns about it.',
      fix:
        'Add an endpoint that verifies the Stripe signature and grants access on checkout.session.completed ' +
        '(and invoice.paid for subscriptions).',
    });
  }

  for (const { file, facts } of scanned) {
    // SWA002: webhook without signature verification.
    if (facts.handlesEvents && facts.readsEventType && !facts.verifiesSignature) {
      findings.push({
        id: 'SWA002',
        severity: 'high',
        title: 'Webhook handler does not verify the Stripe signature',
        file: file.relPath,
        line: lineOf(file.content, PATTERNS.handlesEvents),
        detail:
          'Anyone who finds this URL can POST a fake "checkout.session.completed" event and unlock paid access for free.',
        fix: 'Call stripe.webhooks.constructEvent(rawBody, signatureHeader, STRIPE_WEBHOOK_SECRET) before trusting the event.',
      });
    }

    // SWA003: signature verification on a parsed / re-serialized body.
    if (facts.verifiesSignature) {
      const parsed = facts.parsedBody;
      const expressMisconfigured = facts.expressJson && !facts.expressRaw;
      if (parsed || expressMisconfigured) {
        findings.push({
          id: 'SWA003',
          severity: 'medium',
          title: 'Signature is checked against a parsed body instead of the raw body',
          file: file.relPath,
          line: lineOf(file.content, parsed ? PATTERNS.parsedBody : PATTERNS.expressJson),
          detail:
            'Stripe signs the exact bytes it sends. Parsing then re-serializing the JSON changes them, so verification fails ' +
            'in production. This is usually when people "fix" it by removing the check.',
          fix:
            'Next.js / Edge: use await req.text(). Express: express.raw({ type: "application/json" }) on the webhook route. ' +
            'Flask: request.get_data().',
        });
      }
    }

    // SWA004: access granted from the success page.
    if (facts.readsSessionIdFromUrl && facts.grantsAccess && !facts.isWebhook) {
      const verified = facts.checksPaymentStatus;
      findings.push({
        id: 'SWA004',
        severity: verified && webhooks.length > 0 ? 'medium' : 'high',
        title: 'Paid access is granted from the success page',
        file: file.relPath,
        line: lineOf(file.content, PATTERNS.readsSessionIdFromUrl),
        detail: verified
          ? 'The session is retrieved and checked, but access still depends on the user reaching this page. ' +
            'Treat the webhook as the source of truth and keep this page read-only.'
          : 'This page reads session_id from the URL and then unlocks access without asking Stripe if the payment succeeded. ' +
            'Anyone can open /success?session_id=anything, and real buyers who close the tab never get access.',
        fix:
          'Grant access only in the verified webhook. The success page should just display the current status ' +
          '(read from your database).',
      });
    }

    // SWA006: hardcoded webhook signing secret.
    if (facts.hardcodedWebhookSecret) {
      findings.push({
        id: 'SWA006',
        severity: 'high',
        title: 'Webhook signing secret is hardcoded in source code',
        file: file.relPath,
        line: lineOf(file.content, PATTERNS.hardcodedWebhookSecret),
        detail: 'A whsec_ secret in the repository lets anyone forge valid webhook signatures.',
        fix: 'Roll the secret in the Stripe dashboard and load it from an environment variable (STRIPE_WEBHOOK_SECRET).',
      });
    }
  }

  // SWA005: subscriptions that never get revoked.
  if (any('subscriptionMode') && webhooks.length > 0 && !any('handlesCancel')) {
    const s = first('subscriptionMode');
    findings.push({
      id: 'SWA005',
      severity: 'medium',
      title: 'Subscriptions are sold but cancellations are never handled',
      file: s.file.relPath,
      line: lineOf(s.file.content, PATTERNS.subscriptionMode),
      detail: 'No handler for customer.subscription.deleted: users who cancel or stop paying keep their paid access.',
      fix: 'Handle customer.subscription.deleted (and customer.subscription.updated) in the webhook and revoke access.',
    });
  }

  findings.sort(
    (a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity] || a.file.localeCompare(b.file) || a.id.localeCompare(b.id),
  );

  return {
    files: sourceFiles.length,
    usesStripe,
    webhooks: webhooks.map((w) => w.file.relPath),
    findings,
    summary: {
      high: findings.filter((f) => f.severity === 'high').length,
      medium: findings.filter((f) => f.severity === 'medium').length,
      low: findings.filter((f) => f.severity === 'low').length,
    },
  };
}
