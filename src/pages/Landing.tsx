import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { DoorOpen, ExternalLink } from 'lucide-react';

const COLLEGE_INFO = [
  { label: 'Institution', value: 'Prasad V. Potluri Siddhartha Institute of Technology (PVPSIT)' },
  { label: 'Established', value: '1998', mono: true },
  { label: 'Affiliation', value: 'Permanently affiliated to JNTUK Kakinada · Autonomous (AICTE & UGC approved)' },
  { label: 'Sponsoring society', value: 'Siddhartha Academy of General & Technical Education' },
  { label: 'Location', value: 'Kanuru, Vijayawada, NTR District, Andhra Pradesh – 520007' },
];

const CAPABILITIES = [
  {
    title: 'Facility scheduling',
    detail: 'Check live room availability across auditoriums, seminar halls, and labs with automatic time-conflict checks.',
  },
  {
    title: 'Asset registry',
    detail: 'Track computers, projectors, furniture, and lab equipment by location and operational status.',
  },
  {
    title: 'Maintenance queue',
    detail: 'Submit repair tickets by priority, assign departments, and monitor resolution progress.',
  },
];

interface Particle {
  angle: number;
  radiusNorm: number;
  length: number;
  thickness: number;
  speed: number;
  alpha: number;
}

const OrbitalField = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const particles: Particle[] = Array.from({ length: 220 }, (_, i) => {
      const goldenAngle = i * 2.39996323;
      const r = 0.24 + ((i * 37) % 100) / 135;
      return {
        angle: goldenAngle,
        radiusNorm: r,
        length: 4 + (i % 5) * 1.4,
        thickness: 1.4 + (i % 3) * 0.4,
        speed: (0.00018 + (i % 7) * 0.00003) * (i % 2 === 0 ? 1 : -0.6),
        alpha: 0.28 + ((i * 19) % 55) / 100,
      };
    });

    let animationId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeOffset: number) => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height * 0.5;
      const baseScale = Math.min(width * 0.56, height * 0.72);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const a = p.angle + timeOffset * p.speed;
        const rx = baseScale * 1.18 * p.radiusNorm;
        const ry = baseScale * 0.88 * p.radiusNorm;

        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;

        const dxCenter = (x - cx) / Math.max(width * 0.24, 180);
        const dyCenter = (y - cy) / Math.max(height * 0.18, 105);
        const centerDist = Math.sqrt(dxCenter * dxCenter + dyCenter * dyCenter);
        if (centerDist < 0.92) continue;

        const edgeFade = Math.min(1, (centerDist - 0.92) * 1.8);
        const outerFade = Math.max(0, 1 - Math.max(0, p.radiusNorm - 0.72) * 2.2);
        const alpha = p.alpha * edgeFade * outerFade;
        if (alpha <= 0.02) continue;

        const verticalFactor = Math.max(0, Math.min(1, (y - (cy - ry)) / Math.max(ry * 2, 1)));
        const r = Math.round(30 + verticalFactor * 123);
        const g = Math.round(58 + (1 - Math.abs(verticalFactor - 0.45)) * 42 - verticalFactor * 30);
        const b = Math.round(185 - verticalFactor * 145);

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(-p.length / 2, -p.thickness / 2, p.length, p.thickness, p.thickness / 2);
        ctx.fill();
        ctx.restore();
      }
    };

    resize();
    window.addEventListener('resize', resize);

    if (prefersReducedMotion) {
      drawFrame(0);
    } else {
      const start = performance.now();
      const tick = (now: number) => {
        drawFrame((now - start) * 0.4);
        animationId = requestAnimationFrame(tick);
      };
      animationId = requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (animationId) cancelAnimationFrame(animationId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};

const Landing = () => {
  return (
    <div className="min-h-screen w-full bg-white text-[#111827] flex flex-col">
      {/* Top Navigation */}
      <header className="w-full bg-white/95 sticky top-0 z-20 border-b border-[#111827]/[0.06]">
        <div className="max-w-[1400px] w-full mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-[#f5f7fa] border border-[#111827]/[0.08] flex items-center justify-center p-0.5 overflow-hidden shrink-0">
              <img
                src={`${import.meta.env.BASE_URL}college-logo.png`}
                alt="PVPSIT Logo"
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  if (e.currentTarget.nextElementSibling) {
                    (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'block';
                  }
                }}
              />
              <DoorOpen size={16} strokeWidth={1.5} className="text-[#111827]" style={{ display: 'none' }} />
            </div>
            <span className="text-[15px] font-medium text-[#111827] truncate">
              PVPSIT Facility Manager
            </span>
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/signup"
              className="h-9 px-4 rounded-full border border-[#111827]/[0.12] bg-white hover:bg-[#f5f7fa] text-[#111827] text-[13px] font-medium inline-flex items-center justify-center transition-colors duration-150"
            >
              Sign up
            </Link>
            <Link
              to="/login"
              className="h-9 px-4 rounded-full bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium inline-flex items-center justify-center transition-[background-color,transform] duration-150"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Screen Centered Hero */}
      <section className="relative min-h-[calc(100vh-64px)] w-full flex flex-col items-center justify-center px-6 py-16 overflow-hidden bg-white">
        <OrbitalField />

        <div className="relative z-10 max-w-3xl mx-auto text-center flex flex-col items-center">
          <div className="inline-flex items-center gap-2.5 mb-7 px-3 py-1.5 rounded-full bg-white border border-[#111827]/[0.08]">
            <img
              src={`${import.meta.env.BASE_URL}college-logo.png`}
              alt="PVPSIT"
              className="w-5 h-5 object-contain rounded-[4px]"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <span className="text-[14px] font-medium text-[#111827]">PVPSIT Campus Portal</span>
          </div>

          <h1 className="text-[38px] sm:text-[54px] lg:text-[64px] leading-[1.06] tracking-[-0.03em] font-medium text-[#111827]">
            Campus rooms, assets, and repairs in one ledger
          </h1>

          <p className="mt-5 text-[16px] sm:text-[18px] leading-7 text-[#4b5565] max-w-xl">
            Reserve lecture halls and laboratories, monitor departmental equipment, and resolve maintenance requests across PVPSIT.
          </p>
        </div>
      </section>

      {/* College Information & Portal Modules */}
      <section className="w-full bg-[#f5f7fa] border-t border-[#111827]/[0.08] py-16 lg:py-20">
        <div className="max-w-[1280px] w-full mx-auto px-6 lg:px-10 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CAPABILITIES.map((item) => (
              <div key={item.title} className="surface-card rounded-[12px] p-5">
                <h2 className="text-[15px] font-medium text-[#111827]">{item.title}</h2>
                <p className="text-[13px] leading-5 text-[#4b5565] mt-1.5">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="surface-card rounded-[14px] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#111827]/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#eceff4]/55">
              <div>
                <h2 className="text-[16px] font-medium text-[#111827]">College information</h2>
                <p className="text-[13px] text-[#6b7487]">
                  Institutional profile for Prasad V. Potluri Siddhartha Institute of Technology
                </p>
              </div>
              <a
                href="https://www.pvpsiddhartha.ac.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-[8px] bg-white border border-[#111827]/[0.12] hover:bg-[#f5f7fa] text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0"
              >
                <span>pvpsiddhartha.ac.in</span>
                <ExternalLink size={14} strokeWidth={1.5} />
              </a>
            </div>

            <div className="divide-y divide-[#111827]/[0.06] bg-white">
              {COLLEGE_INFO.map((row) => (
                <div
                  key={row.label}
                  className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline text-[13px]"
                >
                  <span className="sm:col-span-3 text-[#6b7487] font-medium">{row.label}</span>
                  <span
                    className={`sm:col-span-9 text-[#111827] ${
                      row.mono ? 'font-mono tabular-nums' : ''
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
              <div className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline text-[13px]">
                <span className="sm:col-span-3 text-[#6b7487] font-medium">Official website</span>
                <span className="sm:col-span-9">
                  <a
                    href="https://www.pvpsiddhartha.ac.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[13px] text-[#111827] hover:underline inline-flex items-center gap-1.5"
                  >
                    https://www.pvpsiddhartha.ac.in/
                    <ExternalLink size={13} strokeWidth={1.5} />
                  </a>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="w-full border-t border-[#111827]/[0.08] bg-white">
        <div className="max-w-[1400px] w-full mx-auto px-6 lg:px-10 py-4 text-[12px] text-[#6b7487] flex flex-wrap items-center justify-between gap-2">
          <span>Prasad V. Potluri Siddhartha Institute of Technology</span>
          <a
            href="https://www.pvpsiddhartha.ac.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono hover:text-[#111827] transition-colors duration-150"
          >
            https://www.pvpsiddhartha.ac.in/
          </a>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
