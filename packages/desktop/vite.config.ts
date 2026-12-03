import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

const PRUNED_FONT_RE =
  /(DejaVuSansMono|open-sans-|NotoSansMath|NotoMusic|danielbd)/i

const PRUNED_KATEX_LEGACY_FONT_RE = /KaTeX_.*\.(ttf|woff)(?:$|\?|"|')/i

function pruneHeavyAssetsPlugin(): Plugin {
  const STUB_VEGA = '\0stub:vega-embed'
  const STUB_EXPORT_FONTS = '\0stub:embedExportFonts'

  return {
    name: 'mark5-prune-heavy-assets',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'vega-embed' || source === 'vega-lite' || source === 'vega') {
        return STUB_VEGA
      }
      if (/embedExportFonts/i.test(source)) {
        return STUB_EXPORT_FONTS
      }
      return null
    },
    load(id) {
      if (id === STUB_VEGA) {
        return `export default async function vegaEmbed() { return { view: null }; }\nexport const vega = {};\n`
      }
      if (id === STUB_EXPORT_FONTS) {
        return `export function embedExportFonts(css) { return css || ''; }\nexport default embedExportFonts;\n`
      }
      return null
    },
    transform(code, id) {
      if (!id.endsWith('.css')) return null
      let cleaned = code
      let changed = false
      if (PRUNED_FONT_RE.test(cleaned)) {
        // Strip @font-face blocks that reference pruned offline fonts so Vite never emits them
        cleaned = cleaned.replace(/@font-face\s*\{[\s\S]*?\}/g, (block) =>
          PRUNED_FONT_RE.test(block) ? '' : block
        )
        changed = true
      }
      if (/KaTeX_/i.test(cleaned)) {
        // Keep lean .woff2 KaTeX fonts (supported natively by WebView2) and drop legacy .woff/.ttf duplicates
        cleaned = cleaned.replace(
          /,\s*url\([^)]*KaTeX_[^)]*\.(?:woff|ttf)[^)]*\)\s*format\([^)]*\)/gi,
          ''
        )
        changed = true
      }
      return changed ? { code: cleaned, map: null } : null
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (
          /\.(ttf|woff|woff2)$/i.test(fileName) &&
          (PRUNED_FONT_RE.test(fileName) || PRUNED_KATEX_LEGACY_FONT_RE.test(fileName))
        ) {
          delete bundle[fileName]
        }
      }
    }
  }
}

export default defineConfig({
  root: path.resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [pruneHeavyAssetsPlugin(), vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src/renderer/src'),
      '@shared': path.resolve(__dirname, 'src/shared')
    }
  },
  server: {
    port: 1420,
    strictPort: true
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true
  }
})
