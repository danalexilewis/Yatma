# Opt-in connected service checks

This harness checks the public health contract over HTTPS and intentionally
does not log in, contact providers, write data, or call destructive routes. It
is a smoke check for a disposable staging Worker only; it does not prove Clerk,
UserSpace storage, sync, or device behavior. The Worker HTTP/auth and journal
fixtures remain the local evidence for those branches.

Set `YATMA_TEST_BASE_URL` to the HTTPS origin of an isolated disposable Worker.
The harness rejects localhost, non-HTTPS origins, URL credentials, and paths.
Then run:

```sh
node e2e/service/health.mjs
```

Both health routes must satisfy the shared response schema and agree on the stage.
An undeclared POST to the health route must return the typed 404. A credential-free
WebSocket upgrade at the root must return 401. A TLS failure or a timeout is a
failure, never evidence of rejection. Record revision, stage, time, command and
sanitized status. Do not include tokens or response headers. The remaining
[connected checks](../../docs/development/feature-verification.md#connected-checks)
require separate environment evidence.
