// Pattern-based checks. Each pattern targets how Stripe is wired in real
// Next.js / Express / Supabase Edge Functions / Flask projects, including
// the code that AI builders (Lovable, Bolt, Cursor, v0) tend to generate.

export const PATTERNS = {
  usesStripe:
    /from\s+['"](?:npm:)?stripe(?:@[^'"]*)?['"]|require\(\s*['"]stripe['"]\s*\)|new\s+Stripe\s*\(|^\s*import\s+stripe\b|@stripe\/stripe-js/m,
  createsCheckout:
    /checkout\.sessions\.create\s*\(|checkout\.Session\.create\s*\(|redirectToCheckout\s*\(|https:\/\/buy\.stripe\.com\//,
  subscriptionMode: /mode\s*[:=]\s*['"]subscription['"]/,
  handlesEvents:
    /['"](?:checkout\.session\.completed|checkout\.session\.async_payment_succeeded|invoice\.paid|invoice\.payment_succeeded|customer\.subscription\.(?:created|updated|deleted)|payment_intent\.succeeded)['"]/,
  readsEventType: /\b(?:event|evt|stripeEvent)\s*(?:\.type|\[['"]type['"]\])|switch\s*\(\s*\w+\.type\s*\)/,
  verifiesSignature:
    /webhooks\.constructEvent(?:Async)?\s*\(|Webhook\.construct_event\s*\(|webhooks\.generateTestHeaderString|\.verifyHeader\s*\(/,
  parsedBody:
    /await\s+(?:req|request)\.json\s*\(\s*\)|request\.get_json\s*\(|\brequest\.json\b|JSON\.stringify\(\s*req\.body\s*\)/,
  expressJson: /express\.json\s*\(|bodyParser\.json\s*\(/,
  expressRaw: /express\.raw\s*\(|bodyParser\.raw\s*\(/,
  handlesCancel: /['"]customer\.subscription\.deleted['"]/,
  readsSessionIdFromUrl:
    /(?:searchParams|URLSearchParams\([^)]*\))\.get\(\s*['"]session_id['"]\s*\)|query\.session_id|query\[\s*['"]session_id['"]\s*\]|params\.session_id|request\.args\.get\(\s*['"]session_id['"]|\{\s*session_id\s*\}\s*=\s*(?:await\s+)?(?:searchParams|query|params|req\.query)/,
  grantsAccess:
    /\.(?:update|upsert|insert)\s*\(|localStorage\.setItem\s*\(|\bis_?paid\b|\bis_?pro\b|\bisPremium\b|\bis_premium\b|\bhas_?access\b|\bhasAccess\b|subscription_status|\bpaid\s*:\s*true|\bplan\s*:\s*['"](?:pro|premium|paid)['"]/i,
  checksPaymentStatus:
    /checkout\.sessions\.retrieve\s*\([\s\S]{0,400}payment_status|payment_status\s*={2,3}\s*['"]paid['"]/,
  hardcodedWebhookSecret: /whsec_[A-Za-z0-9]{16,}/,
};

/** 1-based line number of the first match of `regex` in `content`. */
export function lineOf(content, regex) {
  const flags = regex.flags.replace('g', '');
  const match = new RegExp(regex.source, flags).exec(content);
  if (!match) return null;
  return content.slice(0, match.index).split('\n').length;
}

export function factsFor(file) {
  const c = file.content;
  const facts = {};
  for (const [name, regex] of Object.entries(PATTERNS)) facts[name] = regex.test(c);
  facts.isWebhook = facts.verifiesSignature || (facts.handlesEvents && facts.readsEventType);
  return facts;
}
