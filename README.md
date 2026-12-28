# PlantShield AI

**Notice more. Care with context.**

PlantShield is a botanical care app for CrackleHacks 2026. It helps people keep plant records, plan care, review photo check-ins, and follow changes over time.

## Features

- Responsive dashboard with plant records, care progress, and a chart of saved photo check-ins. Health scores and trends stay blank until real scores are recorded.
- Garden management: add, edit, and remove plants; set species, location, indoor or outdoor setting, light, and watering notes.
- Care planner with a navigable week, task creation, and completion history.
- Photo scanner with drag and drop, preview, image resizing, file validation, a server-side vision endpoint, and an explicitly labeled sample preview when no AI key is configured.
- Scan results separate visible observations, possible causes, gentle actions, severity estimate, and limitations. Confidence is not invented or displayed.
- Follow-up photos and scan history on plant profiles and the recovery timeline. No recovery scores are fabricated.
- Live city weather from Open-Meteo with a soil-first watering reminder.
- AI care assistant that receives saved garden context and gives cautious guidance.
- Plant passport export as JSON, plus a sustainability page calculated from saved plants, completed tasks, and recorded check-ins.
- Browser-local persistence by default. Optional Supabase magic-link auth and per-user cloud sync with row-level security.

## Run locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Run `npm run typecheck` for a TypeScript check and `npm run build` for the production build.

## 90-second demo path

1. Start at Welcome and open the garden overview. Point out that starter plants have no invented health score.
2. Open Plant scanner, choose a plant photo, and select **Preview sample** to show the labeled offline flow. It does not send the photo to an AI provider.
3. Save the check-in, then open Recovery timeline to show the stored photo and its timestamp.
4. Add or complete a care task, then show the task count update on the dashboard.
5. Open Weather to show live city context and the soil-first reminder. Photo scans use `GROQ_API_KEY`; the care assistant uses `OPENAI_API_KEY`.

## Live services

Copy `.env.example` to `.env.local`.

- **Plant scans:** set server-only `GROQ_API_KEY` from GroqCloud. `GROQ_MODEL` defaults to `qwen/qwen3.8-27b`. Free-plan rate limits apply. The model output is not a diagnosis. If the key is missing, real analysis returns a clear setup message; the sample preview remains labeled and separate.
- **Care assistant:** set server-only `OPENAI_API_KEY`; `OPENAI_MODEL` defaults to `gpt-4.1-mini`.
- **Weather:** no key is required for the Open-Meteo public forecast and geocoding endpoints. The app shows current forecast context and reminds users to check soil and plant conditions before watering.
- **Accounts and cloud sync:** set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run `supabase/schema.sql` in the SQL editor. The app uses Supabase Auth magic links and user-scoped RLS. It syncs plant, scan, task, care-log, and recovery-photo records. Do not put a service-role key in a browser variable; this app does not need one.

Without Supabase credentials, records persist in the current browser's local storage. They do not sync between browsers or devices. The visible starter garden and care tasks are demo data; sample scan results are separately marked and never presented as an analysis.

When the real scan button is used, the selected image is sent from the browser to the PlantShield server route and then to OpenAI for vision analysis. Choosing **Preview sample** does not send the image to an AI provider. Uploaded photos saved to an authenticated Supabase account are stored in the project database as compact image data URLs; create an appropriate retention policy for your deployment.

## Supabase setup

1. Create a Supabase project and configure email magic links in Auth.
2. Run `supabase/schema.sql` once in the SQL editor. This creates the six requested tables and enables row-level security.
3. Add the project URL and anon key to `.env.local` and restart the development server.
4. Add the site URL and redirect URLs in Supabase Auth settings.

## Deployment

Import the repository in Vercel. Add the OpenAI and Supabase environment variables in project settings for the services you want enabled. The app builds with Next.js 16 and the Webpack build target for compatibility with restricted build environments.

## Credits

- [Next.js](https://nextjs.org/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion/), [Recharts](https://recharts.org/), [Lucide](https://lucide.dev/), and [Supabase](https://supabase.com/).
- [Open-Meteo](https://open-meteo.com/) provides weather and geocoding data. Review its attribution and usage terms for your deployment.
- Plant photos use [Unsplash](https://unsplash.com/) image URLs. Review licensing and attribution terms before public release.
- Typography uses DM Sans and DM Serif Display through Google Fonts with system fallbacks.
