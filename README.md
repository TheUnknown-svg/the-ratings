# The Unknown Ratings

Live public website: https://theunknown-svg.github.io/the-ratings/

A mobile-friendly community food-rating site. Visitors can rate meals, optionally leave an anonymous review, and view live rating meters and weekday overall results.

## Production structure

- `index.html` — public site shell, metadata, and asset loading.
- `styles.css` — responsive public and admin interface styles.
- `app.js` — navigation, voting experience, live meters, notifications, and Admin Studio client.
- Supabase Edge Function `unknown-ratings-api` — server-side validation, voting, summaries, admin actions, and realtime broadcasts.
- Supabase Auth + `admin_users` allow-list — administrator authentication and authorization.
- Cloudflare Turnstile — visitor verification and bot-abuse protection.
- GitHub Pages — hosts the static public frontend.

## Deployment

The root of the default branch is the GitHub Pages publishing source. Changes to `index.html`, `styles.css`, or `app.js` trigger the Pages workflow.

## Important operational notes

- Keep the Supabase service-role key only in Edge Function secrets. Never place it in frontend files.
- The frontend contains only the Supabase publishable key.
- Public database tables use row-level security; application data access is routed through the Edge Function.
- Do not remove vote uniqueness constraints, server-side validation, Turnstile verification, or the administrator allow-list as part of routine UI changes.
- After deployment, verify the live public site and the admin sign-in flow on both mobile and desktop.
