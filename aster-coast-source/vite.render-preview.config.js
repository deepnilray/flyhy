import {defineConfig} from 'vite';
export default defineConfig({base:'./',publicDir:false,build:{target:'es2022',outDir:'dist-render-preview',emptyOutDir:true,chunkSizeWarningLimit:5000,assetsInlineLimit:0,rollupOptions:{input:'render-preview.html'}}});
