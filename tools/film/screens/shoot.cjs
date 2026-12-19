/* The three screens, the keys' letters and the speaker holes, as textures.
   PLAYWRIGHT=<path to playwright-core> BROWSER=<Chromium browser> node tools/film/screens/shoot.cjs <folder> */
const { chromium } = require(process.env.PLAYWRIGHT || "playwright-core"), path = require("path"), out = process.argv[2];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.BROWSER, headless: true });
  for (const [name, width, height, scale, rest] of [["agent", 2560, 1440, 2, 18], ["scenario", 2560, 1440, 2, 8.9], ["calls", 1728, 1117, 2.5, 0]]) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await p.goto("file://" + path.join(__dirname, "../../../public/story/screens", name + ".html") + "?t=" + rest);
    await p.screenshot({ path: path.join(out, name + ".png") });
    await p.close();
  }
  const k = await b.newPage({ viewport: { width: 2900, height: 1200 }, deviceScaleFactor: 1.5 });
  await k.goto("file://" + path.join(__dirname, "keys.html"));
  await k.screenshot({ path: path.join(out, "keys.png") });
  await b.close();
})();
