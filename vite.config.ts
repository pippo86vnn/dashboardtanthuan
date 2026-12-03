import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Cấu hình base cho GitHub Pages:
// - Khi deploy qua GitHub Actions, workflow tự đặt VITE_BASE_PATH="/<ten-repo>/"
// - Khi chạy local hoặc deploy thủ công, mặc định "./" hoạt động tốt cùng HashRouter
const base = process.env.VITE_BASE_PATH || './';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          recharts: ['recharts'],
          icons: ['lucide-react'],
          xlsx: ['xlsx'],
        },
      },
    },
  },
});
