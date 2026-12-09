import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      // Chuyển tiếp /api sang backend để trình duyệt coi như cùng origin (cookie phiên hoạt động).
      proxy: {
        '/api': { target: env.VITE_API_URL || 'http://localhost:5000', changeOrigin: true },
      },
    },
  };
});
