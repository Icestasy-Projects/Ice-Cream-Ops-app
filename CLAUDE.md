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
- Ingredients are deducted at production, not at mixing: the Production page records units made per flavour and format, `production.record_production` converts them to litres (pack volume x units per pack) and takes raw materials off `rm_ledger` (movement `issue_to_fg`) from `prep_recipes` (quantities per batch of `batch_yield_l`). Prep stock is not used and the Make Kitchen Mix, Transfer and Prep Stock pages are unlinked. Book raw-material stock may go negative on purpose (the weekly count corrects it); the page warns.
- Dispatches and recipes tables are empty; cost comes from a September `cost_sheet` snapshot.

## Tests
`npx tsc --noEmit` (only `tests/*.spec.ts` errors are pre-existing). Playwright specs: `npm test`.

## Roadmap and open items
Kept in the shared roadmap doc ("Icestasy operations roadmap"). Update this file as decisions change.
