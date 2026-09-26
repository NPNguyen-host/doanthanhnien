import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import app from './server/app';

const PORT = 3000;

export { app };
export default app;

async function startServer() {
  if (process.env.VERCEL) {
    // Vercel serverless functions handle requests via api/index.ts
    return;
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
