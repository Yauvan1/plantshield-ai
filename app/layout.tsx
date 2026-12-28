import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PlantShield — Plant care, with a little more insight',
  description: 'Notice plant changes, build a care routine, and keep photo check-ins together.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
