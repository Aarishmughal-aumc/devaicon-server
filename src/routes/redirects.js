import { Router } from 'express';
import mongoose from 'mongoose';
import { Redirect } from '../models/Redirect.js';
import { ServicePage } from '../models/ServicePage.js';
import { requirePermission } from '../middleware/auth.js';
import { str } from '../lib/fields.js';
import { readRedirectTarget, serviceSlugOf } from '../lib/servicePages.js';
import {
  readRedirectSource,
  redirectTargets,
  repoint,
  revalidateRedirects,
  serializeRedirect,
  targetProblem,
} from '../lib/redirects.js';

/**
 * The dashboard's Redirects module: send an old site address, usually a page
 * written in code, to the page that replaced it with a 301. Same permission
 * as service pages, since retiring pages for one another is part of that job.
 */
const router = Router();
router.use(requirePermission('services.manage'));

const bad = (res, message, status = 400, error = 'invalid') => res.status(status).json({ error, message });

async function load(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ error: 'not_found' });
    return null;
  }
  const r = await Redirect.findById(req.params.id);
  if (!r) res.status(404).json({ error: 'not_found' });
  return r;
}

/**
 * Everything the module shows: its own redirects, the ones set on service
 * pages (read-only here), and the pages a redirect may go to.
 */
router.get('/', async (_req, res) => {
  try {
    const [own, pages, targets] = await Promise.all([
      Redirect.find().sort({ updatedAt: -1 }).lean(),
      ServicePage.find({ redirectTo: { $nin: ['', null] } }).select('slug title redirectTo updatedAt updatedBy').sort({ updatedAt: -1 }).lean(),
      redirectTargets(),
    ]);
    res.json({
      redirects: own.map(serializeRedirect),
      pageRedirects: pages.map((p) => ({
        pageId: String(p._id),
        title: p.title,
        from: `/services/${p.slug}`,
        to: p.redirectTo,
        updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : '',
        updatedBy: p.updatedBy ?? '',
      })),
      targets,
    });
  } catch (e) {
    console.error('GET /redirects failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

/** Why `to` can't be this redirect's target, or null. */
async function checkTarget(from, rawTo) {
  const target = readRedirectTarget(rawTo);
  if (target.problem) return { problem: target.problem };
  if (target.path === from) return { problem: 'An address can’t redirect to itself.' };
  const problem = await targetProblem(target.path);
  return problem ? { problem } : { path: target.path };
}

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const source = readRedirectSource(body.from);
  if (source.problem) return bad(res, source.problem);
  const from = source.path;

  const slug = serviceSlugOf(from);
  const page = slug ? await ServicePage.findOne({ slug }).select('_id title').lean() : null;
  if (page) {
    return bad(
      res,
      `${from} is the dashboard page “${page.title}”. Open it in Service pages and use its Redirect panel instead.`,
      409,
      'is_service_page',
    );
  }
  const existing = await Redirect.findOne({ from }).lean();
  if (existing) return bad(res, `${from} already redirects to ${existing.to}. Edit that redirect instead.`, 409, 'exists');

  const target = await checkTarget(from, body.to);
  if (target.problem) return bad(res, target.problem);

  try {
    const r = await Redirect.create({
      from,
      to: target.path,
      note: str(body.note, 300),
      createdBy: req.user.username,
      updatedBy: req.user.username,
    });
    const repointed = await repoint(from, target.path);
    revalidateRedirects(from);
    res.status(201).json({ redirect: serializeRedirect(r), repointed });
  } catch (e) {
    if (e?.code === 11000) return bad(res, `${from} already has a redirect.`, 409, 'exists');
    console.error('POST /redirects failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

/** Change where a redirect goes, or its note. The old address stays fixed. */
router.patch('/:id', async (req, res) => {
  const r = await load(req, res);
  if (!r) return;
  const body = req.body ?? {};
  if (body.to !== undefined) {
    const target = await checkTarget(r.from, body.to);
    if (target.problem) return bad(res, target.problem);
    r.to = target.path;
  }
  if (body.note !== undefined) r.note = str(body.note, 300);
  r.updatedBy = req.user.username;
  await r.save();
  revalidateRedirects(r.from);
  res.json({ redirect: serializeRedirect(r) });
});

/** The old address shows whatever is there again, or "not found". */
router.delete('/:id', async (req, res) => {
  const r = await load(req, res);
  if (!r) return;
  await r.deleteOne();
  revalidateRedirects(r.from);
  res.json({ ok: true });
});

export default router;
