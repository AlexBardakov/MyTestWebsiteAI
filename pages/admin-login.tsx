// pages/admin-login.tsx
import type { GetServerSideProps } from 'next';

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const next = encodeURIComponent('/admin');
  return { redirect: { destination: `/login?next=${next}`, permanent: false } };
};

export default function AdminLoginRedirect() {
  return null;
}
