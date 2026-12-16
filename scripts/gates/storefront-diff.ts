import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPublishedCatalogGames } from '../../src/data/games.ts';
import {
  ITCH_EMBED_ORIGIN,
  STEAM_WIDGET_ORIGIN,
  resolveGameEmbedCardState,
  type GameCatalogEntry,
} from '../../src/lib/games-schema.ts';
import { decodeHtmlEntities, scanHtmlTags } from './shared.ts';

export interface StorefrontSurfaceExpectations {
  iframeUrls: Set<string>;
  linkUrls: Set<string>;
}

export interface StorefrontDiffResult {
  ok: boolean;
  errors: string[];
  prodCheckedIframes: number;
  prodCheckedLinks: number;
  fixtureCheckedIframes: number;
  fixtureCheckedLinks: number;
}

function collectCatalogExpectations(
  games: readonly GameCatalogEntry[]
): StorefrontSurfaceExpectations {
  const iframeUrls = new Set<string>();
  const linkUrls = new Set<string>();

  for (const game of games) {
    const state = resolveGameEmbedCardState(game);
    if (state.itchEmbedUrl !== undefined) iframeUrls.add(state.itchEmbedUrl);
    if (state.steamWidgetUrl !== undefined) iframeUrls.add(state.steamWidgetUrl);
    if (state.itchFallbackUrl !== undefined) linkUrls.add(state.itchFallbackUrl);
    if (state.steamStoreUrl !== undefined) linkUrls.add(state.steamStoreUrl);
  }

  return { iframeUrls, linkUrls };
}

function extractRenderedStorefrontUrls(htmlContent: string): {
  iframeSrcs: Set<string>;
  anchorHrefs: Set<string>;
} {
  const iframeSrcs = new Set<string>();
  const anchorHrefs = new Set<string>();

  for (const tag of scanHtmlTags(htmlContent)) {
    if (tag.tagName === 'iframe') {
      const srcAttr = tag.attributes.find((attr) => attr.name === 'src' && attr.hasValue);
      if (srcAttr) {
        iframeSrcs.add(decodeHtmlEntities(srcAttr.value).trim());
      }
    } else if (tag.tagName === 'a') {
      const hrefAttr = tag.attributes.find((attr) => attr.name === 'href' && attr.hasValue);
      if (hrefAttr) {
        anchorHrefs.add(decodeHtmlEntities(hrefAttr.value).trim());
      }
    }
  }

  return { iframeSrcs, anchorHrefs };
}

function isStorefrontIframeOrigin(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.origin === ITCH_EMBED_ORIGIN || parsed.origin === STEAM_WIDGET_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * Verifies production vs fixture `index.html` storefront embeds and fallback links against
 * expectations derived directly from `src/data/games.ts`.
 */
export function checkStorefrontDiff(
  prodIndexHtml: string,
  fixtureIndexHtml: string,
  prodGames: readonly GameCatalogEntry[] = getPublishedCatalogGames({}),
  fixtureGames: readonly GameCatalogEntry[] = getPublishedCatalogGames({ SITE_FIXTURES: '1' })
): StorefrontDiffResult {
  const errors: string[] = [];
  const prodExpected = collectCatalogExpectations(prodGames);
  const fixtureExpected = collectCatalogExpectations(fixtureGames);

  const prodActual = extractRenderedStorefrontUrls(prodIndexHtml);
  const fixtureActual = extractRenderedStorefrontUrls(fixtureIndexHtml);

  for (const url of prodExpected.iframeUrls) {
    if (!prodActual.iframeSrcs.has(url)) {
      errors.push(`Production index.html missing expected storefront iframe "${url}".`);
    }
  }
  for (const url of prodExpected.linkUrls) {
    if (!prodActual.anchorHrefs.has(url)) {
      errors.push(`Production index.html missing expected storefront fallback link "${url}".`);
    }
  }

  for (const url of fixtureExpected.iframeUrls) {
    if (!prodExpected.iframeUrls.has(url) && prodActual.iframeSrcs.has(url)) {
      errors.push(`Production index.html unexpectedly rendered fixture storefront iframe "${url}".`);
    }
  }
  for (const url of fixtureExpected.linkUrls) {
    if (!prodExpected.linkUrls.has(url) && prodActual.anchorHrefs.has(url)) {
      errors.push(`Production index.html unexpectedly rendered fixture storefront fallback link "${url}".`);
    }
  }

  for (const url of prodActual.iframeSrcs) {
    if (isStorefrontIframeOrigin(url) && !prodExpected.iframeUrls.has(url)) {
      errors.push(`Production index.html rendered unmanifested storefront iframe "${url}".`);
    }
  }

  for (const url of fixtureExpected.iframeUrls) {
    if (!fixtureActual.iframeSrcs.has(url)) {
      errors.push(`Fixture index.html missing expected storefront iframe "${url}".`);
    }
  }
  for (const url of fixtureExpected.linkUrls) {
    if (!fixtureActual.anchorHrefs.has(url)) {
      errors.push(`Fixture index.html missing expected storefront fallback link "${url}".`);
    }
  }
  for (const url of fixtureActual.iframeSrcs) {
    if (isStorefrontIframeOrigin(url) && !fixtureExpected.iframeUrls.has(url)) {
      errors.push(`Fixture index.html rendered unmanifested storefront iframe "${url}".`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    prodCheckedIframes: prodExpected.iframeUrls.size,
    prodCheckedLinks: prodExpected.linkUrls.size,
    fixtureCheckedIframes: fixtureExpected.iframeUrls.size,
    fixtureCheckedLinks: fixtureExpected.linkUrls.size,
  };
}

export function checkStorefrontDiffFiles(
  prodDistDir: string,
  fixtureDistDir: string
): StorefrontDiffResult {
  const prodIndexPath = path.join(prodDistDir, 'index.html');
  const fixtureIndexPath = path.join(fixtureDistDir, 'index.html');

  if (!fs.existsSync(prodIndexPath)) {
    return {
      ok: false,
      errors: [`Production index.html not found: ${prodIndexPath}`],
      prodCheckedIframes: 0,
      prodCheckedLinks: 0,
      fixtureCheckedIframes: 0,
      fixtureCheckedLinks: 0,
    };
  }

  if (!fs.existsSync(fixtureIndexPath)) {
    return {
      ok: false,
      errors: [`Fixture index.html not found: ${fixtureIndexPath}`],
      prodCheckedIframes: 0,
      prodCheckedLinks: 0,
      fixtureCheckedIframes: 0,
      fixtureCheckedLinks: 0,
    };
  }

  return checkStorefrontDiff(
    fs.readFileSync(prodIndexPath, 'utf8'),
    fs.readFileSync(fixtureIndexPath, 'utf8')
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const prodDistDir = process.argv[2];
  const fixtureDistDir = process.argv[3] || path.resolve(process.cwd(), 'dist');

  if (!prodDistDir) {
    console.error('Usage: storefront-diff.ts <prod-dist-dir> [fixture-dist-dir]');
    process.exit(1);
  }

  const result = checkStorefrontDiffFiles(prodDistDir, fixtureDistDir);
  if (!result.ok) {
    console.error('Storefront Differential Gate FAILED:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Storefront Differential Gate PASSED (prod: ${result.prodCheckedIframes} iframe(s), ${result.prodCheckedLinks} fallback link(s); fixture: ${result.fixtureCheckedIframes} iframe(s), ${result.fixtureCheckedLinks} fallback link(s)).`
  );
}
