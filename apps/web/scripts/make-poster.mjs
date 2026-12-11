/*
 * Draws the install poster of the team (ADR-099) into public/affiches: A4,
 * A5, and two A5 on one A4 sheet to cut, as PDF, with a picture for the page.
 * Fixed files, so that the poster prints the same from any phone or computer.
 * To run again when its text, the logo or the home page changes:
 *
 *   node scripts/make-poster.mjs        (in apps/web, on Windows: Segoe UI)
 *
 * brand/ecran-accueil.jpg is the real home page, without its listings: the
 * poster puts no business forward.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { qrPath } from "../src/lib/qr.ts";

const ADDRESS = "cornergoodtg.com/installer";
const OUT = "public/affiches";
const WIDTH = 794;
const HEIGHT = 1122;

const data = (file, type) =>
  `data:image/${type};base64,${readFileSync(file).toString("base64")}`;
const code = qrPath(`https://${ADDRESS}`);

/** The same drawings as src/components/icon.tsx. */
const ICONS = {
  search: `<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>`,
  pin: `<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>`,
  phone: `<path d="M5 4h3.5l1.8 4.5-2.3 1.4a12 12 0 0 0 6.1 6.1l1.4-2.3 4.5 1.8V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>`,
  route: `<path d="M3 11l18-8-8 18-2-8Z"/>`,
};
const card = (place, icon, title, text) => `
  <div class="card" style="${place}">
    <i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg></i>
    <b>${title}</b><span>${text}</span>
  </div>`;

/** On A5 everything is printed 30% smaller: the small texts are larger. */
const SIZES = {
  A4: { sub: 21, title: 19, text: 15, steps: 18, url: 18, qr: 238, gap: 30 },
  A5: { sub: 25, title: 22, text: 18, steps: 21, url: 20, qr: 256, gap: 18 },
};

const poster = (s) => `<div class="page">
  <img class="logo" src="${data("public/brand/logo.webp", "webp")}" alt="CornerGood">
  <h1>Votre quartier<br><em>dans votre téléphone</em></h1>
  <p class="sub" style="font-size:${s.sub}px">Commerces, artisans et services du Grand Lomé</p>
  <div class="stage">
    <div class="ring"></div><div class="disc"></div>
    <div class="phone"><div class="screen"><img src="${data("brand/ecran-accueil.jpg", "jpeg")}" alt=""></div></div>
  </div>
  <div style="--title:${s.title}px;--text:${s.text}px">
    ${card("left:38px;top:412px", "search", "Cherchez", "Un nom<br>ou un métier")}
    ${card("left:38px;top:606px", "pin", "Trouvez", "Près de vous,<br>sur la carte")}
    ${card("right:38px;top:412px", "phone", "Contactez", "Par appel<br>ou WhatsApp")}
    ${card("right:38px;top:606px", "route", "Allez-y", "Suivez<br>l'itinéraire")}
  </div>
  <div class="panel" style="gap:${s.gap}px">
    <svg width="${s.qr}" height="${s.qr}" viewBox="0 0 ${code.size} ${code.size}" shape-rendering="crispEdges">
      <path d="M0 0h${code.size}v${code.size}h-${code.size}z" fill="#fff"/><path d="${code.path}" fill="#1f1a17"/>
    </svg>
    <div>
      <h2>Scannez et installez,<br>c'est gratuit</h2>
      <ol style="font-size:${s.steps}px">
        <li><b>1</b>Ouvrez l'appareil photo</li>
        <li><b>2</b>Visez le code et touchez le lien</li>
        <li><b>3</b>Suivez les étapes d'installation</li>
      </ol>
      <p class="url" style="font-size:${s.url}px">Ou allez sur <b>${ADDRESS}</b></p>
    </div>
  </div>
</div>`;

const CSS = `
*{box-sizing:border-box;margin:0}
body{display:flex;font-family:"Segoe UI Variable Display","Segoe UI",sans-serif;color:#1f1a17;print-color-adjust:exact}
.page{position:relative;flex:none;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:linear-gradient(180deg,#fffaf5 0%,#fff1e2 62%,#ffe3c8 100%)}
.logo{position:absolute;left:50%;top:38px;width:148px;transform:translateX(-50%)}
h1{position:absolute;top:164px;width:100%;text-align:center;font-size:55px;line-height:1.06;font-weight:800;letter-spacing:-1.4px;color:#542b1c}
h1 em{font-style:normal;color:#c2410c}
.sub{position:absolute;top:291px;width:100%;text-align:center;color:#5c4d45}
.stage{position:absolute;inset:0 0 230px 0;overflow:hidden}
.disc{position:absolute;left:127px;top:392px;width:540px;height:540px;border-radius:50%;background:linear-gradient(160deg,#fb923c,#f97316 45%,#d9480f)}
.ring{position:absolute;left:87px;top:352px;width:620px;height:620px;border-radius:50%;border:2px solid rgb(249 115 22/.22)}
.phone{position:absolute;left:232px;top:352px;width:340px;height:720px;border-radius:52px;background:#1c1310;padding:10px;transform:rotate(-5deg);box-shadow:0 30px 50px rgb(84 43 28/.32),inset 0 0 0 2px #5b463c}
.screen{width:320px;height:700px;border-radius:42px;overflow:hidden;background:#f7f3ef}
.screen img{display:block;width:100%;height:100%}
.card{position:absolute;width:166px;padding:16px 14px 15px;border-radius:22px;background:#fff;box-shadow:0 14px 30px rgb(84 43 28/.16)}
.card i{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:linear-gradient(150deg,#fb923c,#c2410c);color:#fff;margin-bottom:10px}
.card svg{width:26px;height:26px}
.card b{display:block;font-size:var(--title);line-height:1.2;color:#542b1c}
.card span{display:block;margin-top:3px;font-size:var(--text);line-height:1.25;color:#5c4d45}
.panel{position:absolute;left:38px;right:38px;top:812px;height:272px;border-radius:32px;background:#fff;box-shadow:0 -6px 40px rgb(84 43 28/.2);display:flex;align-items:center;padding:0 20px 0 14px}
.panel svg{flex:none}
h2{font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-.6px;color:#542b1c}
ol{list-style:none;padding:0;margin:15px 0;display:grid;gap:8px}
li{display:flex;align-items:center;gap:12px}
li b{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:#c2410c;color:#fff;font-size:15px}
.url{color:#5c4d45}.url b{color:#c2410c}`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: WIDTH, height: HEIGHT },
});
const show = async (...posters) => {
  await page.setContent(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><title>CornerGood : affiche d'installation</title><style>${CSS}</style>${posters.join("")}</html>`,
  );
  await page.evaluate(() => document.fonts.ready);
};
const print = (name, width, height, scale) =>
  page.pdf({
    path: `${OUT}/${name}.pdf`,
    width: `${width}mm`,
    height: `${height}mm`,
    scale,
    printBackground: true,
  });

await show(poster(SIZES.A4));
await print("installer-a4", 210, 297, 1);
await show(poster(SIZES.A5));
await print("installer-a5", 148, 210, 148 / 210);
await page.screenshot({
  path: `${OUT}/installer.jpg`,
  type: "jpeg",
  quality: 85,
});
await show(poster(SIZES.A5), poster(SIZES.A5));
await print("installer-2a5-sur-a4", 297, 210, 148.5 / 210.1);
await browser.close();
