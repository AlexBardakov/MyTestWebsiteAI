// pages/sitemap.xml.tsx
import { GetServerSideProps } from 'next';
import prisma from '../lib/prisma';

function buildUrlset(urls: { loc: string; lastmod?: string; changefreq?: string; priority?: number }[]) {
  const items = urls.map(u => `
  <url>
    <loc>${u.loc}</loc>
    ${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}
    ${u.changefreq ? `<changefreq>${u.changefreq}</changefreq>` : ''}
    ${typeof u.priority === 'number' ? `<priority>${u.priority.toFixed(1)}</priority>` : ''}
  </url>`.trim()).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>`;
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const BASE = process.env.SITE_BASE || 'https://fourkings.ru';

  const urls: { loc: string; lastmod?: string; changefreq?: string; priority?: number }[] = [
    { loc: `${BASE}/`, changefreq: 'weekly', priority: 0.8 },
    { loc: `${BASE}/catalog`, changefreq: 'daily', priority: 0.9 },
    { loc: `${BASE}/about`, changefreq: 'yearly', priority: 0.5 },
    { loc: `${BASE}/order-track`, changefreq: 'weekly', priority: 0.5 },
  ];

  // Берём все товары и отбрасываем скрытые
  const products = await prisma.product.findMany({
    select: { id: true, updatedAt: true, isActive: true },
    orderBy: { updatedAt: 'desc' },
    take: 5000,
  });
  const visible = products.filter(p => p.isActive !== false);

  visible.forEach(p => {
    urls.push({
      loc: `${BASE}/product/${p.id}`,
      lastmod: p.updatedAt.toISOString(),
      changefreq: 'weekly',
      priority: 0.6,
    });
  });

  const xml = buildUrlset(urls);
  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.write(xml);
  res.end();

  return { props: {} };
};

// важно: не рендерим общий layout (Header/Footer) для XML
function SiteMap() { return null; }
(SiteMap as any).noLayout = true;

export default SiteMap;
