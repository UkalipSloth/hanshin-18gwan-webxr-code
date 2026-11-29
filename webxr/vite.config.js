import { defineConfig } from 'vite';
import viteCompression from 'vite-plugin-compression2';
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig(async ({ command, mode }) => {

    // `npm run dev:http` → HTTP (PC 브라우저 미리보기용). 기본 `npm run dev` 는 HTTPS (휴대폰 AR 테스트용)
    const useHttps = mode !== "http";

    const { needlePlugins, useGzip, loadConfig } = await import("@needle-tools/engine/plugins/vite/index.js");
    const needleConfig = await loadConfig();

    return {
        base: "./",
        plugins: [
            useHttps ? basicSsl() : null,
            useGzip(needleConfig) ? viteCompression({ ddeleteOriginalAssets: true, algorithms: ['gzip']}) : null,
            needlePlugins(command, needleConfig),
        ],
        server: {
            https: useHttps,
            proxy: !useHttps ? undefined : { // workaround: specifying a proxy skips HTTP2 which is currently problematic in Vite since it causes session memory timeouts.
                'https://localhost:3000': 'https://localhost:3000'
            },
            strictPort: true,
            port: 3000,
        },
        build: {
            outDir: "./dist",
            emptyOutDir: true,
        }
    }
});