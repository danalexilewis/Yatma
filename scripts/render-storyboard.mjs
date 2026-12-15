import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Compose only local PNGs. The annotated sheet never modifies the captured originals. */
export async function renderStoryboard(browser, directory, manifest) {
  if (manifest.version !== 1 || !manifest.steps?.length)
    throw new Error("Expected a v1 storyboard with steps");
  const data = structuredClone(manifest);
  for (const step of data.steps) {
    for (const frame of [step.before, step.after]) {
      if (!/^\d+-(before|after)\.png$/.test(frame.file)) throw new Error("Invalid frame filename");
      frame.src =
        "data:image/png;base64," + (await readFile(join(directory, frame.file))).toString("base64");
    }
  }
  const columns = data.steps.length > 3 ? 2 : 1;
  const page = await browser.newPage({ viewport: { width: columns * 1080 + 48, height: 800 } });
  try {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box}
      body{margin:0;padding:34px;background:#edf1f5;color:#152b37;font:20px Arial,sans-serif}
      header,.legend,.label{display:flex;align-items:center}
      header{justify-content:space-between;gap:26px;margin:4px 4px 28px}
      h1{font-size:38px;letter-spacing:-1.3px;margin:8px 0 0}
      .kicker{font-size:15px;letter-spacing:2px;font-weight:700;color:#456173}
      .legend{gap:26px;white-space:nowrap;font-size:18px;font-weight:600}
      .legend span{display:flex;align-items:center;gap:10px}
      .legend span:before{content:"";width:14px;height:14px;border-radius:50%;border:3px solid #e34b19}
      .legend span+span:before{border-radius:4px;background:#e0fbef;border:3px solid #008266;box-shadow:none}
      main{display:grid;grid-template-columns:repeat(${columns},1fr);gap:20px}
      article{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 312px;gap:16px;padding:20px;background:white;border:1px solid #d5dfe6;border-radius:18px}
      .label{gap:12px;line-height:1.25;font-weight:600;overflow-wrap:anywhere;min-width:0}
      b{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:12px;background:#183748;color:white;font-size:18px}
      .result{color:#006c57}
      .result b{background:#ddf6eb;color:#00785e;font-size:24px}
      .frame{overflow:hidden;position:relative;background:#f5f7fa;border-radius:10px;outline:1px solid #d7dfe4;outline-offset:-1px}
      img,.mark,.point{position:absolute}
      .mark{border:3px solid #008266;border-radius:8px;box-shadow:0 0 0 2px white,0 0 0 4000px #132c3b12}
      .action{border-color:#e34b19}
      .point{width:28px;height:28px;border-radius:50%;border:3px solid #ef5016;box-shadow:0 0 0 2px #fff,0 0 0 5px #ff582922;transform:translate(-50%,-50%)}
    </style>
    <header><div><div class="kicker"></div><h1></h1></div><div class="legend"><span>Click</span><span>Verified result</span></div></header><main></main>`);
    await page.evaluate(async ({ title, steps }) => {
      document.querySelector("h1").textContent = title;
      document.querySelector(".kicker").textContent =
        `YATMA   /   END-TO-END    ·    ${steps.length} STEPS`;
      function element(parent, tag, name, text = "") {
        const node = document.createElement(tag);
        node.className = name;
        node.textContent = text;
        parent.append(node);
        return node;
      }
      function place(node, x, y, width, height) {
        node.style.left = x + "px";
        node.style.top = y + "px";
        if (width) node.style.width = width + "px";
        if (height) node.style.height = height + "px";
      }
      // Fit the target plus context. Clamp each crop to the original viewport.
      function offset(size, extent, center) {
        if (extent < size) return (size - extent) / 2;
        return Math.min(0, Math.max(size - extent, size / 2 - center));
      }
      async function draw(parent, { src, box }, point) {
        const frame = element(parent, "div", "frame");
        const image = element(frame, "img", "");
        image.src = src;
        await image.decode();
        const w = frame.clientWidth,
          h = frame.clientHeight;
        const centerX = box.x + box.width / 2;
        const endControl =
          image.naturalWidth > 760 && centerX > image.naturalWidth * 0.75 && box.width < 100;
        const toolbar = image.naturalWidth > 900 && box.y < 160 && box.width < 220;
        const scale = Math.min(
          endControl ? 0.6 : toolbar ? 0.62 : 1.25,
          (w - 28) / box.width,
          (h - 28) / box.height,
          Math.max(0.85, w / image.naturalWidth),
        );
        const width = image.naturalWidth * scale,
          height = image.naturalHeight * scale;
        const left = offset(w, width, centerX * scale - (endControl ? w / 2 - 42 : 0));
        const top = offset(h, height, (box.y + box.height / 2) * scale);
        place(image, left, top, width, height);
        place(
          element(frame, "div", point ? "mark action" : "mark"),
          left + box.x * scale - 3,
          top + box.y * scale - 3,
          box.width * scale + 6,
          box.height * scale + 6,
        );
        if (point)
          place(element(frame, "div", "point"), left + point.x * scale, top + point.y * scale);
      }
      for (const [index, step] of steps.entries()) {
        const card = element(document.querySelector("main"), "article", "");
        const action = element(card, "div", "label");
        element(action, "b", "", String(index + 1).padStart(2, "0"));
        element(action, "span", "", step.action);
        const result = element(card, "div", "label result");
        element(result, "b", "", "→");
        element(result, "span", "", step.consequence);
        await draw(card, step.before, step.point);
        await draw(card, step.after);
      }
    }, data);
    const path = join(directory, "storyboard.png");
    await page.screenshot({ path, fullPage: true });
    return path;
  } finally {
    await page.close();
  }
}
