# Branch & Deployment Workflow

- **`main` is production.** Pushing or merging to `main` triggers an automatic deploy to Railway (`https://swarmamirkudo-production.up.railway.app`).
- **Never commit directly to `main`.** Always work on `dev` (or a new feature branch off `dev`).
- **Before merging `dev` into `main` to ship:**
  1. Run `cd game && npm run typecheck && npm test && npm run build`.
  2. Check `https://swarmamirkudo-production.up.railway.app/healthz` and confirm `"players": 0` so active runs are not interrupted.
  3. Merge `dev` into `main` and push `origin main` (Railway will auto-deploy).
