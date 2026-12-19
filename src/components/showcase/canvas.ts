import type { ProjectModel } from "@/domain/project";
const seedPositions: Record<string, number[]> = {
  hublink: [405, 323],
  "hublink.readme": [414, 79],
  "hublink.readme.docs": [478, 36],
  "hublink.app": [213, 163],
  "hublink.app.page": [127, 128],
  "hublink.app.view": [195, 55],
  "hublink.app.node": [291, 108],
  "hublink.app.route": [303, 208],
  "hublink.app.actions": [123, 219],
  "hublink.domain": [595, 162],
  "hublink.domain.registry": [540, 69],
  "hublink.domain.graph": [687, 111],
  "hublink.domain.schema": [719, 203],
  "hublink.domain.types": [541, 235],
  "hublink.db": [645, 417],
  "hublink.db.store": [737, 344],
  "hublink.db.seed": [708, 507],
  "hublink.lib": [391, 541],
  "hublink.lib.github": [455, 616],
  "hublink.lib.session": [306, 596],
  "hublink.lib.network": [284, 501],
  "hublink.lib.present": [481, 502],
  "hublink.canvas": [153, 418],
  "hublink.canvas.network": [57, 356],
  "hublink.canvas.axis": [80, 490],
  "hublink.canvas.form": [198, 555],
  "hublink.read": [252, 289],
  "hublink.write": [531, 361],
  "hublink.pull": [373, 438],
};
function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function mountGraph(root: HTMLElement, model: ProjectModel, chosen: number, displayType: string) {
  const { nodes, edges } = model;
  const home = chosen < 0;
  const names = nodes.map((n) => n.title);
  const modules = [
    0,
    ...edges
      .filter(([a, , t]) => a === 0 && t === "contains")
      .slice(0, 8)
      .map((e) => e[1]),
  ];
  if (modules.length === 1) modules.push(...nodes.slice(1, 7).map((_, i) => i + 1));
  const palette = ["#ae95ff", "#a7b6ff", "#7db8ff", "#67dbd5", "#fbba84", "#da9bff", "#8f96ff"];
  const colors = nodes.map(
    (_, i) => palette[modules.indexOf(i) >= 0 ? modules.indexOf(i) % palette.length : 1 + (i % 6)],
  );
  const coordinates = nodes.map((n, i) => {
    if (!i) return [405, 323];
    if (nodes[0].id === "hublink" && Object.hasOwn(seedPositions, n.id)) return seedPositions[n.id];
    const angle = i * 2.39996;
    const radius = 0.34 + 0.64 * Math.sqrt(i / nodes.length);
    return [405 + Math.cos(angle) * 352 * radius, 330 + Math.sin(angle) * 287 * radius];
  });
  let layout3 = false;
  const button = (id: string) => root.querySelector<HTMLButtonElement>("#" + id)!;
  const canvas = root.querySelector<HTMLCanvasElement>("#network")!,
    ctx = canvas.getContext("2d")!,
    stage = canvas.parentElement!,
    layer = stage.querySelector<HTMLElement>(".labels")!;
  let width: number,
    height: number,
    scale: number,
    offsetX = 0,
    offsetY = 0,
    angle = 0,
    tilt = 0,
    zoom = 1,
    hover = -1,
    frame = 0,
    points: number[][] = [],
    dirty = true;
  let drag: null | {
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
    angle: number;
    tilt: number;
    id: number;
  } = null;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const badges = new Map<number, HTMLButtonElement>();
  const near = new Set([chosen]);
  const activeEdges = edges.filter((e) => home || !displayType || e[2] === displayType);
  activeEdges.forEach(([a, b]) => {
    if (a === chosen) near.add(b);
    if (b === chosen) near.add(a);
  });
  const random = randomStream(41);
  const dust: [number, number, number, number, string][] = [];
  for (let i = 0; i < 5300; i++) {
    const phase = random() * Math.PI * 2,
      r = 110 + random() * 230,
      spread = (random() + random() - 1) * 100;
    const x = Math.cos(phase) * r,
      y = Math.sin(phase) * (r * 0.65) + spread;
    dust.push([
      x * 0.91 + y * 0.41,
      y * 0.91 - x * 0.41,
      random() * 0.9 + 0.25,
      random() * 0.65,
      random() > 0.5 ? "#b49aff" : "#7eabff",
    ]);
  }
  const cloud = document.createElement("canvas");
  cloud.width = 1800;
  cloud.height = 1560;
  const bg = cloud.getContext("2d")!;
  bg.scale(2, 2);
  bg.translate(450, 390);
  for (const [x, y, size, alpha, color] of dust) {
    bg.globalAlpha = alpha;
    bg.fillStyle = color;
    bg.beginPath();
    bg.arc(x, y, size, 0, Math.PI * 2);
    bg.fill();
  }
  bg.globalAlpha = 1;
  for (let i = 0; i < 14; i++) {
    bg.strokeStyle = i % 3 ? "#8981fa24" : "#a695ff3b";
    bg.lineWidth = 0.8;
    bg.beginPath();
    bg.ellipse(0, 0, 309 + random() * 83, 126 + random() * 100, -0.41 + (random() - 0.5) * 0.38, 0, Math.PI * 2);
    bg.stroke();
  }
  const priority = [...new Set([chosen, ...modules, ...near, ...nodes.keys()])].filter((i) => i >= 0);
  for (const id of priority) {
    const b = document.createElement("button");
    b.className = "label";
    b.textContent = names[id];
    b.onclick = () => choose(id);
    b.onpointerenter = () => {
      hover = id;
      dirty = true;
    };
    b.onpointerleave = () => {
      hover = -1;
      dirty = true;
    };
    layer.append(b);
    badges.set(id, b);
  }
  function choose(id: number) {
    location.hash = "explore/" + encodeURIComponent(nodes[id].id);
  }
  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    scale = Math.min(width / 820, height / 703);
    dirty = true;
  }
  function dot(x: number, y: number, r: number, color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function halo(x: number, y: number, r: number, color: string, opacity: string) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color + opacity);
    grad.addColorStop(1, color + "00");
    dot(x, y, r, grad);
  }
  function draw(time: number) {
    const f = scale * zoom,
      cx = width / 2 + offsetX,
      cy = height / 2 + offsetY;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(f, f);
    ctx.globalAlpha = home ? 0.88 : 0.22;
    ctx.drawImage(cloud, -450, -390, 900, 780);
    ctx.restore();
    points = coordinates.map(([x, y], i) => {
      let a = x - 405,
        b = y - 330,
        z = i ? Math.sin(i * 4.87) * 115 : 0;
      if (layout3) {
        const h = a * Math.cos(angle) - z * Math.sin(angle);
        z = z * Math.cos(angle) + a * Math.sin(angle);
        a = h;
        b = b * Math.cos(tilt) - z * Math.sin(tilt);
      }
      return [cx + a * f, cy + b * f];
    });
    const selected = hover >= 0 ? hover : chosen;
    const related = new Set([selected]);
    for (const [a, b] of activeEdges) {
      if (a === selected) related.add(b);
      if (b === selected) related.add(a);
    }
    for (const [a, b, type] of activeEdges) {
      const [x, y] = points[a],
        [u, v] = points[b],
        active = selected === a || selected === b;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.strokeStyle = active
        ? "#d7cbffca"
        : selected < 0
          ? colors[b] + (type === "contains" ? "85" : "4a")
          : "#9890c431";
      ctx.lineWidth = active ? 1.6 : type === "contains" ? 1.1 : 0.85;
      ctx.setLineDash(type === "depends_on" ? [4, 5] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      if (active || (home && type === "contains" && !a)) {
        const t = reduced ? 0.5 : (time / 5800 + 0.07 * b) % 1;
        dot(x + (u - x) * t, y + (v - y) * t, 1.8, "#f2edff");
      }
    }
    for (const [i, [x, y]] of points.entries()) {
      const big = modules.includes(i),
        color = colors[i],
        active = selected === i;
      const r = (i === 0 ? 28 : big ? 12 : 5) * Math.max(0.56, Math.min(1.3, f)) + (active ? 3 : 0);
      if (selected >= 0 && !related.has(i)) ctx.globalAlpha = 0.44;
      halo(x, y, r * 7, color, big ? "32" : "22");
      halo(x, y, r * 3.4, color, "65");
      if (big || active) {
        ctx.strokeStyle = color + "88";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      const gradient = ctx.createRadialGradient(x - r * 0.28, y - r * 0.32, 0, x, y, r);
      gradient.addColorStop(0, "#ffffff");
      gradient.addColorStop(0.48, color);
      gradient.addColorStop(1, color + "8f");
      dot(x, y, r, gradient);
      ctx.globalAlpha = 1;
    }
    const occupied: number[][] = [];
    for (const [i, b] of badges) {
      const [x, y] = points[i],
        big = modules.includes(i),
        hot = i === selected || i === 0;
      let show = big || i === selected || (!home && related.has(i)) || zoom > 1.44;
      const top = y + (i === 0 ? 34 : big ? 16 : 9) * Math.min(1.28, Math.max(0.63, f)) + 4;
      const w = Math.min(145, names[i].length * (width < 600 ? 12 : 15) + 14),
        l = Math.max(w / 2, Math.min(width - w / 2, x));
      if (x < 0 || x > width || top > height - 22 || top < 0) show = false;
      if (show && !hot && occupied.some(([a, b, c]) => Math.abs(top - b) < 23 && Math.abs(l - a) < (w + c) / 2))
        show = false;
      b.hidden = !show;
      if (show) {
        occupied.push([l, top, w]);
        b.style.left = l + "px";
        b.style.top = top + "px";
        b.classList.toggle("hot", hot);
        b.style.color = hot ? "#ffffff" : colors[i];
      }
    }
  }
  let last = 0;
  function animate(t: number) {
    if (dirty || (!reduced && t - last > 45)) {
      draw(t);
      dirty = false;
      last = t;
    }
    frame = requestAnimationFrame(animate);
  }
  function hit(e: PointerEvent) {
    const box = canvas.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top;
    return points.findIndex(([a, b], i) => Math.hypot(x - a, y - b) < (i === 0 ? 26 : 15));
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, offsetX, offsetY, angle, tilt, id: hit(e) };
  };
  canvas.onpointermove = (e) => {
    if (!drag) {
      hover = hit(e);
      canvas.style.cursor = hover < 0 ? "grab" : "pointer";
      dirty = true;
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (layout3) {
      angle = drag.angle + dx * 0.009;
      tilt = drag.tilt + dy * 0.009;
    } else {
      offsetX = drag.offsetX + dx;
      offsetY = drag.offsetY + dy;
    }
    dirty = true;
  };
  canvas.onpointerleave = () => {
    hover = -1;
    dirty = true;
  };
  canvas.onpointerup = (e) => {
    if (drag && drag.id >= 0 && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) choose(drag.id);
    drag = null;
  };
  canvas.onpointercancel = () => (drag = null);
  function changeZoom(delta: number) {
    zoom = Math.max(0.55, Math.min(3, zoom * delta));
    dirty = true;
  }
  canvas.onwheel = (e) => {
    if (!home || e.ctrlKey) {
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }
  };
  button("more").onclick = () => changeZoom(1.25);
  button("less").onclick = () => changeZoom(0.8);
  function reset() {
    offsetX = offsetY = 0;
    zoom = 1;
    angle = layout3 ? 0.5 : 0;
    tilt = layout3 ? 0.3 : 0;
    button("plane").textContent = layout3 ? "2D" : "3D";
    dirty = true;
  }
  button("reset").onclick = reset;
  button("plane").onclick = () => {
    layout3 = !layout3;
    reset();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  reset();
  animate(0);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    layer.replaceChildren();
  };
}
