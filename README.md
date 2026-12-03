# Sugata Oki — Photo Documentation Collage Studio

A responsive Next.js web application built for both desktop and Android mobile devices to capture or upload photos, crop them cleanly to fit each slot, apply customizable timestamp and department tag watermarks, and export a high-resolution 3-photo documentation collage.

## Features

- **Desktop & Android Friendly**: Responsive layout with touch-friendly cropping (pinch-to-zoom, pan, rotate) and desktop drag-and-drop upload.
- **Direct Camera & File Upload**:
  - Live in-browser camera capture (`getUserMedia`) with front/rear camera switching.
  - Native mobile camera/gallery fallback (`capture="environment"`) for HTTP local network access.
- **Interactive Cropper**: Built with `react-easy-crop`, supporting pan, zoom (`1x–4x`), `90°` rotation, and automatic slot aspect ratio locking with re-crop support.
- **3-Slot Documentation Collage Layout**:
  - **Slot #1 (Top-Left)** & **Slot #2 (Top-Right)** side-by-side in the top row.
  - **Slot #3 (Bottom-Wide)** spanning full width in the bottom row.
  - Adjustable white frame spacing (**Compact / Normal / Wide**) and slot position swapping.
- **Automatic & Editable Watermarks**:
  - Auto-fills current date & time (`D MMMM YYYY at HH.mm.ss`) and default tag (`#Dept. Sistem & Standarisasi`), automatically appending `#Biro Kalibrasi` on the bottom slot.
  - Supports manual editing per slot, saved custom tag presets in `localStorage`, and soft/strong contrast shadow options.
- **High-Resolution Export & Share**: Exports a `2400 × 1560 px` white-bordered collage in **JPG** or **PNG**, plus native Web Share API support on compatible mobile browsers.

## Tech Stack

- [Next.js 16](https://nextjs.org) (App Router, Turbopack)
- [React 19](https://react.dev) & TypeScript
- [Tailwind CSS v4](https://tailwindcss.com)
- [react-easy-crop](https://github.com/ValentinH/react-easy-crop) & [Lucide Icons](https://lucide.dev)

## Getting Started

Install dependencies and run the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser, or access it from an Android device on the same local network using your machine's LAN IP.

### Available Scripts

- `npm run dev` — Start the development server
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
