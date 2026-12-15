import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import { source } from "../source";
import HandbookSearch from "./search";
import "./style.css";

function Brand() {
  return (
    <span className="brand">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="currentColor" />
        <path
          d="m7 9 7 7 7-7M14 16v5"
          stroke="var(--color-fd-background)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Yatma <span>Handbook</span>
    </span>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider search={{ SearchDialog: HandbookSearch }}>
          <DocsLayout
            tree={source.getPageTree()}
            nav={{ title: <Brand /> }}
            githubUrl="https://github.com/danalexilewis/Yatma"
          >
            {children}
          </DocsLayout>
        </RootProvider>
      </body>
    </html>
  );
}
