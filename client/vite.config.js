import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// During development the React app runs on http://localhost:5173 and forwards
// API calls, uploaded images and the Socket.io connection to the backend on port 5000.
// Because everything looks like one address to the browser, there are no CORS problems.
const API = 'http://localhost:5000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': API,
      '/uploads': API,
      '/socket.io': { target: API, ws: true },
    },
  },
});
