# Checkout staging gate

Keep CHECKOUT_RESERVAS unset. This draft lives outside migrations. Never run it on the live store for testing.

In a disposable copy first verify pedidos has unique numero_orden, numeric CRC total, JSON array productos, matching estado and metodo_pago, and no incompatible triggers. Check catalog IDs remain stable across supplier deletes and reimports. Verify RLS, service_role permissions and that no public endpoint can write pedidos or expose the new identifiers.

Apply checkout.sql followed by recovery.sql only in isolation. Set ONVO_SIGNING_SECRET to the sandbox endpoint secret and CHECKOUT_RESERVAS=1 on every checkout writer in that environment. Retain the separate ONVO_WEBHOOK_SECRET only for legacy callbacks. Test the [signed format](https://docs.onvopay.com/webhooks/upgrade) and [signature rotation](https://docs.onvopay.com/webhooks/verify-signatures). Confirm a real signed checkout_session.succeeded includes data.object.id, amount in minor units, currency CRC and metadata.numeroOrden and metadata.reserva. These are fixture assumptions. Verify settlement semantics and mode. Missing or mismatched facts require manual review. No provider polling or automatic recovery of missed events is implemented.

Run node --test tests/*.test.mjs and node tests/staging/reservas.cjs with @electric-sql/pglite available via NODE_PATH. On Windows, run node tests/staging/concurrent.cjs with pg and @embedded-postgres/windows-x64@16.16.0-beta.19 on NODE_PATH. It starts an isolated password-protected loopback database and checks both lock waits. Repeat on the staging schema.

## Operations before any rollout

### Rehearsing an unpaid ONVO cancellation in disposable staging

After verifying all payment links are permanently unpayable and no payment settled, use an owner connection at READ COMMITTED. Start a transaction and execute release-onvo.sql with bound parameters for the order number, independently checked reserva_ref UUID and nonempty cancellation or expiry evidence reference. Compare every returned product and quantity with the reviewed order. Roll back and investigate on zero rows, any mismatch or an uncertain outcome. Commit only a complete match. Verify the ledger and review queue afterward. The order stays pendiente_pago and a late callback requires manual reconciliation. This statement cannot verify provider evidence. It does not cover transfers or fulfilled orders.

### Rollout checklist

- Reconcile existing open orders against supplier stock. Freeze checkout during cutover and rollback. Mixed versions and disabled writers bypass reservations. Never turn off the flag with outstanding holds and resume sales without accounting for them.
- Stock shown on product pages remains supplier stock. Checkout can reject a previously displayed quantity. The browser reuses an attempt ID for the same products and quantities in one tab until transfer success or confirmed payment. Another tab, cleared storage or a changed cart may create separate holds. See the same-tab recovery checks below. Test blocked browser storage and stale clients.
- Use review.sql for read-only triage before any release. Holds have no automatic expiry. An operator must verify cancellation and expiration of every payable link, or confirm supplier stock already reflects fulfillment. Browser cancellations, timeouts and archive flags are insufficient.
- In a single owner transaction lock the order FOR UPDATE first, recheck payment status, then set liberada and a nonempty motivo on all its active reservations together. Keep rows for review. Reconcile late payments separately. Monitor pending orders, stale holds and callback failures. Test the operator procedure and alerts before activation.
- Keep the signed handler and schema for in-flight payments during rollback. Do not drop the ledger. Require explicit production approval.

### Same-tab recovery rehearsal

With reservations enabled, interrupt the browser response after the server saves the order and hosted link. Resubmit the same cart, payment method and customer fields in the same tab. Verify one order, one set of holds, one provider session and the original URL. Repeat for transfers and verify no second notification. A verified payment should open confirmation directly. Check the PostgREST relationship shape (enlaces_checkout as one object, reservas_checkout as an array) and service role permissions.

The local retry window is 15 minutes from link storage. Confirm the actual sandbox host (currently limited to HTTPS on onvopay.com and its subdomains), expiry and one-time payment semantics before enabling this. A browser retry cannot determine whether an unreported payment settled. Missing links, lost provider responses, released holds and expired recovery windows require review. Never recreate a session on retry. Treat URLs as sensitive, exclude them from logs and arrange owner-only cleanup after the recovery window. Verify blocked session storage prevents staged submission.
