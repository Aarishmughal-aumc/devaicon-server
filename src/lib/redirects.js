import { ServicePage } from '../models/ServicePage.js';
import { revalidate } from './blog.js';
import { isCodedSitePath } from './sitePages.js';
import { serviceSlugOf } from './servicePages.js';

// The rules a retired service page's redirect follows (set in its editor's
// Redirect panel): it lands on a real, live page, and never on another
// redirect, so no visitor goes through two.

/** Insights posts and roles: accepted as targets, though not checked one by one. */
const CONTENT_PATH = /^\/(insights|careers)\/[a-z0-9-]+$/;

/** Where `path` redirects to now, or null. */
async function redirectOf(path) {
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
 * Point every page that redirects to `from` at `to` instead, now that `from`
 * redirects there itself. Returns how many changed.
 */
export async function repoint(from, to) {
  const r = await ServicePage.updateMany({ redirectTo: from }, { $set: { redirectTo: to } });
  return r.modifiedCount;
}

/** Every retired service page's redirect: `{ "/services/old": "/new" }`. */
export async function redirectMap() {
  const pages = await ServicePage.find({ redirectTo: { $nin: ['', null] } }).select('slug redirectTo').lean();
  return Object.fromEntries(pages.map((p) => [`/services/${p.slug}`, p.redirectTo]));
}

/** Refresh the site's lists of pages: the sitemap and llms.txt. */
export function revalidateRedirects(...paths) {
  revalidate([...new Set([...paths.filter(Boolean), '/sitemap.xml', '/llms.txt'])], ['services']);
}
