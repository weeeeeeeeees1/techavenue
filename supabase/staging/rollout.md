# Checkout activation and rollback

Status is **blocked** until the release owner records the evidence below for the exact candidate commit. Merging this file does not enable reservations. Record timestamps, commit IDs, test outcomes and private evidence references in the release ticket. Keep credentials, payment URLs, webhook payloads and customer details out of GitHub.

## Before opening checkout

- [ ] Identify the production project, deployment owner, operator on call and known-good rollback version. Verify a backup restore in isolation.
- [ ] Rehearse reviewed migrations on a disposable Supabase clone. Run preflight.sql, inspect existing triggers, verify catalog IDs survive refresh, and exercise the actual PostgREST relationship shape and permissions. Repeat both contention orderings and the release rehearsal. Review any grants flagged by preflight with the database owner.
- [ ] Confirm ONVO sandbox mode independently. Verify fresh signed receipts with tests/staging/onvo-sandbox.mjs. Confirm settlement, currency units, hosted origin, cancellation, link lifetime, repeated delivery and late payment handling. Resolve every discrepancy.
- [ ] Repeat the browser recovery cases with staging APIs and a sandbox payment. Verify one hold per item, one order, one provider session and no duplicate notifications. Test stale clients and blocked storage.
- [ ] Route onvo_conciliacion and onvo_alerta_fallida logs to the on-call operator. Test alert receipt and failed delivery in staging. Assign review and cleanup ownership, cadence and escalation deadlines. Verify pending and paid holds separately. Never release by age alone.

## Controlled cutover

1. Freeze new checkout writes. Keep webhook processing available. Reconcile open legacy orders against supplier inventory and record outstanding payment links. Stop if stock cannot be reconciled.
2. Apply only the database changes approved after rehearsal. Staging scripts are outside automatic production migrations. Confirm schema checks and a fresh PostgREST schema cache before enabling any writer.
3. Verify production signing and legacy webhook secrets are isolated from sandbox values. Enable CHECKOUT_RESERVAS=1 on all writers in the same release while checkout remains frozen. Drain old deployments. Verify both payment paths and monitoring against the approved release plan before reopening.
4. Monitor checkout errors, duplicate attempts, unmatched payments, stale holds and alert failures. Reconcile each exception against provider and supplier records. Removing a recovery URL does not invalidate an ONVO link.

## Stop and recover

Freeze writes immediately on a duplicate charge, incorrect stock, missed settlement, mixed writer versions or loss of reconciliation visibility. Preserve the ledger and signed callback handler. Keep existing provider links under review. Reconcile every active hold and outstanding payment before allowing any legacy writer to resume. Restore the approved compatible release while frozen, verify both payment methods and obtain operator sign-off before reopening. Record the final inventory and payment reconciliation in the release ticket.
