// lib/withAdmin.ts
import type { GetServerSideProps } from 'next';
import { getAdminPrincipal } from './isAdmin';

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  // Проверяем права по cookie ck (Customer-only)
  const admin = await getAdminPrincipal(ctx.req as any, ctx.res as any);
  if (!admin) {
    const next = encodeURIComponent(ctx.resolvedUrl || '/admin');
    return {
      redirect: { destination: `/login?next=${next}`, permanent: false },
    };
  }
  return { props: {} };
};
