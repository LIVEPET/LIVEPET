import { useId, useMemo } from "react";

// Árvore desenhada em SVG (arte própria do LivePet). O pet fica no tronco, os pais
// nos galhos do meio e os avós no alto: lado do pai à esquerda, da mãe à direita.

/** Lugar de cada folha, em % da largura e da altura do desenho. */
export const LUGARES = {
  avo_pat_m: { x: 15.5, y: 34, w: 30 },
  avo_pat_f: { x: 31, y: 16, w: 30 },
  avo_mat_m: { x: 69, y: 16, w: 30 },
  avo_mat_f: { x: 84.5, y: 34, w: 30 },
  pai: { x: 24, y: 54, w: 37 },
  mae: { x: 76, y: 54, w: 37 },
  pet: { x: 50, y: 82, w: 44 },
};

// Sorteio com semente fixa: a copa sai igual em todo acesso.
const sorteio = (semente) => () => {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Tufos de folhagem: [x, y, raio horizontal, raio vertical, folhas]
const TUFOS = [
  [300, 170, 215, 140, 260],
  [120, 240, 110, 95, 110],
  [480, 240, 110, 95, 110],
  [195, 105, 110, 80, 90],
  [405, 105, 110, 80, 90],
  [150, 370, 105, 70, 80],
  [450, 370, 105, 70, 80],
  [300, 75, 100, 55, 50],
];
const VERDES = ["#14532d", "#166534", "#1c7a41", "#2b9150", "#47a862"];

const gerarFolhagem = () => {
  const r = sorteio(2026);
  const folhas = [];
  for (const [cx, cy, rx, ry, total] of TUFOS) {
    for (let i = 0; i < total; i++) {
      const angulo = r() * Math.PI * 2;
      const raio = Math.sqrt(r());
      const y = cy + Math.sin(angulo) * raio * ry;
      // Folhas do alto recebem mais luz.
      const tom = Math.min(4, Math.max(0, Math.floor(r() * 3 + (y < 150 ? 2 : y < 270 ? 1 : 0))));
      folhas.push({
        x: Math.round(cx + Math.cos(angulo) * raio * rx),
        y: Math.round(y),
        giro: Math.round(r() * 360),
        escala: +(0.75 + r() * 0.75).toFixed(2),
        cor: VERDES[tom],
      });
    }
  }
  return folhas;
};

const GALHOS = [
  // [desenho, espessura]
  ["M300 520 C 296 470, 270 430, 215 405 S 150 390, 144 378", 24],
  ["M300 520 C 304 470, 330 430, 385 405 S 450 390, 456 378", 24],
  ["M215 405 C 170 385, 130 340, 100 250", 14],
  ["M385 405 C 430 385, 470 340, 500 250", 14],
  ["M250 425 C 225 340, 200 250, 188 125", 15],
  ["M350 425 C 375 340, 400 250, 412 125", 15],
  ["M300 480 C 298 380, 305 250, 298 110", 13],
  ["M135 312 C 112 305, 82 315, 62 300", 6],
  ["M465 312 C 488 305, 518 315, 538 300", 6],
  ["M205 265 C 235 235, 245 215, 250 180", 7],
  ["M395 265 C 365 235, 355 215, 350 180", 7],
];

const Desenho = () => {
  const id = useId().replace(/:/g, "");
  const folhagem = useMemo(gerarFolhagem, []);
  return (
    <svg viewBox="0 0 600 700" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-casca`} x1="0" x2="1">
          <stop offset="0" stopColor="#4a2f1b" />
          <stop offset="0.45" stopColor="#8a5c35" />
          <stop offset="1" stopColor="#4f321d" />
        </linearGradient>
        <path id={`${id}-folha`} d="M-13 0 C -7 -9, 6 -9, 14 0 C 6 9, -7 9, -13 0 Z" />
      </defs>

      {/* chão */}
      <ellipse cx="300" cy="662" rx="262" ry="30" className="fill-[#cfe8c4] dark:fill-[#17301f]" />
      <ellipse cx="300" cy="658" rx="170" ry="17" className="fill-[#b5dca6] dark:fill-[#1f3d28]" />

      {folhagem.slice(0, 560).map((f, i) => (
        <use key={i} href={`#${id}-folha`} fill={f.cor} transform={`translate(${f.x} ${f.y}) rotate(${f.giro}) scale(${f.escala})`} />
      ))}

      <g fill="none" strokeLinecap="round">
        {GALHOS.map(([d, espessura]) => (
          <g key={d}>
            <path d={d} stroke="#57371f" strokeWidth={espessura} />
            <path d={d} stroke="#8a5c35" strokeWidth={espessura * 0.4} />
          </g>
        ))}
      </g>

      {/* tronco e raízes */}
      <path
        d="M205 668 C 245 655, 262 640, 268 600 C 274 560, 274 520, 262 480 C 280 500, 290 500, 300 470 C 310 500, 320 500, 338 480 C 326 520, 326 560, 332 600 C 338 640, 355 655, 395 668 C 362 664, 345 666, 330 674 C 322 662, 310 660, 302 674 C 290 660, 280 662, 270 674 C 255 664, 238 664, 205 668 Z"
        fill={`url(#${id}-casca)`}
      />
      <g fill="none" stroke="#3b2415" strokeWidth="2.5" strokeLinecap="round" opacity="0.65">
        <path d="M284 648 C 290 610, 284 570, 288 530" />
        <path d="M306 655 C 302 625, 312 598, 308 560" />
        <path d="M320 640 C 316 600, 318 565, 322 530" />
        <path d="M278 612 C 280 590, 276 572, 279 552" />
        <ellipse cx="297" cy="520" rx="6" ry="10" />
      </g>

      {/* folhas soltas na frente, para dar profundidade */}
      {folhagem.slice(560).concat(folhagem.filter((_, i) => i % 11 === 0)).map((f, i) => (
        <use key={i} href={`#${id}-folha`} fill={f.cor} opacity="0.95" transform={`translate(${f.x} ${f.y}) rotate(${f.giro + 40}) scale(${f.escala * 0.9})`} />
      ))}
    </svg>
  );
};

/** Posiciona um item (folha ou o pet) sobre o desenho. */
export const NaArvore = ({ lugar, children }) => {
  const { x, y, w } = LUGARES[lugar];
  return (
    <li className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}>
      {children}
    </li>
  );
};

const TONS = {
  pai: "fill-[#e9f7df] stroke-[#3f8f4f]",
  mae: "fill-[#fff3d6] stroke-[#c58a1d]",
  vazio: "fill-white/85 stroke-[#3f8f4f] [stroke-dasharray:6_4]",
};

/** Uma folha grande com o nome e o parentesco. Com `onClick`, vira botão. */
export const Folha = ({ tom = "pai", onClick, rotulo, children }) => {
  const Marca = onClick ? "button" : "div";
  return (
    <Marca
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-label={rotulo}
      className="group relative flex min-h-[62px] w-full flex-col items-center justify-center px-1.5 py-2 text-center text-[#14261d] outline-none drop-shadow-md sm:min-h-[76px]"
    >
      <svg
        viewBox="0 0 100 60"
        preserveAspectRatio="none"
        className="absolute inset-0 -z-10 h-full w-full overflow-visible transition-transform group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transform-none"
        aria-hidden="true"
      >
        <path
          d="M1 59 C -1 18, 24 0, 99 1 C 101 42, 76 60, 1 59 Z"
          className={`${TONS[tom]} [stroke-width:2] group-focus-visible:[stroke-width:5]`}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {children}
    </Marca>
  );
};

export const Parentesco = ({ children }) => (
  <span className="text-[9px] font-extrabold uppercase leading-tight tracking-wide text-[#3d5347] sm:text-[11px]">
    {children}
  </span>
);

export const Nome = ({ children, grande }) => (
  <span className={`max-w-full break-words font-display font-extrabold leading-tight ${grande ? "text-base sm:text-xl" : "text-[13px] sm:text-base"}`}>
    {children}
  </span>
);

/** O tronco: onde fica o pet da árvore. */
export const PlacaDoPet = ({ foto, nome, detalhe }) => (
  <div className="flex flex-col items-center text-center">
    {foto}
    <div className="mt-1 max-w-full rounded-xl border-2 border-[#7a5230] bg-[#fff8ea] px-3 py-1 text-[#14261d] shadow-lg">
      <p className="break-words font-display text-base font-black leading-tight sm:text-xl">{nome}</p>
      <p className="text-[10px] font-semibold leading-tight text-[#5b4a35] sm:text-xs">{detalhe}</p>
    </div>
  </div>
);

const ArvoreViva = ({ children, rotulo, className = "" }) => (
  <div className={`relative isolate mx-auto aspect-[600/700] w-full max-w-[560px] ${className}`}>
    <Desenho />
    <ul aria-label={rotulo} className="absolute inset-0">
      {children}
    </ul>
  </div>
);

export default ArvoreViva;
