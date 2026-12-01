import { site } from '../data/site';
export const GET = ({ site: url }: { site: URL }) => new Response(site.draft
  ? 'User-agent: *\nDisallow: /\n'
  : `User-agent: *\nAllow: /\n\nSitemap: ${new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'sitemap-index.xml', url)}\n`);
