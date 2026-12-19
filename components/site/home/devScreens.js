import * as THREE from "three";

/* What's on the three screens, painted once onto canvases: Claude Code with
   a sidebar full of cats, a Make scenario, and an Airtable base. */

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const MONO = "ui-monospace, Menlo, monospace";

function screen(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const ui = {
    ctx,
    box(x, y, w, h, color, radius = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
    },
    dot(x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    },
    text(value, x, y, size, color, { weight = 400, font = FONT, align = "left" } = {}) {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(value, x, y);
    },
    /* a macOS style menu bar and window controls */
    chrome(app, menu, bar) {
      ui.box(0, 0, width, 30, "rgba(20,20,22,.92)");
      ui.text(app, 44, 16, 16, "#fff", { weight: 700 });
      ui.text(menu, 44 + app.length * 10 + 24, 16, 15, "#d8d8dc");
      ui.text("10:24", width - 20, 16, 15, "#fff", { align: "right" });
      ui.box(0, 30, width, 34, bar);
      ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => ui.dot(20 + i * 22, 47, 7, c));
    },
    dock() {
      const colors = ["#2f7cf6", "#34c759", "#ff9f0a", "#d97757", "#6d00cc", "#18bfff", "#ff375f", "#1c1c1e"];
      const w = colors.length * 46 + 14;
      ui.box((width - w) / 2, height - 54, w, 48, "rgba(245,245,247,.85)", 14);
      colors.forEach((c, i) => ui.box((width - w) / 2 + 10 + i * 46, height - 48, 36, 36, c, 9));
      claudeMark(ui, (width - w) / 2 + 28 + 3 * 46, height - 30, 13, "#fff");
    },
  };
  draw(ui, width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

function cat({ ctx, dot }, x, y, r, fur) {
  ctx.fillStyle = fur;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * r, y - r * 0.2);
    ctx.lineTo(x + s * r * 0.85, y - r * 1.3);
    ctx.lineTo(x + s * r * 0.15, y - r * 0.85);
    ctx.fill();
  }
  dot(x, y, r, fur);
  for (const s of [-1, 1]) {
    dot(x + s * r * 0.4, y - r * 0.1, r * 0.2, "#c8f55a");
    dot(x + s * r * 0.4, y - r * 0.1, r * 0.08, "#14140f");
  }
  dot(x, y + r * 0.25, r * 0.12, "#f29aa8");
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 1;
  for (const s of [-1, 1]) {
    for (const dy of [0.2, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(x + s * r * 0.25, y + r * (dy + 0.1));
      ctx.lineTo(x + s * r * 1.25, y + r * dy);
      ctx.stroke();
    }
  }
}

/* The Claude mark: a burst of tapered spokes. */
function claudeMark({ ctx }, x, y, r, color = "#d97757") {
  const lengths = [1, 0.82, 0.96, 0.78, 1, 0.86, 0.93, 0.8, 1, 0.84, 0.94];
  ctx.fillStyle = color;
  lengths.forEach((length, i) => {
    const a = (i / lengths.length) * Math.PI * 2 - Math.PI / 2 + 0.12;
    const tip = r * length, w = r * 0.085;
    const cos = Math.cos(a), sin = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(x - sin * w * 0.55, y + cos * w * 0.55);
    ctx.lineTo(x + cos * tip - sin * w, y + sin * tip + cos * w);
    ctx.quadraticCurveTo(x + cos * (tip + w * 1.3), y + sin * (tip + w * 1.3), x + cos * tip + sin * w, y + sin * tip - cos * w);
    ctx.lineTo(x + sin * w * 0.55, y - cos * w * 0.55);
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(x, y, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
}

const claudeCode = (ui, W, H) => {
  const { box, dot, text } = ui;
  box(0, 0, W, H, "#1f1e1d");
  ui.chrome("Claude", "File   Edit   View   Window", "#262624");
  claudeMark(ui, W / 2 - 62, 47, 12);
  text("Claude Code", W / 2 - 40, 47, 15, "#c8c5bd", { weight: 600 });
  box(0, 64, 300, H - 64, "#181817");
  box(14, 76, 272, 34, "#2b2a28", 8);
  text("+  New session", 30, 94, 15, "#eceae4");
  const fur = ["#e8913a", "#8d8a86", "#f1ede6", "#4a4744", "#c9a27a"];
  [
    "Lead scoring agent", "Fix Make webhook", "RAG over docs", "Airtable cleanup", "Voice call tagging",
    "Portfolio 3D desk", "Invoice automation", "Slack digest bot", "Prompt evals", "n8n retry logic",
    "Scrape job boards", "Nap schedule",
  ].forEach((name, i) => {
    const y = 138 + i * 44;
    if (i === 5) box(10, y - 20, 280, 40, "#33312d", 9);
    cat(ui, 36, y + 2, 12, fur[i % fur.length]);
    text(name, 60, y, 15, i === 5 ? "#fff" : "#b9b6ae");
    if (i < 2) dot(272, y, 4, "#d97757");
  });

  const x = 340;
  const you = (y, value, w) => {
    box(W - w - 40, y - 22, w, 44, "#30302e", 12);
    text(value, W - w - 20, y, 17, "#eceae4");
  };
  claudeMark(ui, x + 44, 128, 44);
  text("Claude Code", x + 108, 130, 44, "#f4f1ea", { weight: 700, font: "ui-serif, Georgia, serif" });
  you(212, "make the chair roll, and add more cats", 370);
  claudeMark(ui, x + 9, 272, 11);
  text("On it. Adding casters to the chair and cats to the sidebar.", x + 28, 272, 17, "#eceae4");
  const tool = (y, name, detail, tail) => {
    box(x, y, W - x - 40, 34, "#262624", 8);
    text(name, x + 14, y + 17, 14, "#d97757", { weight: 700, font: MONO });
    text(detail, x + 74, y + 17, 14, "#a8a59d", { font: MONO });
    text(tail, W - 54, y + 17, 14, "#7ccf8a", { font: MONO, align: "right" });
  };
  tool(300, "Read", "components/site/home/devScene.js", "✓");
  tool(340, "Edit", "devScene.js  five-spoke base, casters", "+18 −1");
  tool(380, "Bash", "npm run build", "✓ compiled");
  claudeMark(ui, x + 9, 444, 11);
  text("Done. The chair has wheels and the sidebar has 12 cats.", x + 28, 444, 17, "#eceae4");
  claudeMark(ui, x + 9, 500, 11);
  text("Thinking about naps…", x + 28, 500, 16, "#d97757");
  cat(ui, x + 240, 502, 15, "#e8913a");
  box(x, 552, W - x - 40, 78, "#2b2a28", 14);
  text("Reply to Claude…", x + 18, 576, 16, "#8b887f");
  text("Sonnet 5.5", x + 18, 608, 13, "#a8a59d");
  box(W - 90, 592, 34, 28, "#d97757", 8);
  text("↑", W - 73, 606, 18, "#fff", { align: "center", weight: 700 });
  ui.dock();
};

const makeScenario = (ui, W, H) => {
  const { ctx, box, dot, text } = ui;
  box(0, 0, W, H, "#f5f4fa");
  ui.chrome("Chrome", "File   Edit   View   History", "#e8e7ee");
  box(110, 36, W - 220, 22, "#fff", 11);
  text("eu1.make.com/scenarios/edit", W / 2, 47, 13, "#55535f", { align: "center" });
  box(0, 64, 64, H - 64, "#3b0a6e");
  text("make", 32, 92, 17, "#fff", { weight: 800, align: "center" });
  for (let i = 0; i < 6; i++) box(20, 130 + i * 54, 24, 24, "rgba(255,255,255,.35)", 6);
  text("Lead intake → score → notify", 96, 98, 20, "#1c1630", { weight: 700 });
  for (let gx = 96; gx < W; gx += 28) for (let gy = 130; gy < H - 90; gy += 28) dot(gx, gy, 1.2, "#d6d3e4");

  const modules = {
    hook: [170, 350, "#c73a63", "Webhooks", "Custom webhook"],
    ai: [370, 350, "#10a37f", "OpenAI", "Score the lead"],
    router: [560, 350, "#9aa0aa", "Router", ""],
    air: [770, 200, "#ffbf00", "Airtable", "Create a record"],
    slack: [770, 350, "#4a154b", "Slack", "Send a message"],
    mail: [770, 500, "#ea4335", "Gmail", "Send an email"],
    sheet: [990, 200, "#188038", "Google Sheets", "Add a row"],
  };
  ctx.lineCap = "round";
  ctx.setLineDash([2, 14]);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#b9b2d8";
  [["hook", "ai"], ["ai", "router"], ["router", "air"], ["router", "slack"], ["router", "mail"], ["air", "sheet"]].forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(modules[a][0], modules[a][1]);
    ctx.lineTo(modules[b][0], modules[b][1]);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  Object.values(modules).forEach(([x, y, color, name, action], i) => {
    dot(x, y, 50, "#fff");
    dot(x, y, 42, color);
    text(i === 2 ? "⤨" : name[0], x, y + 2, 38, "#fff", { weight: 800, align: "center" });
    dot(x + 36, y - 36, 14, "#1c1630");
    text(String(i + 1), x + 36, y - 35, 13, "#fff", { weight: 700, align: "center" });
    text(name, x, y + 68, 16, "#1c1630", { weight: 700, align: "center" });
    text(action, x, y + 88, 13, "#6b6880", { align: "center" });
  });
  box(96, H - 118, 190, 46, "#6d00cc", 23);
  text("▶  Run once", 191, H - 95, 17, "#fff", { weight: 700, align: "center" });
  box(300, H - 112, 34, 34, "#28c840", 17);
  text("Scheduling: every 15 minutes", 350, H - 95, 14, "#55535f");
  ui.dock();
};

const airtable = (ui, W, H) => {
  const { box, dot, text } = ui;
  box(0, 0, W, H, "#fff");
  ui.chrome("Chrome", "File   Edit   View", "#e8e7ee");
  box(0, 64, W, 50, "#0f7f4f");
  text("Sales pipeline", 24, 89, 21, "#fff", { weight: 700 });
  text("Data   Automations   Interfaces", W / 2 + 40, 89, 15, "#e4f5ec", { align: "center" });
  box(0, 114, W, 34, "#e9f4ee");
  text("Leads   Companies   Calls", 24, 131, 14, "#14432c", { weight: 600 });
  const columns = [[0, "Name"], [250, "Stage"], [470, "Score"], [610, "Source"], [800, "Owner"]];
  box(0, 148, W, 34, "#f4f5f6");
  columns.forEach(([x, label]) => text(label, x + 50, 165, 14, "#53575e", { weight: 700 }));
  const stages = [["New", "#d4e7ff"], ["Qualified", "#d1f7c4"], ["Demo booked", "#ffeab6"], ["Proposal", "#eddbff"]];
  for (let i = 0; i < 9; i++) {
    const y = 182 + i * 38;
    box(0, y + 37, W, 1, "#e3e5e8");
    text(String(i + 1), 18, y + 19, 13, "#8a8f98");
    box(50, y + 14, 90 + ((i * 47) % 110), 10, "#3f434a", 5);
    const [stage, tint] = stages[(i * 3) % stages.length];
    box(300, y + 8, 118, 22, tint, 11);
    text(stage, 359, y + 20, 13, "#26282c", { align: "center" });
    for (let k = 0; k < 5; k++) dot(528 + k * 15, y + 19, 5, k <= (i * 2) % 5 ? "#ffb400" : "#e3e5e8");
    text(["Webflow form", "Referral", "LinkedIn", "Cold email"][i % 4], 660, y + 19, 14, "#3f434a");
    dot(862, y + 19, 11, ["#6d00cc", "#2f7cf6", "#d97757"][i % 3]);
  }
  ui.dock();
};

export function screenMaterials() {
  return {
    claude: screen(1200, 700, claudeCode),
    make: screen(1200, 700, makeScenario),
    laptop: screen(980, 600, airtable),
  };
}
