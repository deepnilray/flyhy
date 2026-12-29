import {defineConfig} from 'vite';
export default defineConfig({base:'./',publicDir:'public',build:{target:'es2022',sourcemap:true,chunkSizeWarningLimit:5000,assetsInlineLimit:0}});
