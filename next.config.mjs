import { createRequire } from 'module';
const require = createRequire(import.meta.url);

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['sql.js'],
  turbopack: {
    resolveAlias: {
      'sql.js': require.resolve('sql.js'),
    },
  },
};

export default nextConfig;
