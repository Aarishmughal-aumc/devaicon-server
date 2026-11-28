import { Router } from 'express';
import mongoose from 'mongoose';
import { ServicePage } from '../models/ServicePage.js';
import { requirePermission } from '../middleware/auth.js';
import { slugify } from '../lib/blog.js';
import {
  applyServicePageFields,
  findOverlaps,
  isCodedSitePath,
  overlapMessage,
  publishProblems,
  readRedirectTarget,
  serviceSlugOf,
  revalidateServicePage,
  serializeAdminServicePage,
  serializeServicePageSummary,
  serviceSlugProblem,
} from '../lib/servicePages.js';

/** Service pages built from content blocks. Everything needs services.manage. */
const router = Router();

router.use(requirePermission('services.manage'));

async function loadPage(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ error: 'not_found' });
    return null;
  }
  const page = await ServicePage.findById(id);
  if (!page) res.status(404).json({ error: 'not_found' });
  return page;
}

// Only a page with neither a usable slug nor a title gets a numbered URL. A
// real URL that's taken is refused, never quietly numbered: a "-2" copy of a
// page is a second page for the same search, competing with the first.
async function untitledSlug() {
  let slug = 'untitled-service';
  for (let n = 2; await ServicePage.exists({ slug }); n += 1) slug = `untitled-service-${n}`;
  return slug;
}

const slugTaken = (other) => ({
  status: 409,
  error: 'slug_taken',
  message: `/services/${other.slug} is already “${other.title}”${other.redirectTo ? ` (redirected to ${other.redirectTo})` : ''}. Edit that page instead, or give this one its own URL.`,
});

/** All pages, for overlap checks: the fields they compare, nothing more. */
const comparable = () => ServicePage.find().select('title slug status redirectTo seo.focusKeyphrase seo.metaTitle').lean();

const send = (res, problem) =>
  res.status(problem.status).json({ error: problem.error, message: problem.message });

// `?full=1` sends whole pages rather than summaries, for exporting.
router.get('/', async (req, res) => {
  const serialize = req.query.full === '1' ? serializeAdminServicePage : serializeServicePageSummary;
  try {
    const pages = await ServicePage.find().sort({ updatedAt: -1 }).lean();
    res.json({ pages: pages.map(serialize) });
  } catch (e) {
    console.error('GET /service-pages failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

// The whole page, drafts included; the preview renders from this too.
router.get('/:id', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  res.json({ page: serializeAdminServicePage(page) });
});

/**
 * Create a draft, from a blank form or an imported file. The URL comes from
 * `slug` or the title, made unique rather than refused.
 */
router.post('/', async (req, res) => {
  const { slug: rawSlug, status: _status, ...fields } = req.body ?? {};
  const page = new ServicePage({
    title: 'Untitled service page',
    createdBy: req.user.username,
    updatedBy: req.user.username,
  });
  const problem = applyServicePageFields(page, fields);
  if (problem) return send(res, problem);
  try {
    const base = [slugify(rawSlug), slugify(page.title)].find((s) => !serviceSlugProblem(s));
    if (base) {
      const other = await ServicePage.findOne({ slug: base }).select('slug title redirectTo').lean();
      if (other) return send(res, slugTaken(other));
      page.slug = base;
    } else {
      page.slug = await untitledSlug();
    }
    await page.save();
    res.status(201).json({ page: serializeAdminServicePage(page) });
  } catch (e) {
    console.error('POST /service-pages failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

/** Save page fields; any subset may be sent. A live page updates at once. */
router.patch('/:id', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  const body = req.body ?? {};

  const problem = applyServicePageFields(page, body);
  if (problem) return send(res, problem);

  if (body.slug !== undefined) {
    const slug = String(body.slug).trim().toLowerCase();
    if (slug !== page.slug) {
      // A published page's URL may already be shared, linked or indexed.
      if (page.publishedAt) {
        return res.status(409).json({
          error: 'slug_locked',
          message: 'The URL is fixed once a page has been published.',
        });
      }
      const slugProblem = serviceSlugProblem(slug);
      if (slugProblem) return res.status(400).json({ error: 'invalid', message: slugProblem });
      const other = await ServicePage.findOne({ slug, _id: { $ne: page._id } }).select('slug title redirectTo').lean();
      if (other) return send(res, slugTaken(other));
      page.slug = slug;
    }
  }

  page.updatedBy = req.user.username;
  try {
    await page.save();
  } catch (e) {
    if (e?.code === 11000) {
      return res.status(409).json({ error: 'slug_taken', message: 'Another service page already uses that URL.' });
    }
    console.error('PATCH /service-pages failed:', e?.message ?? e);
    return res.status(500).json({ error: 'db_error' });
  }
  if (page.status === 'published') revalidateServicePage(page.slug);
  res.json({ page: serializeAdminServicePage(page) });
});

/** Other pages aimed at the same search as this one, for the editor's warning. */
router.get('/:id/overlaps', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  res.json({ overlaps: findOverlaps(page, await comparable()) });
});

/**
 * Put a page on the site, once it has everything it needs. A page aimed at a
 * search another page already answers is refused with `overlap` unless the
 * body says `allowOverlap: true`, which the editor sends once someone has
 * read the warning and chosen to publish anyway.
 */
router.post('/:id/publish', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  if (page.redirectTo) {
    return res.status(409).json({
      error: 'redirected',
      message: `This page redirects to ${page.redirectTo}. Remove the redirect before publishing it.`,
    });
  }
  const problems = publishProblems(page);
  if (problems.length > 0) {
    return res.status(400).json({
      error: 'not_ready',
      message: `Not ready to publish: ${problems.join(' ')}`,
      problems,
    });
  }
  if (page.status !== 'published' && req.body?.allowOverlap !== true) {
    const overlaps = findOverlaps(page, await comparable());
    if (overlaps.length > 0) {
      return res.status(409).json({ error: 'overlap', message: overlapMessage(overlaps), overlaps });
    }
  }
  if (page.status !== 'published') {
    page.status = 'published';
    // The first publish dates the page; later ones keep that date.
    page.publishedAt ??= new Date();
  }
  page.updatedBy = req.user.username;
  await page.save();
  revalidateServicePage(page.slug);
  res.json({ page: serializeAdminServicePage(page) });
});

/** Take a page off the site, back to a draft. Its URL stays reserved. */
router.post('/:id/unpublish', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  const wasLive = page.status === 'published';
  page.status = 'draft';
  page.updatedBy = req.user.username;
  await page.save();
  if (wasLive) revalidateServicePage(page.slug);
  res.json({ page: serializeAdminServicePage(page) });
});

/** Pages whose content links to `path`, so the editor can say which to update. */
async function pagesLinkingTo(path, exceptId) {
  const escaped = path.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  // As a whole link, in a link field or in markdown: "/services/x",
  // "https://devaicon.com/services/x", "(/services/x#faq)".
  const pattern = new RegExp(`(?:^|["(\\s])(?:https?://(?:www\\.)?devaicon\\.com)?${escaped}(?=$|["?#)\\s])`, 'i');
  const pages = await ServicePage.find({ _id: { $ne: exceptId }, redirectTo: '' }).select('title slug heroButtonLink blocks').lean();
  return pages
    .filter((p) => pattern.test(JSON.stringify([p.heroButtonLink, p.blocks])))
    .map((p) => ({ id: String(p._id), title: p.title, path: `/services/${p.slug}` }));
}

/**
 * Retire a page: its address answers with a 301 to `to`, a page on this site
 * (a live dashboard page or one written in code), whatever the page's
 * status. Pages already redirecting here are pointed at `to` as well, so no
 * visitor goes through two redirects.
 */
router.post('/:id/redirect', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  const target = readRedirectTarget(req.body?.to);
  if (target.problem) return res.status(400).json({ error: 'invalid', message: target.problem });
  const to = target.path;
  const own = `/services/${page.slug}`;
  if (to === own) return res.status(400).json({ error: 'invalid', message: 'A page can’t redirect to itself.' });

  const slug = serviceSlugOf(to);
  const other = slug ? await ServicePage.findOne({ slug }).lean() : null;
  if (other) {
    if (other.redirectTo) {
      return res.status(400).json({
        error: 'invalid',
        message: `${to} itself redirects to ${other.redirectTo}. Redirect to ${other.redirectTo} instead.`,
      });
    }
    if (other.status !== 'published') {
      return res.status(400).json({ error: 'invalid', message: `${to} is a draft. Publish it first, then redirect to it.` });
    }
  } else if (!isCodedSitePath(to) && !/^\/(insights|careers)\/[a-z0-9-]+$/.test(to)) {
    return res.status(400).json({
      error: 'invalid',
      message: `There's no page at ${to}. Redirect to a live service page or another page on the site.`,
    });
  }

  page.redirectTo = to;
  page.updatedBy = req.user.username;
  await page.save();
  const repointed = await ServicePage.find({ redirectTo: own }).select('slug').lean();
  if (repointed.length) await ServicePage.updateMany({ redirectTo: own }, { $set: { redirectTo: to } });
  revalidateServicePage(page.slug, ...repointed.map((p) => p.slug));

  res.json({
    page: serializeAdminServicePage(page),
    repointed: repointed.length,
    linkedFrom: await pagesLinkingTo(own, page._id),
  });
});

/** Bring a redirected page back: its address shows the page again if it's live. */
router.delete('/:id/redirect', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  if (page.redirectTo) {
    page.redirectTo = '';
    page.updatedBy = req.user.username;
    await page.save();
    revalidateServicePage(page.slug);
  }
  res.json({ page: serializeAdminServicePage(page) });
});

router.delete('/:id', async (req, res) => {
  const page = await loadPage(req, res);
  if (!page) return;
  const wasLive = page.status === 'published' || Boolean(page.redirectTo);
  await page.deleteOne();
  if (wasLive) revalidateServicePage(page.slug);
  res.json({ ok: true });
});

export default router;
