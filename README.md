# MAXORA IMAX

A hyperrealistic 3D cinema booking demo where the view from every seat is measured, previewed and printed on your ticket.

```bash
npm install
npm run dev
```

`npm test` checks the seat and view maths. `npm run build` writes a static site to `dist/` that runs on any host.

## What it does

- **Hover preview.** Point at any seat, in 3D or on the map, and a second camera shows the picture from it.
- **Compare.** Sit in a seat, press Compare, pick another, and look around from both at once.
- **View score.** Each seat is scored from how much of your view the picture fills, how far you look up, how far off centre you are, and how much the people in front cover.
- **Best seats together.** Ranks free neighbouring seats for 1 to 8 people and avoids stranding single seats.
- **IMAX hall.** A 24.4 m wide, 1.43:1 curved screen with 13 steep rows, plus a widescreen hall and a VIP lounge.
- **Four films.** The Odyssey, Avengers: Doomsday, Dune: Part Three and Spider-Man: Brand New Day. The screen shows the artwork of each studio's official trailer, and Play trailer runs the trailer itself on the screen, from the studio's own YouTube channel. Nothing is copied into this project: both load live from YouTube. Where YouTube is blocked, a drawn scene plays instead. To use your own pictures, drop them in `src/pictures` (see the note there).
- **Lighting for each film.** Choosing a film repaints the wall panels, lamps and top bar. Edit `mood` in `src/data.ts` to change the colours.
- **Three room views.** Overview, screen to hall, and VIP balcony, plus the view from any seat.
- **Sound from your seat.** A synthesised score placed at the screen and heard from wherever the camera is.
- **Tickets.** A PNG with the real view from your seat and a QR code of the booking details. Kept in this browser.

Keys: arrows move between seats, V on the map sits in a seat, Esc steps back out.

## Put it online

1. Copy `.env.example` to `.env` and set `VITE_SITE_URL` to your real address. Link previews on WhatsApp, Facebook and X need it, and it also creates the canonical link and `sitemap.xml`.
2. Run `npm run build` and upload everything in `dist/`.

The title, description and share text are in `index.html`. The icons and share picture are in `public/`.

## Where things are

| File | Holds |
| --- | --- |
| `src/data.ts` | Halls, films, showtimes, prices. Start here to make it yours. |
| `src/hall.ts` | Seat positions, built from the hall settings |
| `src/seatview.ts` | View measures, score, seat finder, sample audience |
| `src/films.ts` | Film shaders and the projector |
| `src/geometry.ts`, `src/Scene.tsx` | The 3D room, lights and cameras |
| `src/sound.ts` | Spatial sound |
| `src/App.tsx`, `src/SeatMap.tsx`, `src/ticket.ts` | Interface, map and ticket |

## Before real use

Film titles, trailers, artwork and the IMAX name belong to their owners, so a public cinema needs their permission. Showtimes are samples. There is no server or payment. Taken seats are sample data, and bookings are saved only in the visitor's browser. The score is this project's own formula, not an industry rating.
