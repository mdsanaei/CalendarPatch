# CalendarPatch

An unofficial Chrome extension (Manifest V3) that makes the Jalali (Solar Hijri, Persian) calendar the main calendar of Google Calendar on the web (`calendar.google.com`), with the lunar Hijri calendar as Iran officially gives it and Gregorian alongside. The full guide is in Persian in [README.md](README.md).

Your events stay in your Google account. The extension reads only dates (from the page address and the day elements), never event content, and sends none of your data anywhere; it needs no account, API key or server. Its only network request is a once-a-day check on GitHub for a newer release, which carries no user data. Its only permission is `storage`, for your settings.

## Features

- **Main calendar switch** «شمسی | قمری | میلادی» in the top bar: the chosen calendar drives the title, the large day numbers, the month boundary and tint, the side calendar and Alt+←/→; the other two are written small beside it.
- **Jalali title and day numbers** in month, week and day views, Persian weekday names, the first day of each Jalali month labelled.
- **Jalali mini calendar** in the side bar, Saturday first, Fridays and holidays in red.
- **Official Iranian holidays** (1405 from the official calendar; later years provisional).
- **Lunar Hijri dates by Iran's official calendar**, not the browser's Umm al-Qura, which was a day off on 7 of 16 lunar holidays in 1405.
- **Event window dates** in all three calendars.
- **Jalali date picker** in the event editor, in place of Google's Gregorian one.
- **Shortcuts:** Alt+←/→ by month, Alt+G «go to a Jalali date» (understands «۱۵ اسفند», «پس‌فردا», «شنبهٔ آینده»…), Alt+N «quick event» in Persian («جلسه با علی ۲۸ آبان ساعت ۱۰ تا ۱۱»), which opens Google's own editor prefilled.

## Install

1. Download this repository (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Reload Google Calendar. In Google Calendar's Settings → View options, set **Start week on** to Saturday and **Alternate calendar** to None.

## If something does not work

Press Alt+Shift+D on the Calendar page. A `calendarpatch-diag-….txt` file is saved to Downloads; every letter and digit of the page is masked, so no event title, time, person or place is in it, only the structure. Open an issue saying which view and feature failed and attach the file.

## Development

`node test/logic.test.js` runs the date tests (every day 1350–1450 round trip, official Nowruz table, holidays, Persian phrases). `python test/serve.py 8792` serves a mock Google Calendar with invented events at `http://127.0.0.1:8792/calendar/`.

## License

[MIT](LICENSE). Not affiliated with Google.
