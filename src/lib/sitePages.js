/**
 * The public pages written in code in the Next.js site (client/src/app/(main)),
 * with the searches each one is meant to rank for. The dashboard uses it to:
 *
 *  - accept these paths as redirect targets for a retired service page, and
 *  - warn before a service page is published for a search one of these
 *    already answers, since two pages for one search compete in Google.
 *
 * Keep it in step with the site: add a page here when one is written in code,
 * and take it out when it moves to the dashboard (see client/src/lib/moved-pages.mjs).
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
  {
    path: '/services/ai-automation-services-pakistan',
    title: 'AI Automation Services in Pakistan',
    searches: ['ai automation services pakistan', 'ai automation pakistan', 'ai automation services in pakistan'],
  },
  {
    path: '/services/consulting-transformation-pakistan',
    title: 'Strategic Consulting & Transformation in Pakistan',
    searches: ['consulting and transformation pakistan', 'digital transformation consulting pakistan'],
  },
  {
    path: '/capabilities/intelligent-systems-data',
    title: 'Intelligent Systems & Data',
    searches: ['intelligent systems and data'],
  },
  {
    path: '/capabilities/infrastructure-enterprise-systems',
    title: 'Infrastructure & Enterprise Systems',
    searches: ['infrastructure and enterprise systems'],
  },
  { path: '/capabilities/open-edx-services', title: 'Open edX Services', searches: ['open edx services'] },
  {
    path: '/capabilities/open-edx-services/open-edx-development',
    title: 'Open edX Development & Customization',
    searches: ['open edx development', 'open edx customization'],
  },
  {
    path: '/capabilities/open-edx-services/open-edx-hosting',
    title: 'Managed Open edX Hosting',
    searches: ['open edx hosting', 'managed open edx hosting'],
  },
  { path: '/industries/education', title: 'Education & Training Technology', searches: ['education technology'] },
  { path: '/industries/hospitality', title: 'Tourism & Hospitality Technology', searches: ['hospitality technology'] },
  { path: '/industries/manufacturing', title: 'Trading & Manufacturing Technology', searches: ['manufacturing technology'] },
  { path: '/industries/nonprofit', title: 'Non-Profit Technology Solutions', searches: ['nonprofit technology'] },
  { path: '/industries/professional-services', title: 'Professional Services Technology', searches: ['professional services technology'] },
  { path: '/industries/public-sector', title: 'Public Sector Technology Solutions', searches: ['public sector technology'] },
  { path: '/industries/retail', title: 'Retail Technology Solutions', searches: ['retail technology'] },
];

/** /services/<slug> paths that are written in code, so no dashboard page may take them. */
export const CODED_SERVICE_SLUGS = SITE_PAGES.map((p) => p.path)
  .filter((p) => p.startsWith('/services/'))
  .map((p) => p.slice('/services/'.length));

const SITE_PATHS = new Set(SITE_PAGES.map((p) => p.path));
export const isCodedSitePath = (path) => SITE_PATHS.has(path);
