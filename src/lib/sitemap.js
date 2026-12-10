import { Post, liveFilter } from '../models/Post.js';
import { Job } from '../models/Job.js';
import { ServicePage } from '../models/ServicePage.js';
import { SitemapExclusion } from '../models/SitemapExclusion.js';
import { SITE_PAGES } from './sitePages.js';
import { revalidate } from './blog.js';

/**
 * What the site's /sitemap.xml should list, worked out the same way
 * client/src/app/sitemap.js does: keep the two in step. The dashboard's
 * Sitemap section shows this next to the live file.
 */

const MAX_PATH = 300;

/**
 * A site path as the sitemap spells it: "/a/b", no query, hash or trailing
 * slash. Accepts a full devaicon.com URL too. Null when it isn't one.
 */
export function normalizeSitePath(value) {
  let s = String(value ?? '').trim();
  if (!s) return null;
  const abs = s.match(/^https?:\/\/(?:www\.)?devaicon\.com(\/.*)?$/i);
  if (abs) s = abs[1] || '/';
  if (!s.startsWith('/') || s.startsWith('//')) return null;
  s = s.split(/[?#]/)[0];
  if (s.length > 1) s = s.replace(/\/+$/, '');
  if (!s || s.length > MAX_PATH || /\s/.test(s)) return null;
  return s;
}

/** Same rule as isSelfCanonical in client/src/lib/service-pages/managed.ts. */
function selfCanonical(path, canonicalUrl) {
  const c = String(canonicalUrl ?? '').trim();
  return !c || c === path || c.replace(/^https?:\/\/(www\.)?devaicon\.com/i, '') === path;
}

const iso = (d) => (d ? new Date(d).toISOString() : '');

/**
 * Every page the site knows of, with `eligible` (would be listed, before any
 * exclusion) and, when it isn't, `reason` in words.
 */
export async function sitemapInventory() {
  const now = new Date();
  const [pages, posts, jobs, exclusions] = await Promise.all([
    ServicePage.find().select('title slug status redirectTo seo.noindex seo.canonicalUrl publishedAt updatedAt').lean(),
    Post.find().select('title slug status seo.noindex seo.canonicalUrl publishedAt updatedAt').lean(),
    Job.find().select('title slug status publishedAt updatedAt').lean(),
    SitemapExclusion.find().sort({ createdAt: -1 }).lean(),
  ]);

  const entries = [];

  for (const p of SITE_PAGES) {
    entries.push({ path: p.path, title: p.title, kind: 'site', status: 'Live', eligible: true, reason: '' });
  }

  for (const p of pages) {
    const path = `/services/${p.slug}`;
    let reason = '';
    if (p.redirectTo) reason = `Retired: redirects to ${p.redirectTo}.`;
    else if (p.status !== 'published') reason = 'Draft: not on the site.';
    else if (p.seo?.noindex) reason = 'Marked noindex in its SEO settings.';
    else if (!selfCanonical(path, p.seo?.canonicalUrl)) reason = `Canonical URL points elsewhere (${p.seo.canonicalUrl}).`;
    entries.push({
      path,
      title: p.title,
      kind: 'service',
      id: String(p._id),
      status: p.redirectTo ? 'Redirected' : p.status === 'published' ? 'Live' : 'Draft',
      eligible: !reason,
      reason,
      updatedAt: iso(p.updatedAt),
    });
  }

  const liveIds = new Set(
    (await Post.find(liveFilter(now)).select('_id').lean()).map((p) => String(p._id)),
  );
  for (const p of posts) {
    const live = liveIds.has(String(p._id));
    let reason = '';
    if (!live) {
      reason = p.status === 'scheduled' && p.publishedAt
        ? `Scheduled for ${new Date(p.publishedAt).toISOString().slice(0, 10)}.`
        : 'Draft: not on the site.';
    } else if (p.seo?.noindex) reason = 'Marked noindex in its SEO settings.';
    entries.push({
      path: `/insights/${p.slug}`,
      title: p.title,
      kind: 'post',
      id: String(p._id),
      status: live ? 'Live' : p.status === 'scheduled' ? 'Scheduled' : 'Draft',
      eligible: !reason,
      reason,
      updatedAt: iso(p.updatedAt),
    });
  }

  for (const j of jobs) {
    const reason = j.status === 'published' ? ''
      : j.status === 'closed' ? 'Closed role: its page is noindex.'
      : 'Draft: not on the site.';
    entries.push({
      path: `/careers/${j.slug}`,
      title: j.title,
      kind: 'job',
      id: String(j._id),
      status: j.status === 'published' ? 'Open' : j.status === 'closed' ? 'Closed' : 'Draft',
      eligible: !reason,
      reason,
      updatedAt: iso(j.updatedAt),
    });
  }

  return {
    entries,
    exclusions: exclusions.map((e) => ({
      path: e.path,
      excludedBy: e.excludedBy ?? '',
      excludedAt: iso(e.createdAt),
    })),
  };
}

export async function excludedPaths() {
  const rows = await SitemapExclusion.find().select('path').lean();
  return rows.map((r) => r.path);
}

/**
 * Rebuild the sitemap and llms.txt now. `everything` also expires the
 * content caches they read from, for when the file lists something stale.
 */
export function revalidateSitemap({ everything = false } = {}) {
  const tags = everything ? ['sitemap', 'insights', 'careers', 'services'] : ['sitemap'];
  return revalidate(['/sitemap.xml', '/llms.txt'], tags);
}
