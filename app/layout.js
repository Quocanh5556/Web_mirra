import './globals.css';
import NavBar from './NavBar';

export const metadata = {
  title: 'LearnChinese — Learn Chinese from YouTube Videos',
  description: 'Paste a YouTube link, get Chinese transcription with Pinyin and Vietnamese translation synchronized with video playback.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <div className="bg-grid" />
        <NavBar />
        {children}
      </body>
    </html>
  );
}
