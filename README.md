# Treatment Tracker (Orzeyful / NT1)

A private, offline, mobile-first web app for tracking treatment with Orzeyful (oveporexton).

## Privacy
- All data is stored only on the device, in the browser's IndexedDB for this app.
- No accounts, no server-side code, no analytics, no third-party scripts. The page's
  Content Security Policy blocks all network requests from the app (`connect-src 'none'`).
- Data leaves the device only when you tap Download backup, Download CSV, or Save as PDF.
- No personal details are in the code. Name, start date and any personal factors are entered
  on the device and stored only there.

## Files
All files sit in one folder so they can be uploaded to GitHub in one step.
- `index.html`, `app.css`, `*.js`: the app (plain JavaScript modules, no build step)
- `sw.js`, `manifest.webmanifest`, `icon*`: Home Screen install and offline support

## Hosting
Any static HTTPS host works (the folder is served as-is). HTTPS is required for offline
support and Home Screen install on iPhone. After hosting: open the URL in Safari → Share →
Add to Home Screen. Back up regularly from Settings.

## Code map
- `schema.js`: every question and side effect
- `analysis.js`: averages, hours slept, reading entries from the first version
- `forms.js` / `checkins.js`: morning, evening and "before Orzeyful" screens
- `dashboard.js` / `charts.js`: Trends
- `report.js`: one-page doctor summary, spreadsheet export
- `settings.js`: reminders (.ics), backup / restore / delete
