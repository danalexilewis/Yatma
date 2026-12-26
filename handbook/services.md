# Services

**One front door.** The screens reach every rule through it.

## Yatma service {#yatma:service}

`services/yatma.service.ts`

`connect(workspace)` gives each operation only the model functions it names, and checks what goes in and comes out against `contracts.ts`. The contract is a [Never-rest](https://www.npmjs.com/package/@eddy-works/never-rest) one, so the same routes could answer REST or MCP calls.

It also keeps a journal:

```text
 a request ──▶ the operation changes records ──▶ each record is noted as it was
                          │
              refused ────┴──── worked
                 │                 │
        put everything back    keep the notes for Undo
```

The last 20 changes can be undone, in any order. Opening a new day clears them.
