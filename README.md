# rifcrm-web

RifCRM frontend: React 19, TypeScript, Vite, Material UI, TanStack Query, React Hook Form with Yup, and Axios.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api and /uploads to the API on :4000)
```

Start the API first (see `rifcrm-api/README.md`). With seeded data you can sign in as `admin@demo.local` / `Password123!`.

| Script              | Purpose                        |
|---------------------|--------------------------------|
| `npm run dev`       | Dev server with HMR            |
| `npm run build`     | Type-check and production build |
| `npm test`          | Component and unit tests (Vitest + Testing Library) |

## Structure

```
src/
  api/          axios client (token + refresh interceptors), shared types, TanStack Query hooks
  auth/         AuthContext (session state), route guards, <Can permission="…"> helper
  components/   layout, dialogs, avatars, password field and checklist, toasts
  pages/auth/   login, register, verify email, forgot/reset password, accept invite
  pages/admin/  users, roles & permission matrix, reporting hierarchy, organization, audit log
  utils/        permission matching, validation schemas
```

## Session handling

- The access token lives in memory only. The refresh token is an httpOnly cookie that scripts can't read.
- On page load the app refreshes silently to restore the session.
- On a `401` the Axios interceptor refreshes once and retries the request. Concurrent refreshes share one request.
- Navigation and actions are hidden when the user lacks the permission. The server enforces every check regardless.
