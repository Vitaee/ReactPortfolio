import { createElement, type ComponentType } from 'react'
import { renderToString } from 'react-dom/server'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Writes the finished page into index.html at build time, so it can be read without JavaScript
const prerender: Plugin = {
  name: 'prerender',
  apply: 'build',
  async transformIndexHtml(html) {
    const { module } = await runnerImport<{ default: ComponentType }>('./src/App.tsx')
    const page = renderToString(createElement(module.default))
    return html.replace('<div id="root">', (root) => root + page)
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), prerender],
  appType: 'mpa', // one page: any other address is a 404, not a copy of the home page
  server: {
    host: true,
    allowedHosts: ['canilgu.dev', '.canilgu.dev'],
  },
  preview: {
    host: true,
    allowedHosts: ['canilgu.dev', '.canilgu.dev'],
  },
})
