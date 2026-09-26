import type { Request, Response } from 'express';
// @ts-ignore - _app.js is generated during build by esbuild
import app from './_app.js';

export default function handler(req: Request, res: Response) {
  // Ensure req.url has /api prefix for Express router matching on Vercel
  if (req.url && !req.url.startsWith('/api')) {
    req.url = '/api' + (req.url.startsWith('/') ? req.url : '/' + req.url);
  }
  return (app as any)(req, res);
}

export { app };
