# Garage 3D by maHd

Interactive 3D Porsche Panamera showroom built with **Three.js**, **Vite**, and **Firebase Realtime Database**, featuring live QR-paired phone key fob controls, custom Nigerian FRSC license plates, 360° interior inspection, and seamless Web Audio V8 playback.

**Live Demo:** [https://garage-3d.web.app](https://garage-3d.web.app)

![Garage 3D Showroom](./public/og-preview.jpg)

## Features

- **Real-Time Phone Key Fob Sync:** Scan the on-screen QR code to pair any phone over Firebase Realtime Database with live presence indicators and schema-validated rules.
- **Interactive 3D Showroom:** Meshopt-compressed 4.3 MB Porsche Panamera inside a procedural collector's garage with animated doors, dynamic headlights/taillights, glowing gauges, and spinning wheels.
- **Custom Finishes:** 7 PBR paint presets (Matte Black, Jet Black Metallic, Chalk, GT Silver, Carmine Red, Gentian Blue, British Racing Green).
- **Nigerian License Plate Builder:** All 36 states + FCT Abuja with slogans, 4 styles (Private, VIP, Gov, Stealth), custom text, and a random FRSC generator mounted on both bumpers.
- **360° Interior Inspection:** Warm cabin lighting with Driver, Console, Passenger, and Back Seat viewpoints.
- **Seamless V8 Audio & Exhaust FX:** Equal-power crossfading Web Audio engine synced to RPM, plus twin-pipe exhaust smoke on idle, rev, and launch.
- **Clean Studio Snapshots:** Export a UI-free watermarked PNG of your spec (`Save Photo` or `P`).

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `U` | Unlock / Lock car |
| `D` | Open / Close doors |
| `L` | Toggle lights |
| `E` | Start / Stop engine |
| `Space` *(hold)* | Rev engine |
| `F` | Launch control |
| `1` – `5` | Camera presets (Hero, Front, Side, Rear, Interior) |
| `Esc` | Exit interior view |
| `P` | Save clean studio photo |

## Local Development

~~~bash
npm install
npm run dev
~~~

Build for production:

~~~bash
npm run build
~~~

## Author

Developed by **Oshun Oluwarotimi Chinedu** (`maHd`).
