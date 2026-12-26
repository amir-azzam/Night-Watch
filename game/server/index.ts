import { startApp } from './app';

const port = Number(process.env.PORT) || 3000;
const app = await startApp({ port, dev: process.argv.includes('--dev') });
console.log(`Game running at http://localhost:${app.port}`);
