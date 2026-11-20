// Kopieert de browserbundel van supabase-js naar public/vendor/, zodat hij
// (lokaal via Express en op Vercel via het CDN) als statisch bestand wordt geserveerd.
// Draait automatisch na "npm install" en als build-stap op Vercel.

const fs = require('node:fs');
const path = require('node:path');

const src = require.resolve('@supabase/supabase-js/dist/umd/supabase.js');
const destDir = path.join(__dirname, '..', 'public', 'vendor');
fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, path.join(destDir, 'supabase.js'));
console.log('supabase.js gekopieerd naar public/vendor/');
