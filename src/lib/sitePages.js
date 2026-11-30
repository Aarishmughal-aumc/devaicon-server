/**
 * The public pages written in code in the Next.js site (client/src/app/(main)),
 * with the searches each one is meant to rank for. The dashboard uses it to:
 *
 *  - accept these paths as redirect targets for a retired service page, and
 *  - warn before a service page is published for a search one of these
 *    already answers, since two pages for one search compete in Google.
 *
 * Since 2026-11-30 every content page is built in the dashboard; what's left
 * here are the site's own pages (home, hubs, forms, legal). Keep it in step if
 * one is added in code (see client/src/lib/moved-pages.mjs for moved ones).
 * `searches` are lowercase; the page title is checked as well.
 */
export const SITE_PAGES = [
  { path: '/', title: 'Home', searches: [] },
  { path: '/whatwedo', title: 'What We Do', searches: [] },
  { path: '/about-devaicon', title: 'About Devaicon', searches: [] },
  { path: '/careers', title: 'Careers at Devaicon', searches: ['devaicon careers'] },
  { path: '/contact-us', title: 'Contact Us', searches: [] },
  { path: '/insights', title: 'Insights & Resources', searches: [] },
  { path: '/industries', title: 'Industries We Serve', searches: [] },
  { path: '/security', title: 'Security Policy', searches: [] },
  { path: '/privacy', title: 'Privacy Policy', searches: [] },
  { path: '/cookies', title: 'Cookie Policy', searches: [] },
];

/** /services/<slug> paths that are written in code, so no dashboard page may take them. */
export const CODED_SERVICE_SLUGS = SITE_PAGES.map((p) => p.path)
  .filter((p) => p.startsWith('/services/'))
  .map((p) => p.slice('/services/'.length));

const SITE_PATHS = new Set(SITE_PAGES.map((p) => p.path));
export const isCodedSitePath = (path) => SITE_PATHS.has(path);

/**
 * Paths of content pages that moved from code to /services/<slug>, as in
 * client/src/lib/moved-pages.mjs. Saved pages that still name an old path
 * as their breadcrumb parent or redirect target are updated at start-up.
 */
export const MOVED_PATHS = {
  '/engagement-models': '/services/engagement-models',
  '/capabilities/application-software-development': '/services/capabilities-application-software-development',
  '/capabilities/consulting-transformation': '/services/capabilities-consulting-transformation',
  '/capabilities/intelligent-systems-data': '/services/capabilities-intelligent-systems-data',
  '/capabilities/infrastructure-enterprise-systems': '/services/capabilities-infrastructure-enterprise-systems',
  '/capabilities/open-edx-services': '/services/capabilities-open-edx-services',
  '/capabilities/open-edx-services/open-edx-development': '/services/open-edx-development',
  '/capabilities/open-edx-services/open-edx-hosting': '/services/open-edx-hosting',
  '/industries/bfsi': '/services/industries-bfsi',
  '/industries/public-sector': '/services/industries-public-sector',
  '/industries/hospitality': '/services/industries-hospitality',
  '/industries/manufacturing': '/services/industries-manufacturing',
  '/industries/retail': '/services/industries-retail',
  '/industries/professional-services': '/services/industries-professional-services',
  '/industries/nonprofit': '/services/industries-nonprofit',
  '/industries/education': '/services/industries-education',
};
