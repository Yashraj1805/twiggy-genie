import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Genie — Twiggy',
  description: "Twiggy's AI ordering agent, built on the Twiggy MCP server",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
