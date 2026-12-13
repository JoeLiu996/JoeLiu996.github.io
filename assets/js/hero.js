// Hero background: a live training plot on a breathing dot lattice.
// Reward climbs across five seeds while entropy falls. Dots under the reward curve
// light up gold, and milestones (and the pointer) send ripples through the lattice.
(() => {
  const hero = document.querySelector(".hero");
  const cv = hero && hero.querySelector(".hero-canvas");
  const ctx = cv && cv.getContext && cv.getContext("2d");
  if (!ctx) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DUR = 13000;
  const MONO = '500 11px "DM Mono", ui-monospace, monospace';
  const MILESTONES = [0.5, 0.7, 0.8];

  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const gold = (a) => `rgba(209,178,108,${cl(a).toFixed(3)})`;
  const hi = (a) => `rgba(232,210,156,${cl(a).toFixed(3)})`;
  const ink = (a) => `rgba(247,247,248,${cl(a).toFixed(3)})`;

  let W = 0, H = 0, small = false, clock = 0;
  const geo = { textRight: 0, linksBottom: 0, nameBottom: 0, pL: 0, pT: 0, pB: 0 }; // measured from the hero's layout
  const ptr = { x: 0, y: 0, on: false };

  const poly = (a, col, w) => {
    if (a.length < 4) return;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  };

  const pulse = (x, y, t, size) => {
    const ph = (t % 1600) / 1600, r = size / 2 + ph * 9;
    ctx.strokeStyle = gold(0.55 * (1 - ph));
    ctx.lineWidth = 1;
    ctx.strokeRect(x - r, y - r, r * 2, r * 2);
  };

  // Plot area: lines up with the page container, with the x-axis below the link buttons.
  // On phones it sits in the band beside the portrait and name, clear of the paragraphs.
  const area = () => {
    if (small) return { L: 16, Rt: W - 16, T0: 16, B: Math.max(120, geo.nameBottom + 4) };
    const left = Math.max(0, (W - 1200) / 2) + 24;
    return { L: left, Rt: Math.min(W - 44, W - left + 56), T0: 36, B: Math.min(H - 34, geo.linksBottom + 26) };
  };

  const plot = {
    ghosts: [],
    rip: [],
    lp: null,

    run(t) {
      const n = 360, S = 5, seeds = [];
      const tau = 60 + Math.random() * 60, top = 0.76 + Math.random() * 0.14;
      const dip = Math.random() < 0.6 ? Math.floor(n * (0.3 + 0.35 * Math.random())) : -99;
      for (let k = 0; k < S; k++) {
        const r = [], tk = tau * (0.8 + 0.4 * Math.random()), tp = top + (Math.random() - 0.5) * 0.08;
        let a = 0;
        for (let i = 0; i < n; i++) {
          a = a * 0.9 + (Math.random() - 0.5) * 0.06;
          let v = tp * (1 - Math.exp(-i / tk)) + 0.04 + a;
          if (i > dip && i < dip + 28) v -= 0.08 * Math.sin(((i - dip) / 28) * Math.PI);
          r.push(cl(v, 0.01, 0.99));
        }
        seeds.push(r);
      }
      const lo = [], up = [], sm = [], ent = [];
      let ema = seeds.reduce((s, r) => s + r[0], 0) / S, en = 0;
      for (let i = 0; i < n; i++) {
        let s = 0, mn = 1, mx = 0;
        for (const r of seeds) { s += r[i]; mn = Math.min(mn, r[i]); mx = Math.max(mx, r[i]); }
        ema = ema * 0.85 + (s / S) * 0.15;
        lo.push(mn); up.push(mx); sm.push(ema);
        en = en * 0.9 + (Math.random() - 0.5) * 0.04;
        ent.push(cl(0.2 + 0.68 * Math.exp(-i / (tau * 1.3)) + en, 0.01, 0.99));
      }
      Object.assign(this, { n, seeds, lo, up, sm, ent, t0: t, done: 0, fade: 0, best: 0, seen: -1, marks: [] });
    },

    draw(t) {
      const { n, seeds, lo, up, sm, ent } = this;
      const { L, Rt, T0, B } = area();
      const X = (i) => L + ((Rt - L) * i) / (n - 1);
      const Y = (v) => B - (B - T0) * v;
      // Eased: quick through the faded text side, slowing as it converges
      const idx = Math.floor((1 - (1 - cl((t - this.t0) / DUR)) ** 1.4) * (n - 1));
      const hx = X(idx), hy = Y(sm[idx]);
      const fo = this.fade ? cl(1 - (t - this.fade) / 900) : 1;

      // Pointer ripples
      if (ptr.on) {
        if (!this.lp || Math.hypot(ptr.x - this.lp.x, ptr.y - this.lp.y) > 70) {
          this.rip.push({ x: ptr.x, y: ptr.y, t0: t, a: 0.8 });
          this.lp = { x: ptr.x, y: ptr.y };
        }
      } else this.lp = null;

      // Best so far and milestones (each one sends a ripple from where it was reached)
      for (let i = this.seen + 1; i <= idx; i++) {
        if (i > 2) this.best = Math.max(this.best, sm[i]);
        for (const v of MILESTONES) {
          if (this.best >= v && !this.marks.some((m) => m.v === v)) {
            this.marks.push({ v, i, t });
            if (idx - i < 4) this.rip.push({ x: X(i), y: Y(sm[i]), t0: t, a: 1 });
          }
        }
      }
      this.seen = idx;
      this.rip = reduce ? [] : this.rip.filter((q) => t - q.t0 < 3000);

      // Dot lattice: breathes everywhere, lights up under the reward curve, carries the ripples
      const sp = 22, ox = (W % sp) / 2 + sp / 2, oy = (H % sp) / 2 + sp / 2;
      for (let x = ox; x < W; x += sp) {
        const fi = ((x - L) / (Rt - L)) * (n - 1), under = idx > 2 && fi >= 0 && fi <= idx;
        let cy = 0;
        if (under) {
          const i = Math.floor(fi);
          cy = Y(sm[i] + (sm[Math.min(i + 1, n - 1)] - sm[i]) * (fi - i));
        }
        for (let y = oy; y < H; y += sp) {
          const wv = 0.5 + 0.5 * Math.sin(x * 0.011 + t * 0.0012) * Math.cos(y * 0.015 - t * 0.0009 + x * 0.003);
          let rp = 0;
          for (const q of this.rip) {
            const age = t - q.t0, d = Math.hypot(x - q.x, y - q.y) - age * 0.22;
            rp += q.a * Math.exp(-(d * d) / 380) * (1 - age / 3000);
          }
          rp = Math.min(rp, 1);
          const lit = under && y >= cy - 6 && y <= B + 2 ? Math.exp(-Math.max(0, y - cy) / 90) * fo : 0;
          if (lit > 0.03 || rp > 0.15) {
            const sz = 1.2 + 2.2 * lit + 1.6 * rp + 0.5 * wv;
            ctx.fillStyle = gold(0.12 + 0.78 * lit * (0.6 + 0.4 * wv) + 0.5 * rp);
            ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
          } else {
            const sz = 0.8 + 1.2 * wv * wv;
            ctx.fillStyle = ink(0.05 + 0.14 * wv * wv);
            ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
          }
        }
      }

      // Axes
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink(0.1);
      ctx.beginPath();
      ctx.moveTo(L, Math.round(B) + 0.5);
      ctx.lineTo(Rt, Math.round(B) + 0.5);
      ctx.stroke();
      ctx.font = MONO;
      ctx.fillStyle = ink(0.3);
      if (!small) {
        ctx.textAlign = "left";
        for (let k = 1; k <= 4; k++) ctx.fillText((k / 4).toFixed(2), Rt + 6, Y(k / 4) + 4);
        ctx.textAlign = "center";
        for (let k = 2; k <= 8; k += 2) ctx.fillText(`${k / 4}k`, L + ((Rt - L) * k) / 8, B + 18);
      }

      // Earlier runs
      for (const g of this.ghosts) {
        const a = [];
        for (let i = 0; i < g.length; i += 2) a.push(X(i), Y(g[i]));
        poly(a, gold(0.1), 1);
      }

      if (idx > 2) {
        ctx.globalAlpha = fo;

        // Spread across seeds, then each seed
        ctx.beginPath();
        for (let i = 0; i <= idx; i++) ctx.lineTo(X(i), Y(up[i]));
        for (let i = idx; i >= 0; i--) ctx.lineTo(X(i), Y(lo[i]));
        ctx.closePath();
        ctx.fillStyle = gold(0.06);
        ctx.fill();
        for (const r of seeds) {
          const a = [];
          for (let i = 0; i <= idx; i++) a.push(X(i), Y(r[i]));
          poly(a, gold(0.13), 0.8);
        }

        // Entropy falls, reward climbs; both brighten toward the present
        const ea = [], ma = [];
        for (let i = 0; i <= idx; i++) { ea.push(X(i), Y(ent[i])); ma.push(X(i), Y(sm[i])); }
        const ge = ctx.createLinearGradient(L, 0, Math.max(L + 1, hx), 0);
        ge.addColorStop(0, ink(0.08));
        ge.addColorStop(1, ink(0.42));
        poly(ea, ge, 1);
        const gl = ctx.createLinearGradient(L, 0, Math.max(L + 1, hx), 0);
        gl.addColorStop(0, gold(0.15));
        gl.addColorStop(0.65, gold(0.65));
        gl.addColorStop(1, hi(1));
        poly(ma, gl, 1.8);

        // Best so far
        const by = Math.round(Y(this.best)) + 0.5;
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = gold(0.22);
        ctx.beginPath();
        ctx.moveTo(L, by);
        ctx.lineTo(Rt, by);
        ctx.stroke();
        ctx.setLineDash([]);

        // Milestone markers
        for (const m of this.marks) {
          const a = reduce ? 1 : cl((t - m.t) / 450);
          ctx.save();
          ctx.translate(X(m.i), Y(sm[m.i]));
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = gold(0.9 * a);
          ctx.fillRect(-3, -3, 6, 6);
          ctx.restore();
        }

        // Glowing head, entropy head, labels
        const gh = ctx.createRadialGradient(hx, hy, 0, hx, hy, 28);
        gh.addColorStop(0, gold(0.42));
        gh.addColorStop(1, "rgba(209,178,108,0)");
        ctx.fillStyle = gh;
        ctx.fillRect(hx - 28, hy - 28, 56, 56);
        ctx.fillStyle = hi(1);
        ctx.fillRect(hx - 3, hy - 3, 6, 6);
        if (!reduce) pulse(hx, hy, t, 6);

        const ey = Y(ent[idx]), above = ent[idx] > sm[idx];
        const flip = hx > L + (Rt - L) * 0.6, lx = flip ? hx - 12 : hx + 12;
        ctx.fillStyle = ink(0.7);
        ctx.fillRect(hx - 2, ey - 2, 4, 4);
        if (!small) {
          // A label that would sit behind the portrait moves to its left edge
          const at = (y) => (flip && geo.pB && y > geo.pT - 4 && y < geo.pB + 14 ? Math.min(lx, geo.pL - 10) : lx);
          const ry = above ? hy + 20 : hy - 12, ty = above ? ey - 12 : ey + 20;
          ctx.textAlign = flip ? "right" : "left";
          ctx.fillStyle = gold(0.75);
          ctx.fillText(`reward ${sm[idx].toFixed(2)}`, at(ry), ry);
          ctx.fillStyle = ink(0.45);
          ctx.fillText(`entropy ${ent[idx].toFixed(2)}`, at(ty), ty);
        }

        ctx.globalAlpha = 1;
      }

      // Finished: hold, fade out, keep it as a ghost, start a new run
      if (idx >= n - 1) {
        if (!this.done) this.done = t;
        else if (!this.fade && t - this.done > 1800) this.fade = t;
        else if (this.fade && t - this.fade > 900) {
          this.ghosts = [...this.ghosts, sm].slice(-3);
          this.run(t);
        }
      }
    },
  };

  // Keep the text quiet: fade the canvas out over the text column (below the name on phones)
  const fade = () => {
    const { L, B } = area();
    let g;
    if (small) {
      const end = Math.min(H, B + 140);
      g = ctx.createLinearGradient(0, 0, 0, end);
      g.addColorStop(0, "rgba(0,0,0,.85)");
      g.addColorStop(cl(B / end), "rgba(0,0,0,.7)");
      g.addColorStop(1, "rgba(0,0,0,.1)");
    } else {
      const x1 = Math.max(L + 200, geo.textRight + 50), mid = cl((x1 - 150 - L) / (x1 - L));
      g = ctx.createLinearGradient(L, 0, x1, 0);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(mid, "rgba(0,0,0,.2)");
      g.addColorStop(1, "#000");
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
  };

  const render = (t) => {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    plot.draw(t);
    fade();
  };

  const size = () => {
    const r = hero.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    small = W < 760;
    let tr = 0;
    for (const el of hero.querySelectorAll(".hero-text > *")) tr = Math.max(tr, el.getBoundingClientRect().right - r.left);
    const links = hero.querySelector(".links"), name = hero.querySelector("h1");
    geo.textRight = tr || W * 0.55;
    geo.linksBottom = links ? links.getBoundingClientRect().bottom - r.top : H * 0.86;
    geo.nameBottom = name ? name.getBoundingClientRect().bottom - r.top : H * 0.3;
    const pr = hero.querySelector(".portrait")?.getBoundingClientRect();
    Object.assign(geo, pr ? { pL: pr.left - r.left, pT: pr.top - r.top, pB: pr.bottom - r.top } : { pL: 0, pT: 0, pB: 0 });
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce || !running) render(clock);
  };

  // Reduced motion: one still frame, three quarters into a run. Otherwise start about a third in.
  plot.run(reduce ? -DUR * 0.63 : -DUR * 0.22);

  let running = false, visible = true, last = 0;
  const loop = (now) => {
    const dt = last ? Math.min(now - last, 50) : 16;
    last = now;
    clock += dt;
    render(clock);
    if (visible && !document.hidden) requestAnimationFrame(loop);
    else { running = false; last = 0; }
  };
  const start = () => {
    if (reduce || running || !visible || document.hidden) return;
    running = true;
    last = 0;
    requestAnimationFrame(loop);
  };

  new ResizeObserver(size).observe(hero);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(hero);
  }
  document.addEventListener("visibilitychange", start);

  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = hero.getBoundingClientRect();
    ptr.x = e.clientX - r.left;
    ptr.y = e.clientY - r.top;
    ptr.on = true;
  });
  hero.addEventListener("pointerleave", () => { ptr.on = false; });

  start();
})();
