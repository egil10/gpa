import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { ThemeMode } from '@/types/theme';
import Footer from './Footer';
import BottomSearchBar from './BottomSearchBar';
import ScrollToTop from './ScrollToTop';
import HomeButton from './HomeButton';

interface LayoutProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

export default function Layout({ children, title, description }: LayoutProps) {
  const router = useRouter();
  const isSearchPage = router.pathname === '/sok';
  const isHomePage = router.pathname === '/';
  const siteTitle = title ? `${title} | Karakterfordeling` : 'Karakterfordeling';
  const siteDescription = description || 
    'Utforsk karakterfordelinger for norske universitetsemner. Data fra NSD.';

  // Lazy initializer reads the theme the pre-paint script in _document already
  // applied to <html data-theme>, so React's first commit matches the DOM and
  // doesn't cause a second flash. Falls back to 'light' during SSR.
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document === 'undefined') return 'light';
    const applied = document.documentElement.getAttribute('data-theme');
    return applied === 'blackout' ? 'blackout' : 'light';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedTheme = window.localStorage.getItem('theme');
    if (storedTheme === 'light' || storedTheme === 'blackout') {
      setTheme(storedTheme);
      return;
    }
    if (window.matchMedia?.('(prefers-color-scheme: dark)')?.matches) {
      setTheme('blackout');
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('color-scheme', theme === 'blackout' ? 'dark' : 'light');
    document.body.classList.toggle('theme-blackout', theme === 'blackout');
    document.body.classList.toggle('theme-light', theme === 'light');
    try {
      window.localStorage.setItem('theme', theme);
    } catch (err) {
      console.warn('Unable to store theme preference', err);
    }
  }, [theme]);

  return (
    <>
      <Head>
        <title>{siteTitle}</title>
        <meta name="description" content={siteDescription} />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" />
        <meta name="theme-color" content="#ffffff" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </Head>
      <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-primary)' }}>
        <HomeButton />
        <main className="flex-1 relative z-10 pb-32" style={{ 
          paddingBottom: 'calc(8rem + env(safe-area-inset-bottom))',
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)'
        }}>
          {children}
        </main>
        <Footer theme={theme} onThemeChange={setTheme} />
        {!isSearchPage && !isHomePage && <BottomSearchBar />}
        <ScrollToTop />
      </div>
    </>
  );
}


