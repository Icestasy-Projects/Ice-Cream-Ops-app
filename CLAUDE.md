# Icestasy Ops: working notes for Claude

Next.js app on Supabase Postgres (schema `production`), sharing one Supabase project with Order Desk (schema `sales`). Never commit keys, personal data or business figures.

## Working rules
- Tell the owner before changing production data or this repo's behaviour.
- Merge a pull request only when told to.
- GST statements need CA confirmation.
- UI work: change look and function only, never business logic.
- The link between Order Desk and Ops is on hold by decision.
- Old order data is test data.
- Never put personal or project details into requests to external services.
- Commit messages and PR bodies carry no model identifiers.

## Domain rules
- Three-tier inventory: raw materials (`rm_*`), prep (`prep_*`), finished goods (`fg_*`), each with a ledger and stock views. Also purchase orders, receipts with lots, `stock_targets`, `cost_sheet`.
- Auth: `production.user_profiles` has RLS with only a "read own row" policy. Writes to it go through server routes using the service-role key. Do not add a user UPDATE policy: users could edit their own role.
- Ops transactions (production, stock, receipts, purchase orders) are test data entered by the developer; the floor has never used them. Recipes and the cost sheet are real. Clear the test transactions before go-live (keep recipes and the cost sheet) and design the floor workflow with the people who will use it.
- Factory counting: the factory sheet counts bulks (4L), 12-cup packs and sample dozens each on its own (samples are entered in dozens and stocked as single 50ml samples, 12 per dozen); no bulk is ever opened into smaller packs (the Break Bulk page was removed). The 4L unit is a "bulk", not a "tub" (500ml B2C packs are tubs). The sheet's total is in bulks.
- Ingredients are deducted at production, not at mixing. The Production page takes one entry per flavour with every format made (bulks, 12-cup packs, tubs, cups, sample dozens). `production.record_production(p_items, ...)` converts them to bulks by volume (4 L each; 12 cups = 1.8 L), floors the total to a multiple of 10 (raw materials go in per lot of 10 bulks, aeration makes a lot give 10 to 15), and takes raw materials off `rm_ledger` (movement `issue_to_fg`) from `prep_recipes` scaled to those bulks: 33 bulks made deducts ingredients for 30. The remainder is not carried over (a lot that gave 15 must not be charged again). From 1 up to 10 bulks still deducts one whole lot (flavours like kaju katli and pista give under 10); under 1 bulk deducts nothing. More than 15 per lot is flagged. Prep stock is not used and the Make Kitchen Mix, Transfer and Prep Stock pages are unlinked. Book raw-material stock may go negative on purpose (the weekly count corrects it); the page warns.
- Dispatches and recipes tables are empty; cost comes from a September `cost_sheet` snapshot.

## Audit trail and the Activity page
- Super admin only: `/admin/activity` (API `/api/admin/audit-log`, sentences in `src/lib/auditDescribe.ts`). It reads `public.audit_log` (shared with Order Desk) for Ops rows (`app = 'ops'`, entities `production.*`) and Ops sign-ins.
- `supabase/add_audit_triggers.sql`: an audit trigger on the Ops tables people edit (not the ledgers, which are already append-only records). Changes made from the browser carry the person (`auth.uid()`). Server routes use the service role, so they use `serviceClient()` (`src/lib/serviceClient.ts`), which sends the signed-in person's id in `X-Actor-Auth-Id`; the database trusts it only for service-role requests (`public.audit_actor()`, defined in Order Desk's `migrations/audit_actor_from_app.sql`). The middleware sets `x-actor-id` from the session on every request and strips any value a caller sends. Create service clients with `serviceClient()`, never with `createClient(url, serviceKey)` directly, or the change shows "Not recorded".

## Tests
`npx tsc --noEmit` (only `tests/*.spec.ts` errors are pre-existing). Playwright specs: `npm test`.

## Roadmap and open items
Kept in the shared roadmap doc ("Icestasy operations roadmap"). Update this file as decisions change.
