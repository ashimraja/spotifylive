/** Draws the app icon for iOS and for Android versions without adaptive icons. */
import { writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';

const mobile = new URL('../../mobile/', import.meta.url);

const moon = (scale: number) => `
  <g transform="translate(54 54) scale(${scale}) translate(-54 -54)">
    <circle cx="54" cy="54" r="30" fill="none" stroke="#3A4159" stroke-width="1.2"/>
    <circle cx="54" cy="54" r="25" fill="none" stroke="#3A4159" stroke-width="1.2"/>
    <circle cx="54" cy="54" r="20" fill="#2A3146"/>
    <path fill="#F3D489" d="M54,34 A20,20 0 0 1 54,74 A9,20 0 0 0 54,34 Z"/>
  </g>`;

const shapes = {
  full: `<rect width="108" height="108" fill="#151A29"/>${moon(1.45)}`,
  square: `<rect x="5" y="5" width="98" height="98" rx="20" fill="#151A29"/>${moon(1.3)}`,
  round: `<circle cx="54" cy="54" r="50" fill="#151A29"/>${moon(1.25)}`,
};

async function draw(shape: keyof typeof shapes, size: number, path: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${shapes[shape]}</svg>`;
  await writeFile(new URL(path, mobile), new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
}

for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await draw('square', size, `android/app/src/main/res/mipmap-${density}/ic_launcher.png`);
  await draw('round', size, `android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`);
}
await draw('full', 1024, 'ios/Nocturne/Images.xcassets/AppIcon.appiconset/icon-1024.png');
