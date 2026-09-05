# stripe-webhook-audit

[![test](https://github.com/atlasworkingdev/stripe-webhook-audit/actions/workflows/test.yml/badge.svg)](https://github.com/atlasworkingdev/stripe-webhook-audit/actions/workflows/test.yml)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![dependencies](https://img.shields.io/badge/dependencies-0-blue)
[![license](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

Paid access in your app should come from a verified Stripe webhook, not from the success page. This tool checks that.

`stripe-webhook-audit` scans a project and tells you where the payment flow can be bypassed or silently break. It is built for the Next.js / Supabase / Express code that Lovable, Bolt, Cursor and v0 generate, and works on any JavaScript, TypeScript or Python codebase.

![stripe-webhook-audit output](docs/screenshot.png)

## Why it matters

A very common pattern in AI-generated apps:

```tsx
// app/success/page.tsx
const sessionId = searchParams.get('session_id');
await supabase.from('profiles').update({ is_pro: true }).eq('id', user.id);
```

Two problems:

1. **Anyone can get Pro for free** by opening `/success?session_id=anything`.
2. **Real customers lose access** when they close the tab before the redirect, their connection drops, or they pay with a delayed method (SEPA, bank transfer).

Stripe's answer is the webhook: Stripe calls your server, you verify the signature, and you grant access there. This tool checks that it is wired correctly.

## What it checks

| ID | Severity | Problem |
| --- | --- | --- |
| `SWA001` | high | Checkout sessions are created but there is no webhook handler at all |
| `SWA002` | high | A webhook handler trusts events without verifying the Stripe signature |
| `SWA003` | medium | The signature is checked against a parsed body (`req.json()`, `express.json()`), so it fails in production |
| `SWA004` | high | Paid access is granted from the success page using `session_id` from the URL |
| `SWA005` | medium | Subscriptions are sold but `customer.subscription.deleted` is never handled, so cancelled users keep access |
| `SWA006` | high | A `whsec_` webhook signing secret is hardcoded in the code |

`SWA004` drops to medium when the page does retrieve the session and check `payment_status` and a webhook exists, since access then still depends on the redirect.

## Installation

No install needed, it has zero dependencies. Requires Node.js 18 or newer.

```bash
npx github:atlasworkingdev/stripe-webhook-audit
```

Or clone it:

```bash
git clone https://github.com/atlasworkingdev/stripe-webhook-audit.git
node stripe-webhook-audit/bin/stripe-webhook-audit.js path/to/your/app
```

## Usage

```bash
# scan the current folder
npx github:atlasworkingdev/stripe-webhook-audit

# scan another folder
npx github:atlasworkingdev/stripe-webhook-audit ../my-lovable-app

# machine-readable output
npx github:atlasworkingdev/stripe-webhook-audit --json

# fail the build on medium issues too
npx github:atlasworkingdev/stripe-webhook-audit --fail-on medium
```

| Option | Description |
| --- | --- |
| `--json` | Print results as JSON |
| `--fail-on <level>` | Exit with code 1 at this level or above: `high` (default), `medium`, `low`, `none` |
| `-h, --help` | Show help |

Exit codes: `0` no blocking issue, `1` issues found, `2` usage error.

## Example

Before (flagged `SWA004`):

```tsx
'use client';
const sessionId = useSearchParams().get('session_id');
useEffect(() => {
  supabase.from('profiles').update({ is_pro: true }).eq('id', user.id);
}, [sessionId]);
```

After (no issues):

```ts
// app/api/webhook/route.ts
export async function POST(req: Request) {
  const body = await req.text(); // raw body, not req.json()
  const event = stripe.webhooks.constructEvent(
    body,
    req.headers.get('stripe-signature')!,
    process.env.STRIPE_WEBHOOK_SECRET!,
  );

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    await admin.from('profiles').update({ plan: 'pro' }).eq('id', session.client_reference_id);
  }
  if (event.type === 'customer.subscription.deleted') {
    await admin.from('profiles').update({ plan: 'free' }).eq('stripe_customer_id', event.data.object.customer);
  }
  return new Response('ok');
}
```

The success page then only reads the plan from your database and shows "processing" until the webhook has run.

## Use it in CI

```yaml
# .github/workflows/stripe-audit.yml
name: stripe-audit
on: [push, pull_request]
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx -y github:atlasworkingdev/stripe-webhook-audit
```

## Limits

This is a static check based on patterns, not a full program analysis. It reads source files (`.js`, `.ts`, `.tsx`, `.vue`, `.svelte`, `.astro`, `.py`...) and skips `node_modules`, build output and files over 1 MB. It can miss a flow split across many helpers, and it does not call Stripe. Treat a clean result as "no known bad pattern found", and test your webhook with `stripe listen` / `stripe trigger`.

## Development

```bash
npm test
```

Tests use the built-in Node test runner and realistic fixtures in `test/fixtures`.

## Contact

If it finds something and you'd rather have someone fix it, I'm on X: [@rivesandev](https://x.com/rivesandev).

## License

[MIT](LICENSE)
