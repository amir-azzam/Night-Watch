import { startApp } from './app';

const port = Number(process.env.PORT) || 3000;
const profilesPath = process.env.PROFILES_PATH || undefined;
const app = await startApp({ port, dev: process.argv.includes('--dev'), profilesPath });
console.log(`Game running at http://localhost:${app.port}`);

const shutdown = () => {
  app.close();
  process.exit(0);
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
