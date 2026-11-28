# GitHub Publication and Deployment

## Publication is not hosting

Publishing this repository makes the source code available.

It does not automatically run FastAPI or create a working public
dashboard.

GitHub Pages serves static frontend assets and cannot execute
the Python backend.

## 1. Prepare the local repository

Before publishing:

1. Complete the testing checklist.
2. Confirm LICENSE names the intended copyright holder.
3. Commit package-lock.json.
4. Confirm .env is ignored.
5. Remove personal paths, secrets, and unnecessary screenshots.
6. Review third-party asset permissions.
7. Verify the current branch builds successfully.

From the project root:

```bash
git init
git branch -M main
git add .
git status
git diff --cached --stat
```

Check ignored files:

```bash
git check-ignore backend/.env
```

If an environment file was previously tracked:

```bash
git rm --cached backend/.env
```

This does not remove secrets from earlier history. Rotate exposed
credentials and address history separately.

After reviewing staged content:

```bash
git commit -m "Prepare PolyMarket Market Data for publication"
```

## 2. Create the GitHub repository

Suggested repository name:

```text
polymarket-market-data
```

Suggested description:

```text
Read-only Polymarket dashboard with live quotes, probabilities,
volumes, order books, and historical graphs.
```

Create an empty repository when pushing an existing local repository.
Do not initialize a separate README or license on GitHub.

Use the remote URL supplied by GitHub:

```text
git remote add origin <your-repository-remote-url>
git push -u origin main
```

Replace the angle-bracket placeholder before executing the command.

## 3. Configure repository settings

Recommended:

- Enable GitHub Actions.
- Enable private vulnerability reporting if available.
- Enable dependency alerts if available.
- Protect the default branch.
- Require successful CI before merging.
- Configure a repository description and relevant topics.

The included CI performs offline checks. It does not certify live API
compatibility or deploy the application.

## 4. Create a release

After completing the release checklist:

```bash
git tag -a v0.1.0 -m "Initial public release"
git push origin v0.1.0
```

Create a GitHub Release from the tag.

Include:

- Features.
- Setup instructions.
- Known limitations.
- Tested environment versions.
- Any API compatibility notes.

Do not claim a released version until a corresponding tag and release
actually exist.

## 5. Current hosting blockers

The current frontend contains localhost endpoints in:

- frontend/src/useLiveMarkets.ts
- frontend/src/TokenDetails.tsx

Public hosting requires these to be changed to configurable public
HTTP and WebSocket endpoints, or relative URLs behind a reverse proxy.

Creating frontend environment variables alone will not change the
current code; the frontend must explicitly read them.

For HTTPS pages, use HTTPS API endpoints and WSS WebSocket endpoints.

## 6. Recommended hosting topology

```text
Browser
   |
 HTTPS/WSS
   |
Reverse proxy
   |-- /             Compiled frontend assets
   |-- /api/         FastAPI HTTP API
   |-- /ws/          FastAPI WebSocket
   |-- /health       Backend readiness
```

A same-origin deployment simplifies frontend routing and CORS.

The proxy must support WebSocket upgrades.

Set FRONTEND_ORIGINS to the exact permitted frontend origins.
The application validates browser WebSocket origins separately.

## 7. Backend execution

From backend/, after activating its environment:

```bash
python -m uvicorn app.dashboard:app --host 0.0.0.0 --port 8000
```

For production:

- Do not use --reload.
- Run under a service manager or hosting platform.
- Use TLS at the proxy/platform.
- Keep port 8000 private when using a reverse proxy.
- Allow time for full catalog startup.
- Monitor startup and upstream failures.
- Add request limits and access controls before public exposure.

Each worker loads its own catalog and maintains its own in-memory
state. Start with one worker unless resource usage has been measured.

No production Docker, service-manager, or reverse-proxy configuration
is supplied in this documentation package.

## 8. Frontend hosting

Build:

```bash
npm ci
npm run build
```

Serve frontend/dist/ using a static web server or suitable hosting
platform.

npm run preview is intended for local preview, not production hosting.

## 9. GitHub Pages

GitHub Pages can host only the frontend.

Before using it:

1. Host the backend separately with HTTPS/WSS support.
2. Implement configurable public frontend API URLs.
3. Configure Vite base for the repository path when using a project site.
4. Configure backend CORS and WebSocket origin allowances.
5. Build and publish frontend/dist/.
6. Verify the deployed site does not request localhost.

Do not enable a Pages deployment of the current frontend and present
it as a working public application.

## 10. Operational considerations

- Many browser sessions create multiple upstream subscriptions.
- Open detail panels generate periodic REST requests.
- History pagination can produce substantial responses.
- Catalog loading consumes startup time and memory.
- Rate limiting and caching should be added for a public service.
- Upstream market-data availability is outside this project's control.
- Respect upstream terms and applicable restrictions.