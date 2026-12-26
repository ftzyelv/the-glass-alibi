interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface CrackLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  life: number;
}

export class RainGlassBackdrop {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private drops: RainDrop[] = [];
  private cracks: CrackLine[] = [];
  private flashAlpha = 0;
  private rafId = 0;
  private tint = 'rgba(88, 180, 209, 0.08)';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D context unavailable');
    }
    this.ctx = ctx;
    this.resize();
    this.initDrops();
    window.addEventListener('resize', this.resize);
    this.loop();
  }

  private resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private initDrops(): void {
    this.drops = Array.from({ length: 110 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      len: 14 + Math.random() * 28,
      speed: 3.5 + Math.random() * 5.2,
      alpha: 0.07 + Math.random() * 0.16
    }));
  }

  public setTint(hex: string): void {
    const clean = hex.replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      this.tint = `rgba(${r}, ${g}, ${b}, 0.12)`;
    }
  }

  public triggerShatter(severity: 'major' | 'minor' = 'major'): void {
    const cx = window.innerWidth * (0.45 + Math.random() * 0.1);
    const cy = window.innerHeight * (0.38 + Math.random() * 0.14);
    const spokes = severity === 'major' ? 18 : 7;
    this.flashAlpha = severity === 'major' ? 0.42 : 0.24;

    for (let i = 0; i < spokes; i++) {
      const angle = (Math.PI * 2 * i) / spokes + (Math.random() - 0.5) * 0.28;
      let px = cx;
      let py = cy;
      const segs = severity === 'major' ? 5 : 3;
      for (let s = 0; s < segs; s++) {
        const dist = (severity === 'major' ? 65 : 38) + Math.random() * 85;
        const jitter = angle + (Math.random() - 0.5) * 0.25;
        const nx = px + Math.cos(jitter) * dist;
        const ny = py + Math.sin(jitter) * dist;
        this.cracks.push({
          x1: px,
          y1: py,
          x2: nx,
          y2: ny,
          width: Math.max(0.8, (segs - s) * (severity === 'major' ? 0.7 : 0.55)),
          life: severity === 'major' ? 1 : 0.85
        });
        px = nx;
        py = ny;
      }
    }
  }

  public clearCracks(): void {
    this.cracks = [];
  }

  private loop = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    // Subtle atmospheric vignette wash
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 60, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    grad.addColorStop(0, this.tint);
    grad.addColorStop(1, 'rgba(3, 6, 10, 0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Falling rain streaks
    ctx.lineWidth = 1;
    for (const drop of this.drops) {
      ctx.strokeStyle = `rgba(186, 224, 240, ${drop.alpha})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.14, drop.y + drop.len);
      ctx.stroke();

      drop.y += drop.speed;
      drop.x -= drop.speed * 0.14;
      if (drop.y > h + 40) {
        drop.y = -30;
        drop.x = Math.random() * (w + 120);
      }
    }

    // Persistent glass crack fractures
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const c = this.cracks[i];
      ctx.strokeStyle = `rgba(220, 244, 255, ${Math.min(0.82, c.life * 0.78)})`;
      ctx.lineWidth = c.width;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
      c.life -= 0.0022;
      if (c.life <= 0) {
        this.cracks.splice(i, 1);
      }
    }

    if (this.flashAlpha > 0.005) {
      ctx.fillStyle = `rgba(235, 248, 255, ${this.flashAlpha})`;
      ctx.fillRect(0, 0, w, h);
      this.flashAlpha *= 0.88;
    }

    this.rafId = window.requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }
}
