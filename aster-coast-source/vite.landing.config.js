import {defineConfig} from 'vite';
export default defineConfig({base:'./',publicDir:'public',build:{target:'es2022',sourcemap:process.env.ASTER_COAST_DEBUG_MAPS==='1',chunkSizeWarningLimit:5000,assetsInlineLimit:0,emptyOutDir:false,rollupOptions:{input:'landing-tutorial.html'}}});
