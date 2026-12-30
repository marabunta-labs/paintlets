# Paintlets

Turn a photo into a picture to paint by numbers, ready to print. No backend and no accounts: photos never leave the browser.

- Any part of a photo, with 4 to 40 colours and ten levels of detail.
- Faces are found and get more detail, also in photos of groups. A brush marks anything else that matters.
- Zones too small for a number are printed already painted, so that small faces are still recognised.
- On one A4, A3 or Letter sheet, or as a poster on several to glue together.
- PDF, PNG and SVG, with the number of each colour and the finished picture as a guide.
- In English, Spanish, French, German and Portuguese.

![Paintlets](public/og-image.png)

## How it works

1. The photo is flattened into calm patches with sharp edges, finer where a face, a mark or the biggest losses are ([`src/lib/smooth.ts`](src/lib/smooth.ts), [`src/lib/face.ts`](src/lib/face.ts)).
2. The colours that tell it best are chosen, none of them so alike that nobody could tell them apart once painted ([`src/lib/palette.ts`](src/lib/palette.ts)).
3. Patches too small or too thin to paint join the neighbour most like them, until a number fits in every one ([`src/lib/zones.ts`](src/lib/zones.ts)).
4. The lines between zones are traced once, shared by both sides, and rounded off ([`src/lib/lines.ts`](src/lib/lines.ts)).
5. The sheet is a list of lines, shapes and numbers in millimetres, from which SVG, PNG and PDF are made ([`src/lib/sheet.ts`](src/lib/sheet.ts), [`src/lib/export.ts`](src/lib/export.ts)).

All of it runs in a worker ([`src/lib/worker.ts`](src/lib/worker.ts)). Faces are found with [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0), served from this same site: the model and its licence are in [`public/models`](public/models).

## Development

```bash
npm install
npm run dev
npm test
```

MIT licence.
