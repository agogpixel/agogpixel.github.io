import process from 'node:process';
import {
  filterPublishedGames,
  validateGameCatalog,
  type GameCatalogEntry,
  type GameCatalogInput,
} from '../lib/games-schema.ts';

/**
 * Production game catalog.
 *
 * Flagship title *Escape From Cygnus X-1* is published with its live itch.io
 * storefront embed.
 */
export const productionGames: readonly GameCatalogInput[] = [
  {
    slug: 'escape-from-cygnus-x-1',
    title: 'Escape From Cygnus X-1',
    description:
      'Lone-pilot 2D space-arcade action shooter caught in the pull of Cygnus X-1. Blast asteroids, drones, and UFOs, dodge lethal relativistic jets, and fight for escape velocity in the playable web demo.',
    draft: false,
    itchEmbedId: 2585247,
    itchUrl: 'https://agogpixel.itch.io/escape-from-cygnus-x-1',
  },
];

/**
 * Deterministic storefront fixture entry injected only when SITE_FIXTURES=1
 * to exercise itch.io and Steam widget rendering in offline CI gates.
 */
export const fixtureGames: readonly GameCatalogInput[] = [
  {
    slug: 'fixture-cygnus-x-1-showcase',
    title: 'Escape From Cygnus X-1 (Fixture Preview)',
    description:
      'Fixture storefront entry exercising lazy-loaded itch.io and Steam embed frames for offline verification.',
    draft: false,
    itchEmbedId: 9999001,
    steamAppId: 9999002,
    itchUrl: 'https://agogpixel.itch.io/escape-from-cygnus-x-1',
  },
];

export function isFixturesEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return env.SITE_FIXTURES === '1';
}

/**
 * Returns the Zod-validated game catalog for the active build environment.
 */
export function getCatalogGames(
  env: Readonly<Record<string, string | undefined>> = process.env
): GameCatalogEntry[] {
  const entries = isFixturesEnabled(env)
    ? [...productionGames, ...fixtureGames]
    : [...productionGames];

  return validateGameCatalog(entries);
}

/**
 * Returns validated, non-draft games eligible to render on the landing page.
 */
export function getPublishedCatalogGames(
  env: Readonly<Record<string, string | undefined>> = process.env
): GameCatalogEntry[] {
  return filterPublishedGames(getCatalogGames(env));
}
