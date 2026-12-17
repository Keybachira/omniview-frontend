# OMNIVIEW Frontend

React + Vite frontend for OMNIVIEW.

## Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the backend on `http://127.0.0.1:8765`.

3. Start the frontend:
   ```bash
   npm run dev
   ```

The Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to the backend.

## Build

```bash
npm run build
```

## Environment

No secrets are stored in this repository. The frontend communicates with the backend through the `/api` proxy in development and the deployed backend URL in production.