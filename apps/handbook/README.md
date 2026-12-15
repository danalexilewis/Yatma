# Yatma Handbook

- [Getting started](content/docs/getting-started.mdx) and [planning your day](content/docs/daily-use.mdx)
- [Bring your own storage](content/docs/storage.mdx) and [AI and your own key](content/docs/ai.mdx)
- [Where your data goes](content/docs/architecture.mdx) and [privacy and compliance](content/docs/privacy.mdx)
- [Why I made Yatma](content/docs/why.mdx) and [collaborating](content/docs/contribute.mdx)

## Run the handbook

Use the [repository prerequisites](../../README.md#develop) and run these from the repository root.

```sh
pnpm install
pnpm --filter @yatma/handbook dev
```

Open the URL printed by Next.js. Edit MDX in [content/docs](content/docs) and order the sidebar in [meta.json](content/docs/meta.json). Keep instructions specific to the current local workspace. Label any optional connected paths.

## Verify and publish

```sh
pnpm --filter @yatma/handbook typecheck
pnpm --filter @yatma/handbook build
pnpm exec playwright test --config apps/handbook/playwright.config.ts
pnpm storyboard --config apps/handbook/playwright.config.ts
```

The Playwright check uses Python 3 to serve the built site on loopback. Publish the contents of `apps/handbook/out/` at the root of a static host with directory indexes. The build includes the search index and renders Mermaid to SVG. It needs no API keys or account services.
