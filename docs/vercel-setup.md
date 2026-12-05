# Vercel web setup

1. In Vercel select **Add New → Project** and import the approved private repository.
2. Select **Next.js** and set **Root Directory** to `apps/web`. Enable **Include source files outside the Root Directory in the Build Step**. Select Node.js **22.x**.
3. Keep the install command `cd ../.. && npm ci` and build command `npm run build`, as defined in `apps/web/vercel.json`. The web build runs the generated Monaco and browser runtime asset preparation. Leave the framework output directory at its default.
4. Use [host variables](production-environment.md). In both Production and any accessible Preview deployment set staging mode and the disposable user list, with only staging credentials. Set `NEXT_PUBLIC_WS_URL` to `wss://YOUR-RENDER-SERVICE.onrender.com/documents` and `CODESYNC_SITE_URL` to the staging HTTPS web origin. Redeploy after changing public browser variables.
5. Open `/api/health`, verify the tab icon and public metadata, then test Clerk, access denial for a non-allowlisted account, private artifacts and editor connectivity. Keep authenticated smoke tests outside the default Neon branch.
6. If workspace imports fail, confirm outside source access and correct Node version. If runtime assets are missing, confirm the web package's prebuild ran. If private downloads fail, confirm the server token and private store configuration before troubleshooting user permissions.

Vercel web manages no public realtime listener. Use Render's WSS host. [Vercel monorepos](https://vercel.com/docs/monorepos)
