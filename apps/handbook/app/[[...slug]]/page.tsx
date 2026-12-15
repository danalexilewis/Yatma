import { renderMermaidSVG } from "beautiful-mermaid";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import defaultComponents from "fumadocs-ui/mdx";
import { notFound } from "next/navigation";
import { source } from "../../source";

type Props = { params: Promise<{ slug?: string[] }> };

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: Props) {
  const page = source.getPage((await params).slug);
  if (!page) notFound();
  return { title: page.data.title + " · Yatma Handbook", description: page.data.description };
}

/** Only trusted handbook sources are rendered. No diagram service receives the text. */
function Mermaid({ chart, label }: { chart: string; label: string }) {
  // The renderer adds a Google Fonts import even for a system font.
  const svg = renderMermaidSVG(chart, {
    padding: 16,
    nodeSpacing: 16,
    layerSpacing: 28,
    bg: "#f1f8f4",
    fg: "#12382b",
    accent: "#0b6d3c",
    font: "system-ui",
  }).replace(/@import url\([^)]+\);/g, "");
  return (
    <div
      className="diagram"
      role="img"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export default async function Page({ params }: Props) {
  const page = source.getPage((await params).slug);
  if (!page) notFound();
  const { body: Content, title, description } = page.data;
  const { toc } = await page.data.load();
  return (
    <DocsPage toc={toc}>
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{description}</DocsDescription>
      <DocsBody>
        <Content components={{ ...defaultComponents, Mermaid }} />
      </DocsBody>
    </DocsPage>
  );
}
