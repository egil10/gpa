import { Html, Head, Main, NextScript } from 'next/document';

// Runs before first paint to apply the saved/preferred theme on <html>,
// preventing a flash of the light theme for users who prefer dark.
const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='blackout'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'blackout':'light';}var d=document.documentElement;d.setAttribute('data-theme',t);d.style.colorScheme=t==='blackout'?'dark':'light';}catch(e){}})();`;

export default function Document() {
  // Next.js automatically applies basePath from next.config.js to all paths
  // On Vercel: basePath is NOT set in config, so paths are NOT prefixed
  // On GitHub Pages: basePath is '/gpa' in config, so Next.js auto-prefixes paths
  // Just use the path normally - Next.js will handle basePath automatically
  return (
    <Html lang="no">
      <Head>
        {/* Favicon - Next.js automatically applies basePath from config */}
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* Apply theme before paint to avoid a flash of the wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
