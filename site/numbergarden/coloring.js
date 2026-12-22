/* Number Garden — Coloring book + blank canvas.
   Tap-friendly tools for tablets. Saves on this device only. */
(function (global) {
  "use strict";

  const INK = "#1D3A4B";
  const PAPER = "#FFFFFF";
  const STROKE = 3.2;

  const PALETTE = [
    { n: "red", c: "#E2456B" },
    { n: "orange", c: "#F08A24" },
    { n: "sun", c: "#FFB52E" },
    { n: "yellow", c: "#F2B705" },
    { n: "leaf", c: "#2E9A56" },
    { n: "mint", c: "#6BCB8A" },
    { n: "sky", c: "#5BB8F0" },
    { n: "sea", c: "#2F7FE0" },
    { n: "plum", c: "#8B5BD6" },
    { n: "pink", c: "#FF8AB5" },
    { n: "soil", c: "#9B6B47" },
    { n: "ink", c: "#1D3A4B" },
    { n: "white", c: "#FFFFFF" },
  ];

  function region(id, d, extra) {
    return `<path class="cf" data-id="${id}" d="${d}" fill="${PAPER}" stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"${extra || ""}/>`;
  }
  function oval(id, cx, cy, rx, ry) {
    return `<ellipse class="cf" data-id="${id}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${PAPER}" stroke="${INK}" stroke-width="${STROKE}"/>`;
  }
  function circ(id, cx, cy, r) {
    return `<circle class="cf" data-id="${id}" cx="${cx}" cy="${cy}" r="${r}" fill="${PAPER}" stroke="${INK}" stroke-width="${STROKE}"/>`;
  }
  function poly(id, pts) {
    return `<polygon class="cf" data-id="${id}" points="${pts}" fill="${PAPER}" stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"/>`;
  }
  function rect(id, x, y, w, h, rr) {
    const r = rr ? ` rx="${rr}" ry="${rr}"` : "";
    return `<rect class="cf" data-id="${id}" x="${x}" y="${y}" width="${w}" height="${h}"${r} fill="${PAPER}" stroke="${INK}" stroke-width="${STROKE}"/>`;
  }

  /* Original garden-themed outlines (viewBox 0 0 400 300). */
  const PAGES = [
    {
      id: "shapes",
      name: "Shapes",
      thumb: "◆",
      svg:
        circ("sun", 90, 90, 48) +
        poly("tri", "200,42 250,138 150,138") +
        rect("sq", 280, 52, 86, 86, 10) +
        poly("star", "90,175 102,210 140,210 110,232 122,268 90,246 58,268 70,232 40,210 78,210") +
        oval("oval", 250, 230, 70, 42),
    },
    {
      id: "car",
      name: "Car",
      thumb: "🚗",
      svg:
        region("body", "M48 188 H352 Q368 188 368 172 V148 Q368 132 352 132 H278 L248 88 Q240 78 228 78 H148 Q136 78 128 88 L98 132 H48 Q32 132 32 148 V172 Q32 188 48 188 Z") +
        region("windowL", "M140 96 H188 V128 H118 Z") +
        region("windowR", "M200 96 H236 L256 128 H200 Z") +
        circ("wheelL", 118, 188, 32) +
        circ("hubL", 118, 188, 12) +
        circ("wheelR", 292, 188, 32) +
        circ("hubR", 292, 188, 12) +
        circ("light", 348, 156, 10) +
        rect("door", 188, 132, 8, 56, 2),
    },
    {
      id: "flower",
      name: "Flower",
      thumb: "🌼",
      svg:
        oval("p1", 200, 78, 34, 42) +
        oval("p2", 248, 118, 42, 34) +
        oval("p3", 228, 172, 34, 42) +
        oval("p4", 172, 172, 34, 42) +
        oval("p5", 152, 118, 42, 34) +
        circ("center", 200, 130, 28) +
        region("stem", "M194 156 C190 200 186 236 182 268 H218 C214 236 210 200 206 156 Z") +
        region("leafL", "M186 208 C150 198 128 208 122 228 C148 236 170 230 186 222 Z") +
        region("leafR", "M214 220 C250 210 278 218 284 240 C258 248 232 242 214 234 Z"),
    },
    {
      id: "tree",
      name: "Tree",
      thumb: "🌳",
      svg:
        circ("canopyL", 150, 120, 58) +
        circ("canopyR", 250, 120, 58) +
        circ("canopyTop", 200, 78, 62) +
        circ("canopyMid", 200, 140, 52) +
        region("trunk", "M178 170 Q170 230 162 268 H238 Q230 230 222 170 Z") +
        region("hole", "M188 210 Q200 198 212 210 Q200 222 188 210 Z") +
        region("ground", "M40 268 Q200 248 360 268 L360 286 H40 Z"),
    },
    {
      id: "bee",
      name: "Bee",
      thumb: "🐝",
      svg:
        oval("body", 200, 168, 70, 48) +
        circ("head", 128, 160, 36) +
        circ("eye", 116, 152, 8) +
        region("stripe1", "M170 130 Q200 118 230 130 L230 148 Q200 136 170 148 Z") +
        region("stripe2", "M170 168 Q200 156 230 168 L230 186 Q200 174 170 186 Z") +
        region("stripe3", "M178 204 Q200 194 222 204 L222 220 Q200 212 178 220 Z") +
        oval("wingL", 188, 100, 38, 48) +
        oval("wingR", 236, 96, 42, 50) +
        region("stinger", "M268 168 L302 176 L268 184 Z") +
        `<path d="M108 128 Q96 96 84 88" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipL", 84, 88, 6) +
        `<path d="M132 124 Q140 96 152 86" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipR", 152, 86, 6),
    },
    {
      id: "butterfly",
      name: "Butterfly",
      thumb: "🦋",
      svg:
        region("wingUL", "M190 150 Q120 40 60 90 Q70 160 190 168 Z") +
        region("wingUR", "M210 150 Q280 40 340 90 Q330 160 210 168 Z") +
        region("wingLL", "M190 170 Q100 180 80 240 Q140 250 195 200 Z") +
        region("wingLR", "M210 170 Q300 180 320 240 Q260 250 205 200 Z") +
        oval("spotUL", 120, 110, 18, 22) +
        oval("spotUR", 280, 110, 18, 22) +
        oval("body", 200, 170, 14, 58) +
        circ("head", 200, 112, 16) +
        circ("eyeL", 194, 110, 4) +
        circ("eyeR", 206, 110, 4) +
        `<path d="M192 100 Q176 72 164 66" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipL", 164, 66, 5) +
        `<path d="M208 100 Q224 72 236 66" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipR", 236, 66, 5),
    },
    {
      id: "house",
      name: "House",
      thumb: "🏠",
      svg:
        poly("roof", "200,48 330,130 70,130") +
        rect("wall", 96, 130, 208, 130, 4) +
        rect("door", 174, 176, 52, 84, 4) +
        circ("knob", 214, 220, 6) +
        rect("winL", 116, 154, 42, 42, 4) +
        rect("winR", 242, 154, 42, 42, 4) +
        `<path d="M116 174 H158 M137 154 V196 M242 174 H284 M263 154 V196" fill="none" stroke="${INK}" stroke-width="${STROKE}"/>` +
        rect("chimney", 250, 70, 28, 48, 2) +
        region("path", "M174 260 H226 L250 286 H150 Z") +
        circ("bushL", 78, 250, 28) +
        circ("bushR", 322, 250, 28),
    },
    {
      id: "ladybug",
      name: "Ladybug",
      thumb: "🐞",
      svg:
        oval("shell", 210, 170, 90, 70) +
        `<path d="M210 100 V240" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("head", 118, 170, 40) +
        circ("eye", 104, 160, 9) +
        circ("spot1", 180, 140, 14) +
        circ("spot2", 248, 138, 16) +
        circ("spot3", 176, 198, 12) +
        circ("spot4", 250, 196, 14) +
        circ("spot5", 220, 168, 10) +
        `<path d="M150 220 Q130 250 118 262 M190 232 Q180 258 172 270 M240 232 Q252 258 262 270" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        `<path d="M96 140 Q80 110 70 100" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipL", 70, 100, 6) +
        `<path d="M118 136 Q130 108 142 98" fill="none" stroke="${INK}" stroke-width="${STROKE}" stroke-linecap="round"/>` +
        circ("antTipR", 142, 98, 6),
    },
    {
      id: "garden",
      name: "Garden",
      thumb: "🌻",
      svg:
        region("sky", "M20 20 H380 V160 H20 Z") +
        circ("sun", 320, 70, 36) +
        oval("cloud1", 90, 70, 40, 24) +
        oval("cloud2", 120, 64, 34, 22) +
        region("grass", "M20 160 H380 V280 H20 Z") +
        `<path d="M100 180 V250 M200 170 V250 M300 190 V250" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
        circ("bloom1", 100, 168, 22) +
        circ("center1", 100, 168, 10) +
        circ("bloom2", 200, 156, 26) +
        circ("center2", 200, 156, 11) +
        circ("bloom3", 300, 178, 20) +
        circ("center3", 300, 178, 9) +
        region("leaf1", "M100 210 Q70 200 68 220 Q90 228 100 220 Z") +
        region("leaf2", "M200 200 Q236 188 240 210 Q214 218 200 210 Z"),
    },
  ];

  /* Blank canvas near the front so kids find it without scrolling the picker. */
  PAGES.splice(1, 0, {
    id: "blank",
    name: "Blank",
    thumb: "⬜",
    blank: true,
  });

  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16), 255] : [0, 0, 0, 255];
  }
  function colorMatch(data, i, target, tol) {
    return (
      Math.abs(data[i] - target[0]) <= tol &&
      Math.abs(data[i + 1] - target[1]) <= tol &&
      Math.abs(data[i + 2] - target[2]) <= tol &&
      Math.abs(data[i + 3] - target[3]) <= tol
    );
  }
  function floodFill(ctx, x, y, fillHex, tol) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const sx = Math.max(0, Math.min(w - 1, x | 0));
    const sy = Math.max(0, Math.min(h - 1, y | 0));
    const start = (sy * w + sx) * 4;
    const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];
    const fill = hexToRgb(fillHex);
    if (colorMatch(data, start, fill, 0)) return false;
    const stack = [[sx, sy]];
    const seen = new Uint8Array(w * h);
    let n = 0;
    const max = w * h;
    while (stack.length && n < max) {
      const [cx, cy] = stack.pop();
      const idx = cy * w + cx;
      if (seen[idx]) continue;
      const i = idx * 4;
      if (!colorMatch(data, i, target, tol)) continue;
      seen[idx] = 1;
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = 255;
      n++;
      if (cx > 0) stack.push([cx - 1, cy]);
      if (cx < w - 1) stack.push([cx + 1, cy]);
      if (cy > 0) stack.push([cx, cy - 1]);
      if (cy < h - 1) stack.push([cx, cy + 1]);
    }
    ctx.putImageData(img, 0, 0);
    return n > 0;
  }

  function icon(name) {
    const common = 'viewBox="0 0 32 32" aria-hidden="true"';
    if (name === "crayon")
      return `<svg ${common}><path d="M8 26 22 6l4 4L12 30z" fill="#E2456B"/><path d="M22 6l4 4 2-2-4-4z" fill="#FFB52E"/><path d="M8 26l-2 4 4-2z" fill="#1D3A4B"/></svg>`;
    if (name === "brush")
      return `<svg ${common}><path d="M14 4h4v12l4 8H10l4-8z" fill="#2F7FE0"/><rect x="14" y="2" width="4" height="8" rx="1" fill="#9B6B47"/></svg>`;
    if (name === "bucket")
      return `<svg ${common}><path d="M6 12h20l-2 14H8z" fill="#2E9A56"/><path d="M10 12 V9a6 6 0 0 1 12 0v3" fill="none" stroke="#1D3A4B" stroke-width="2.4"/><circle cx="24" cy="22" r="3" fill="#5BB8F0"/></svg>`;
    if (name === "eraser")
      return `<svg ${common}><path d="M6 18 16 8l8 8-10 10H8z" fill="#FF8AB5"/><path d="M14 26h12v2H12z" fill="#C8DCE8"/></svg>`;
    if (name === "undo")
      return `<svg ${common}><path d="M10 16H6l6-7 6 7h-4c0 5 3 8 8 9-6 0-12-4-12-9z" fill="#1D3A4B"/></svg>`;
    if (name === "clear")
      return `<svg ${common}><path d="M8 10h16v2H8zm2 4h12l-1 12H11z" fill="#E2456B"/><path d="M12 6h8v3h-8z" fill="#1D3A4B"/></svg>`;
    return "";
  }

  function mount(root, opts) {
    opts = opts || {};
    const store = opts.store || {};
    const onChange = opts.onChange || function () {};
    const say = opts.say || function () {};
    const sfx = opts.sfx || { pop: function () {} };

    let pageId = store.lastPage || "shapes";
    let tool = "bucket";
    let color = PALETTE[0].c;
    let fills = {};
    let undoStack = [];
    const MAX_UNDO = 16;
    let drawing = false;
    let lastPt = null;
    let strokeDirty = false;
    let hasStroke = false;
    let resizeObs = null;

    root.innerHTML = "";
    root.classList.add("ng-color");

    const pick = document.createElement("div");
    pick.className = "ng-color-pick";
    pick.setAttribute("role", "listbox");
    pick.setAttribute("aria-label", "Coloring pages");

    const stageWrap = document.createElement("div");
    stageWrap.className = "ng-color-stagewrap";

    const stage = document.createElement("div");
    stage.className = "ng-color-stage";
    stageWrap.appendChild(stage);

    const tools = document.createElement("div");
    tools.className = "ng-color-tools";
    tools.setAttribute("role", "toolbar");
    tools.setAttribute("aria-label", "Art tools");

    const palette = document.createElement("div");
    palette.className = "ng-color-palette";
    palette.setAttribute("role", "listbox");
    palette.setAttribute("aria-label", "Colors");

    const side = document.createElement("div");
    side.className = "ng-color-side";
    side.appendChild(tools);
    side.appendChild(palette);

    const body = document.createElement("div");
    body.className = "ng-color-body";
    body.appendChild(stageWrap);
    body.appendChild(side);

    root.appendChild(pick);
    root.appendChild(body);

    let svgEl = null;
    let paintCanvas = null;
    let paintCtx = null;
    let outlineCanvas = null;

    function page() {
      return PAGES.find((p) => p.id === pageId) || PAGES[0];
    }
    function isBlank() {
      return !!page().blank;
    }
    function pageStore() {
      if (!store.pages) store.pages = {};
      if (!store.pages[pageId]) store.pages[pageId] = { fills: {}, strokes: null };
      return store.pages[pageId];
    }

    function pushUndo(entry) {
      undoStack.push(entry);
      if (undoStack.length > MAX_UNDO) undoStack.shift();
    }
    function snapshotCanvas() {
      if (!paintCanvas) return null;
      try {
        return paintCanvas.toDataURL("image/png");
      } catch (e) {
        return null;
      }
    }
    function restoreCanvas(url, done) {
      if (!paintCtx || !url) {
        if (paintCtx) paintCtx.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
        if (done) done();
        return;
      }
      const img = new Image();
      img.onload = function () {
        paintCtx.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
        paintCtx.drawImage(img, 0, 0, paintCanvas.width, paintCanvas.height);
        if (done) done();
      };
      img.onerror = function () {
        if (done) done();
      };
      img.src = url;
    }

    function persist() {
      const ps = pageStore();
      ps.fills = Object.assign({}, fills);
      if (paintCanvas && hasStroke) {
        try {
          if (isBlank()) {
            /* Flatten onto opaque white so JPEG never turns "see-through" black. */
            const tmp = document.createElement("canvas");
            tmp.width = paintCanvas.width;
            tmp.height = paintCanvas.height;
            const tctx = tmp.getContext("2d");
            tctx.fillStyle = PAPER;
            tctx.fillRect(0, 0, tmp.width, tmp.height);
            tctx.drawImage(paintCanvas, 0, 0);
            ps.strokes = tmp.toDataURL("image/jpeg", 0.85);
          } else {
            /* Book pages need PNG so the freehand layer stays transparent. */
            ps.strokes = paintCanvas.toDataURL("image/png");
          }
        } catch (e) {
          ps.strokes = null;
        }
      } else {
        ps.strokes = null;
      }
      store.lastPage = pageId;
      onChange(store);
    }

    function applyFills() {
      if (!svgEl) return;
      svgEl.querySelectorAll(".cf").forEach((el) => {
        const id = el.getAttribute("data-id");
        el.setAttribute("fill", fills[id] || PAPER);
      });
    }

    function sizeCanvases() {
      if (!paintCanvas) return;
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(120, Math.floor(rect.width));
      const cssH = Math.max(120, Math.floor(rect.height));
      const w = Math.floor(cssW * dpr);
      const h = Math.floor(cssH * dpr);
      /* Skip snapshotting the browser's default empty canvas — restoring that
         PNG wiped the blank page's white fill and made JPEG saves go black. */
      const alreadySized = paintCanvas.dataset.sized === "1";
      const prev = alreadySized ? snapshotCanvas() : null;
      paintCanvas.width = w;
      paintCanvas.height = h;
      paintCanvas.style.width = cssW + "px";
      paintCanvas.style.height = cssH + "px";
      paintCanvas.dataset.sized = "1";
      paintCtx.setTransform(1, 0, 0, 1, 0, 0);
      paintCtx.lineCap = "round";
      paintCtx.lineJoin = "round";
      if (isBlank()) {
        paintCtx.fillStyle = PAPER;
        paintCtx.fillRect(0, 0, w, h);
      } else {
        paintCtx.clearRect(0, 0, w, h);
      }
      if (outlineCanvas) {
        outlineCanvas.width = w;
        outlineCanvas.height = h;
        outlineCanvas.style.width = cssW + "px";
        outlineCanvas.style.height = cssH + "px";
        drawOutlineMask();
      }
      if (prev) restoreCanvas(prev);
    }

    function drawOutlineMask() {
      if (!outlineCanvas || !svgEl) return;
      const ctx = outlineCanvas.getContext("2d");
      const xml = new XMLSerializer().serializeToString(svgEl);
      const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      const img = new Image();
      img.onload = function () {
        ctx.clearRect(0, 0, outlineCanvas.width, outlineCanvas.height);
        ctx.drawImage(img, 0, 0, outlineCanvas.width, outlineCanvas.height);
      };
      img.src = url;
    }

    function renderPage() {
      undoStack = [];
      stage.innerHTML = "";
      svgEl = null;
      paintCanvas = null;
      paintCtx = null;
      outlineCanvas = null;
      fills = Object.assign({}, pageStore().fills || {});
      hasStroke = false;

      if (!isBlank()) {
        const holder = document.createElement("div");
        holder.className = "ng-color-svg";
        holder.innerHTML = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-label="${page().name} coloring page">${page().svg}</svg>`;
        svgEl = holder.querySelector("svg");
        stage.appendChild(holder);

        svgEl.querySelectorAll(".cf").forEach((el) => {
          el.style.cursor = "pointer";
          el.addEventListener("pointerup", (ev) => {
            if (drawing) return;
            const id = el.getAttribute("data-id");
            if (!id) return;
            if (tool === "bucket" || tool === "crayon" || tool === "brush") {
              const prev = fills[id] || PAPER;
              if (prev === color) return;
              pushUndo({ kind: "fill", id, prev, next: color });
              fills[id] = color;
              el.setAttribute("fill", color);
              sfx.pop(Math.floor(Math.random() * 8));
              persist();
            } else if (tool === "eraser") {
              const prev = fills[id] || PAPER;
              if (prev === PAPER) return;
              pushUndo({ kind: "fill", id, prev, next: PAPER });
              delete fills[id];
              el.setAttribute("fill", PAPER);
              sfx.pop(2);
              persist();
            }
          });
        });
        applyFills();
      }

      paintCanvas = document.createElement("canvas");
      paintCanvas.className = "ng-color-paint";
      paintCanvas.setAttribute("aria-label", isBlank() ? "Blank drawing canvas" : "Free draw layer");
      stage.appendChild(paintCanvas);
      paintCtx = paintCanvas.getContext("2d", { willReadFrequently: true });

      wireDraw(paintCanvas);
      syncCanvasEvents();

      let saved = pageStore().strokes;
      /* Older builds saved book-page overlays as JPEG; transparent pixels became
         opaque black and hid the outlines. Drop those bad saves. */
      if (saved && !isBlank() && saved.indexOf("image/jpeg") !== -1) {
        saved = null;
        pageStore().strokes = null;
        onChange(store);
      }
      requestAnimationFrame(() => {
        sizeCanvases();
        if (saved) {
          hasStroke = true;
          restoreCanvas(saved, () => {});
        }
      });
    }

    function canvasPoint(ev) {
      const r = paintCanvas.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * paintCanvas.width;
      const y = ((ev.clientY - r.top) / r.height) * paintCanvas.height;
      return { x, y };
    }
    function brushWidth() {
      const base = tool === "brush" ? 18 : tool === "eraser" ? 28 : 7;
      return base * (paintCanvas.width / 400);
    }
    function strokeStyle() {
      if (tool === "eraser") return isBlank() ? PAPER : "rgba(0,0,0,1)";
      return color;
    }

    function wireDraw(canvas) {
      const onDown = (ev) => {
        if (tool === "bucket") {
          ev.preventDefault();
          const pt = canvasPoint(ev);
          if (!isBlank()) {
            /* Book pages: bucket handled by SVG regions. Ignore canvas hits unless
               the pointer is on transparent paint (freehand only). */
            return;
          }
          const before = hasStroke || isBlank() ? snapshotCanvas() : null;
          const ok = floodFill(paintCtx, pt.x, pt.y, color, 28);
          if (ok) {
            pushUndo({ kind: "canvas", before });
            hasStroke = true;
            sfx.pop(4);
            persist();
          }
          return;
        }
        if (tool !== "crayon" && tool !== "brush" && tool !== "eraser") return;
        ev.preventDefault();
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch (e) {}
        drawing = true;
        strokeDirty = false;
        lastPt = canvasPoint(ev);
        pushUndo({ kind: "canvas", before: snapshotCanvas() });
        paintCtx.save();
        if (tool === "eraser" && !isBlank()) {
          paintCtx.globalCompositeOperation = "destination-out";
        } else {
          paintCtx.globalCompositeOperation = "source-over";
        }
        paintCtx.strokeStyle = strokeStyle();
        paintCtx.fillStyle = strokeStyle();
        paintCtx.lineWidth = brushWidth();
        paintCtx.beginPath();
        paintCtx.arc(lastPt.x, lastPt.y, brushWidth() / 2, 0, Math.PI * 2);
        paintCtx.fill();
        strokeDirty = true;
      };
      const onMove = (ev) => {
        if (!drawing || !lastPt) return;
        ev.preventDefault();
        const pt = canvasPoint(ev);
        paintCtx.beginPath();
        paintCtx.moveTo(lastPt.x, lastPt.y);
        paintCtx.lineTo(pt.x, pt.y);
        paintCtx.stroke();
        lastPt = pt;
        strokeDirty = true;
      };
      const onUp = (ev) => {
        if (!drawing) return;
        drawing = false;
        lastPt = null;
        paintCtx.restore();
        if (!strokeDirty) undoStack.pop();
        else {
          hasStroke = true;
          sfx.pop(1);
          persist();
        }
        strokeDirty = false;
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onUp);
      canvas.style.touchAction = "none";
    }

    function syncCanvasEvents() {
      if (!paintCanvas) return;
      /* Book pages: let bucket taps fall through to SVG regions under the paint layer. */
      const pass = !isBlank() && tool === "bucket";
      paintCanvas.style.pointerEvents = pass ? "none" : "auto";
    }
    function setTool(t) {
      tool = t;
      tools.querySelectorAll(".ng-tool").forEach((b) => {
        b.classList.toggle("on", b.dataset.tool === tool);
      });
      stage.dataset.tool = tool;
      syncCanvasEvents();
    }
    function setColor(c) {
      color = c;
      palette.querySelectorAll(".ng-swatch").forEach((b) => {
        b.classList.toggle("on", b.dataset.color === color);
      });
      if (tool === "eraser") setTool("bucket");
    }

    function undo() {
      const entry = undoStack.pop();
      if (!entry) {
        say("Nothing to undo.");
        return;
      }
      if (entry.kind === "bundle") {
        fills = Object.assign({}, entry.fills || {});
        applyFills();
        hasStroke = !!entry.canvas;
        restoreCanvas(entry.canvas, persist);
        sfx.pop(3);
        return;
      }
      if (entry.kind === "fill" && svgEl) {
        if (entry.prev === PAPER) delete fills[entry.id];
        else fills[entry.id] = entry.prev;
        applyFills();
        persist();
        sfx.pop(3);
        return;
      }
      if (entry.kind === "canvas") {
        hasStroke = !!entry.before;
        restoreCanvas(entry.before, persist);
        sfx.pop(3);
      }
    }

    function clearPage() {
      pushUndo({
        kind: "bundle",
        fills: Object.assign({}, fills),
        canvas: hasStroke ? snapshotCanvas() : null,
      });
      fills = {};
      applyFills();
      hasStroke = false;
      if (paintCtx) {
        if (isBlank()) {
          paintCtx.fillStyle = PAPER;
          paintCtx.fillRect(0, 0, paintCanvas.width, paintCanvas.height);
        } else {
          paintCtx.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
        }
      }
      persist();
      sfx.pop(6);
      say("All clean!");
    }

    /* Build page picker */
    PAGES.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ng-page" + (p.id === pageId ? " on" : "");
      b.setAttribute("role", "option");
      b.setAttribute("aria-label", p.name);
      b.dataset.id = p.id;
      b.innerHTML = `<span class="ng-page-thumb" aria-hidden="true">${p.thumb}</span><span class="ng-page-name">${p.name}</span>`;
      b.addEventListener("click", () => {
        if (pageId === p.id) return;
        persist();
        pageId = p.id;
        pick.querySelectorAll(".ng-page").forEach((x) => x.classList.toggle("on", x.dataset.id === pageId));
        renderPage();
        say(p.blank ? "Blank page. Draw anything!" : `Let's color the ${p.name.toLowerCase()}!`);
      });
      pick.appendChild(b);
    });

    /* Tools */
    [
      ["bucket", "Paint bucket"],
      ["crayon", "Crayon"],
      ["brush", "Brush"],
      ["eraser", "Eraser"],
      ["undo", "Undo"],
      ["clear", "Clear"],
    ].forEach(([t, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ng-tool" + (t === tool ? " on" : "");
      b.dataset.tool = t;
      b.setAttribute("aria-label", label);
      b.innerHTML = icon(t) + `<span>${label}</span>`;
      b.addEventListener("click", () => {
        if (t === "undo") {
          undo();
          return;
        }
        if (t === "clear") {
          clearPage();
          return;
        }
        setTool(t);
      });
      tools.appendChild(b);
    });

    PALETTE.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ng-swatch" + (p.c === color ? " on" : "");
      b.dataset.color = p.c;
      b.setAttribute("aria-label", p.n);
      b.style.background = p.c;
      if (p.c.toLowerCase() === "#ffffff") b.classList.add("light");
      b.addEventListener("click", () => setColor(p.c));
      palette.appendChild(b);
    });

    renderPage();
    say("Pick a picture, or the blank page. Tap a paint bucket color, then tap to fill!");

    const onResize = () => {
      const snap = snapshotCanvas();
      sizeCanvases();
      if (snap) restoreCanvas(snap);
    };
    window.addEventListener("resize", onResize);
    if (typeof ResizeObserver !== "undefined") {
      resizeObs = new ResizeObserver(onResize);
      resizeObs.observe(stageWrap);
    }

    return {
      destroy() {
        window.removeEventListener("resize", onResize);
        if (resizeObs) resizeObs.disconnect();
        persist();
        root.innerHTML = "";
        root.classList.remove("ng-color");
      },
      getStore() {
        return store;
      },
    };
  }

  global.NGColoring = { mount, PAGES, PALETTE };
})(typeof window !== "undefined" ? window : globalThis);
