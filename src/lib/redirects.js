import { Redirect } from '../models/Redirect.js';
import { ServicePage } from '../models/ServicePage.js';
import { revalidate } from './blog.js';
import { SITE_PAGES, isCodedSitePath } from './sitePages.js';
import { readRedirectTarget, serviceSlugOf } from './servicePages.js';

// The rules every redirect follows, whether it's set on a service page in its
// editor or in the Redirects module: it lands on a real, live page, and never
// on another redirect, so no visitor goes through two.

const iso = (d) => (d ? new Date(d).toISOString() : '');

/** Insights posts and roles: accepted as targets, though not checked one by one. */
const CONTENT_PATH = /^\/(insights|careers)\/[a-z0-9-]+$/;

/** Where `path` redirects to now, from either source, or null. */
export async function redirectOf(path) {
  const r = await Redirect.findOne({ from: path }).select('to').lean();
  if (r) return r.to;
  const slug = serviceSlugOf(path);
  if (!slug) return null;
  const page = await ServicePage.findOne({ slug, redirectTo: { $nin: ['', null] } }).select('redirectTo').lean();
  return page?.redirectTo ?? null;
}

/** Why visitors can't be sent to `to`, in words to show; null when they can. */
export async function targetProblem(to) {
  const onward = await redirectOf(to);
  if (onward) return `${to} itself redirects to ${onward}. Redirect to ${onward} instead.`;
  const slug = serviceSlugOf(to);
  const page = slug ? await ServicePage.findOne({ slug }).select('status').lean() : null;
  if (page) return page.status === 'published' ? null : `${to} is a draft. Publish it first, then redirect to it.`;
  if (isCodedSitePath(to) || CONTENT_PATH.test(to)) return null;
  return `There's no page at ${to}. Redirect to a live service page or another page on the site.`;
}

/**
 * Point everything that redirects to `from` at `to` instead, now that `from`
 * redirects there itself. Returns how many redirects changed.
 */
export async function repoint(from, to) {
  const [a, b] = await Promise.all([
    Redirect.updateMany({ to: from }, { $set: { to } }),
    ServicePage.updateMany({ redirectTo: from }, { $set: { redirectTo: to } }),
  ]);
  return a.modifiedCount + b.modifiedCount;
}

/** Every redirect the site serves: `{ "/old": "/new" }`. */
export async function redirectMap() {
  const [own, pages] = await Promise.all([
    Redirect.find().select('from to').lean(),
    ServicePage.find({ redirectTo: { $nin: ['', null] } }).select('slug redirectTo').lean(),
  ]);
  return {
    ...Object.fromEntries(pages.map((p) => [`/services/${p.slug}`, p.redirectTo])),
    ...Object.fromEntries(own.map((r) => [r.from, r.to])),
  };
}

/** The old addresses the Redirects module holds, for the overlap check. */
export async function redirectedPaths() {
  return new Set(await Redirect.distinct('from'));
}

/** Refresh the site's copies: the pages involved, the sitemap and llms.txt. */
export function revalidateRedirects(...paths) {
  revalidate([...new Set([...paths.filter(Boolean), '/sitemap.xml', '/llms.txt'])], ['services']);
}

/**
 * An old address as typed, made a site path: the same tidying as a target.
 * Returns `{ path }` or `{ problem }`; whether it's free is the route's job.
 */
export function readRedirectSource(value) {
  if (!String(value ?? '').trim()) return { problem: 'Enter the old address to redirect.' };
  const r = readRedirectTarget(value);
  if (r.problem) return { problem: r.problem.replace('send visitors to', 'redirect') };
  if (r.path === '/') return { problem: 'The home page can’t be redirected.' };
  // Redirected in the site's code already (next.config.mjs), which wins.
  if (r.path === '/services') return { problem: '/services already redirects to /whatwedo in the site’s code.' };
  if (r.path.startsWith('/_next/') || /\.[a-z0-9]+$/i.test(r.path)) {
    return { problem: 'Only page addresses can be redirected here, not files.' };
  }
  return r;
}

/** Pages people may send visitors to: code pages and live dashboard pages, minus redirected ones. */
export async function redirectTargets() {
  const [map, pages] = await Promise.all([
    redirectMap(),
    ServicePage.find({ status: 'published', redirectTo: { $in: ['', null] } }).select('slug title').lean(),
  ]);
  return [
    ...SITE_PAGES.map((p) => ({ path: p.path, title: p.title, kind: 'code' })),
    ...pages.map((p) => ({ path: `/services/${p.slug}`, title: p.title, kind: 'dashboard' })),
  ].filter((t) => !map[t.path]);
}

export function serializeRedirect(r) {
  return {
    id: String(r._id),
    from: r.from,
    to: r.to,
    note: r.note ?? '',
    createdBy: r.createdBy ?? '',
    updatedBy: r.updatedBy ?? '',
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  };
}
