import mongoose from 'mongoose';

/**
 * A site path kept out of /sitemap.xml and /llms.txt, set from the
 * dashboard's Sitemap section. The page itself is untouched: it stays live
 * (or not) as before; this only stops the site advertising it to crawlers.
 */
const sitemapExclusionSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, unique: true, trim: true, maxlength: 300 },
    excludedBy: { type: String, default: '' },
  },
  { timestamps: true, versionKey: false },
);

export const SitemapExclusion = mongoose.model('SitemapExclusion', sitemapExclusionSchema);
