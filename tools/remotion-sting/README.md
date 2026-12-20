# Opening sting (Remotion)

Source for `public/intro/sting.mp4`, the 4-second animated opening played after the Play button
(rainbow, world-coloured orbs, bouncing title, bubbles and sparkles). Silent; the game skips it for
reduced motion, `?test=1` and `?nosting`, and a tap skips it.

```bash
cd tools/remotion-sting && npm i
npx remotion studio                       # preview
npx remotion render Sting out/sting.mp4 --codec=h264 --crf=26 --muted --license-key=free-license
cp out/sting.mp4 ../../public/intro/sting.mp4
```

The font (Baloo 2, SIL Open Font Licence) is bundled in `public/` so renders need no network.
In a sandbox that blocks remotion.media, add `--browser-executable=<path to chrome-headless-shell>`.
