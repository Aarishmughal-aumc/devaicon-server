import { Router } from 'express';
import { requirePermission } from '../middleware/auth.js';
import { SitemapExclusion } from '../models/SitemapExclusion.js';
import { normalizeSitePath, revalidateSitemap, sitemapInventory } from '../lib/sitemap.js';

/**
 * The dashboard's Sitemap section: which pages /sitemap.xml lists and why,
 * and the paths kept out of it by hand.
 */
const router = Router();

router.use(requirePermission('sitemap.manage'));

router.get('/', async (_req, res) => {
  try {
    res.json(await sitemapInventory());
  } catch (e) {
    console.error('GET /sitemap failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

/** `{ path, excluded }`: keep a path out of the sitemap, or let it back in. */
router.put('/exclusions', async (req, res) => {
  const body = req.body ?? {};
  const path = normalizeSitePath(body.path);
  if (!path) {
    return res.status(400).json({
      error: 'invalid',
      message: 'Enter a path on this site, such as /services/old-page.',
    });
  }
  const excluded = body.excluded !== false;
  try {
    if (excluded) {
      await SitemapExclusion.updateOne(
        { path },
        { $setOnInsert: { path, excludedBy: req.user.username } },
        { upsert: true },
      );
    } else {
      await SitemapExclusion.deleteOne({ path });
    }
    await revalidateSitemap();
    res.json({ path, excluded });
  } catch (e) {
    console.error('PUT /sitemap/exclusions failed:', e?.message ?? e);
    res.status(500).json({ error: 'db_error' });
  }
});

/** Rebuild /sitemap.xml now, re-reading posts, roles and service pages. */
router.post('/refresh', async (_req, res) => {
  await revalidateSitemap({ everything: true });
  res.json({ ok: true });
});

export default router;
