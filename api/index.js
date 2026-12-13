import { createApp } from '../server/app.js';

// Vercel serverless entrypoint. vercel.json rewrites every path to this
// function; the Express app serves the frontend, /api/* and /download.
// On Vercel the SQLite DB lives in /tmp (see server/app.js) and therefore
// resets on cold starts — acceptable for the free tier launch.
const { app } = createApp();

export default app;
