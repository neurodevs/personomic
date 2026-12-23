import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, Plugin } from 'vite'

export default defineConfig(({ mode }) => {
    const pages = {
        main: pathTo('./index.html'),
        demo: pathTo('./demo.html'),
        site: pathTo('./site.html'),
    }
    const isStandalonePage = mode === 'demo' || mode === 'site'

    return {
        plugins: isStandalonePage
            ? [react(), servePageAsIndex(`${mode}.html`)]
            : [react()],
        resolve: {
            dedupe: packagesSharedWithLinkedLibraries,
            alias: [
                {
                    find: /^module$/,
                    replacement: pathTo('./shims/createRequire.js'),
                },
            ],
        },
        build: {
            outDir: isStandalonePage ? `dist/${mode}` : 'dist',
            rollupOptions: {
                input: isStandalonePage ? { [mode]: pages[mode] } : pages,
            },
        },
    }
})

const packagesSharedWithLinkedLibraries = [
    'react',
    'react-dom',
    '@xyflow/react',
]

function servePageAsIndex(fileName: string): Plugin {
    return {
        name: 'serve-page-as-index',
        enforce: 'post',
        generateBundle(_options, bundle) {
            bundle[fileName].fileName = 'index.html'
        },
    }
}

function pathTo(relativePath: string) {
    return fileURLToPath(new URL(relativePath, import.meta.url))
}
