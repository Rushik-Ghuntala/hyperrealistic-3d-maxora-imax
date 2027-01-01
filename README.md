<div align="center">

# MAXORA IMAX

**Sit in your seat before you book it.**

A hyperrealistic 3D cinema that runs in the browser. Walk around the hall, see the screen from any of 360 seats, and get a ticket printed with your own view.

![React](https://img.shields.io/badge/React_19-05070f?logo=react&logoColor=00d2f0)
![Three.js](https://img.shields.io/badge/Three.js-05070f?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-05070f?logo=typescript&logoColor=3178c6)
![GLSL](https://img.shields.io/badge/GLSL_shaders-05070f?logo=webgl&logoColor=ffb03a)
![Vite](https://img.shields.io/badge/Vite_8-05070f?logo=vite&logoColor=a970ff)

<img src="docs/preview.gif" width="760" alt="Dragging around the MAXORA IMAX hall, changing films, then flying down into a seat" />

</div>

## Watch the demo

One minute, with sound: dragging in 3D, every view, all four films, and booking a seat.

<div align="center">

<a href="docs/demo.mp4"><img src="docs/demo.jpg" width="760" alt="Play the one-minute MAXORA IMAX demo video" /></a>

</div>

## Why

A normal seat map is a grid of boxes. It can't tell you that the screen is too close, or that someone's head will be in the way. MAXORA IMAX lets you look before you choose, and measures the view from every seat.

There is no game engine, and there are no 3D model files. The halls, seats and walls are all generated in code.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone git@github.com:Rushik-Ghuntala/hyperrealistic-3d-maxora-imax.git
cd hyperrealistic-3d-maxora-imax
npm install
npm run dev
```

Open the address it prints, usually <http://localhost:5173>.

**Want the tour?** Add `?show` to the address and press **Start the show**. The site drives itself for a minute, then plays a trailer on the big screen.

## A look around

### The light follows the film

Choosing a film repaints the wall panels, the lamps and the top bar.

![The same hall lit gold and blue, green, red and blue, and orange for four different films](docs/lighting.jpg)

### Every seat has a score

Turn on **View quality** to colour the map from weaker to better views, or press **Find best seats** to place a group of 1 to 8 side by side.

![The seat map coloured by view quality, with the two best seats picked and a live preview of their view](docs/seat-map.jpg)

### Try it, then book it

| From your seat | On your ticket |
| :---: | :---: |
| ![The screen seen from seat L11, with its view measurements](docs/seat.jpg) | ![A ticket with a picture of the view from the booked seat and a QR code](docs/ticket.jpg) |

### More ways to look

| Screen to hall | VIP balcony |
| :---: | :---: |
| ![The rows of seats seen from the screen](docs/hall.jpg) | ![The screen seen from the VIP balcony](docs/balcony.jpg) |

## Features

- **Live seat preview.** Point at any seat, in 3D or on the map, and a second camera shows the picture from it.
- **Side-by-side compare.** Look around from two seats at once.
- **Three halls.** A 360-seat IMAX hall with a 24.4 m wide curved 1.43:1 screen, a widescreen hall and a VIP lounge.
- **Trailers on the big screen.** The official trailer plays on the 3D screen, matched to its perspective.
- **Sound from where you sit.** A synthesised score is placed at the screen and heard from wherever the camera is.
- **Tickets to keep.** A PNG with your own view and a QR code of the booking details.
- **Keeps up on slower devices.** It lowers the drawing resolution when frames start to drop, and respects the reduced motion setting.

### Controls

| Do this | To |
| --- | --- |
| Drag | Look around |
| Scroll or pinch | Zoom |
| Click a seat | Select it |
| Double-click a seat, or press `V` on the map | Sit in it |
| Arrow keys | Move to the next free seat |
| `Esc` | Step back out |

## How the view score works

Each seat starts at 100, and each measure scales the score down, so one bad property can sink a seat.

| Measure | How it is found | Best when |
| --- | --- | --- |
| Picture size | Angle between the two edges of the screen, from your eyes | It matches your taste: 72° immersive, 54° balanced, 42° relaxed |
| Looking up | Angle to the top of the picture | 28° or less |
| Off centre | Angle away from the centre line | Close to 0° |
| Heads in the way | 240 rays from your eyes to the screen, tested against the people in the three rows in front | None are blocked |

It's this project's own formula, not an industry rating. The code is in [`src/seatview.ts`](src/seatview.ts), and `npm test` checks it.

## Built with

| Part | Tool |
| --- | --- |
| Interface | React 19, TypeScript, plain CSS |
| 3D hall | Three.js and React Three Fiber, with instanced seats and bloom |
| Film scenes and walls | Custom GLSL shaders |
| Sound | Web Audio API |
| Shared state | Zustand |
| Build and tests | Vite and Vitest |

<details>
<summary><b>Where things are</b></summary>

| File | Holds |
| --- | --- |
| [`src/data.ts`](src/data.ts) | Halls, films, showtimes and prices. Start here to make it yours. |
| [`src/hall.ts`](src/hall.ts) | Seat positions, built from the hall settings |
| [`src/seatview.ts`](src/seatview.ts) | View measures, score, seat finder and sample audience |
| [`src/films.ts`](src/films.ts) | Film shaders and the projector |
| [`src/geometry.ts`](src/geometry.ts), [`src/Scene.tsx`](src/Scene.tsx) | The 3D room, lights and cameras |
| [`src/sound.ts`](src/sound.ts) | Spatial sound |
| [`src/tour.ts`](src/tour.ts) | The one-minute show |
| [`src/store.ts`](src/store.ts) | Shared state and saved tickets |
| [`src/App.tsx`](src/App.tsx), [`src/SeatMap.tsx`](src/SeatMap.tsx), [`src/ticket.ts`](src/ticket.ts) | Interface, seat map and ticket |

</details>

## Make it yours

- **Films, times and prices:** edit [`src/data.ts`](src/data.ts). Each film's `mood` sets its lighting.
- **Your own pictures:** drop them in [`src/pictures`](src/pictures). The note there explains the file names.
- **Title and share text:** edit [`index.html`](index.html). The icons and share picture are in [`public`](public).

## Put it online

1. Copy `.env.example` to `.env` and set `VITE_SITE_URL` to your full address. Link previews need it, and it also creates the canonical link and the sitemap.
2. Run `npm run build`.
3. Upload everything inside `dist/` to any static host.

| Command | Does |
| --- | --- |
| `npm run dev` | Runs the site while you work on it |
| `npm test` | Checks the seat and view maths |
| `npm run build` | Checks types and writes the site to `dist/` |
| `npm run preview` | Serves the finished build |

## Good to know

- **It's a demo.** There is no server and no payment. Showtimes and taken seats are samples, and bookings stay in the visitor's browser.
- **Artwork and trailers load live from YouTube** and aren't stored in this repository. If YouTube is blocked, the screen shows scenes drawn in code instead. Those are the scenes in the pictures above.
- **Not affiliated** with IMAX or any film studio. Film titles, trailers, artwork and the IMAX name belong to their owners, so a public cinema would need their permission.

## Credits

Made by [Rushik Ghuntala](https://github.com/Rushik-Ghuntala) with [Claude Code](https://claude.com/claude-code). Inspired by [NeonVerse](https://github.com/HashanSudeera/NeonVerse) by Hashan Sudeera.
