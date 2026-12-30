import { useId } from 'react';

const STARS = [[90, 90], [250, 50], [430, 60], [610, 60], [760, 50], [930, 40], [1220, 330], [1190, 60], [810, 330]];
const LEAVES = [[1262, 172, 150], [1290, 150, 215], [1330, 176, 120], [1352, 120, 230], [1385, 160, 110], [1402, 92, 215], [1425, 140, 100], [1246, 160, 190]];

// The night in which all three example stories happen. A viewBox shows one part of it.
const Scene = ({ viewBox = '0 0 1440 600', align = 'xMidYMid', className }) => {
  const id = useId();
  return (
    <svg viewBox={viewBox} preserveAspectRatio={`${align} slice`} className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb92e" />
          <stop offset="1" stopColor="#ff8f5e" />
        </linearGradient>
        <clipPath id={`${id}moon`}><circle cx="1070" cy="170" r="96" /></clipPath>
      </defs>
      <rect width="1440" height="600" fill={`url(#${id}sky)`} />
      {STARS.map(([x, y]) => <circle key={x} cx={x} cy={y} r={x % 4 ? 3 : 4.5} fill="#fff7dc" />)}

      {/* The moon, with one slipper on */}
      <circle cx="1070" cy="170" r="128" fill="#fff7dc" opacity=".35" />
      <g fill="none" stroke="#fff7dc" strokeWidth="13" strokeLinecap="round">
        <path d="M1042 255v52" /><path d="M1098 255q4 24 24 34" />
      </g>
      <circle cx="1130" cy="291" r="10" fill="#fff7dc" />
      <circle cx="1070" cy="170" r="96" fill="#fff7dc" />
      <g clipPath={`url(#${id}moon)`}>
        <path d="M960 60h60a130 130 0 0 0 90 215h-150z" fill="#ffe2a0" />
        <circle cx="1118" cy="112" r="13" fill="#ffe2a0" /><circle cx="1140" cy="146" r="7" fill="#ffe2a0" />
      </g>
      <g fill="none" stroke="#3b0a24" strokeWidth="5" strokeLinecap="round">
        <path d="M1028 164q12 12 24 0" /><path d="M1086 164q12 12 24 0" /><path d="M1052 192q17 17 34 0" />
      </g>
      <circle cx="1022" cy="188" r="10" fill="#fb7185" opacity=".6" /><circle cx="1116" cy="188" r="10" fill="#fb7185" opacity=".6" />
      <Slipper x={1036} y={312} />

      {/* The kite that brings the other one back */}
      <g transform="translate(-10 -66)">
        <path d="M876 214q-30 62 24 92" fill="none" stroke="#3b0a24" strokeWidth="2.5" />
        <path d="M888 128l42 44-52 48-32-56z" fill="#dd2f78" />
        <path d="M888 128l-10 92-32-56z" fill="#a81457" />
        <path d="M846 164l84 8" stroke="#fce7f3" strokeWidth="2.5" />
        <Slipper x={898} y={308} turn={16} />
      </g>

      {/* The koel in the mango tree */}
      <path d="M1450 60q-70 60-120 84t-104 28" fill="none" stroke="#78350f" strokeWidth="15" strokeLinecap="round" />
      {LEAVES.map(([x, y, turn]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path d="M0 0q30-24 72 0q-42 24-72 0" fill="#14532d" /><path d="M0 0q30-24 72 0z" fill="#15803d" />
        </g>
      ))}
      <Mango x={1372} y={196} /><Mango x={1262} y={208} />
      <path d="M1352 126l58 42-14 10-58-32z" fill="#0f172a" />
      <path d="M1352 146c-32 14-66-2-66-36c0-22 14-38 34-38c24 0 34 18 38 38z" fill="#1e293b" />
      <path d="M1358 142c-22 6-42-6-44-28c20-6 38 6 44 28z" fill="#0f172a" />
      <path d="M1289 84l-27-10 24 18zM1287 95l-22 12 25-4z" fill="#fff7dc" />
      <circle cx="1307" cy="90" r="6" fill="#ef4444" /><circle cx="1305" cy="88" r="2" fill="#fff" />
      <g fill="#3b0a24" stroke="#3b0a24" strokeWidth="4">
        <ellipse cx="1226" cy="86" rx="8" ry="6" /><path d="M1233 85V54l14 6" fill="none" />
        <ellipse cx="1204" cy="44" rx="7" ry="5" /><path d="M1210 43V16l12 5" fill="none" />
      </g>

      {/* The boat and the waves */}
      <path d="M0 440q180-70 380-10t420-6q160-50 330 0t310-14v90H0z" fill="#115e59" />
      <path d="M0 470q90-26 180 0t180 0t180 0t180 0t180 0t180 0t180 0t180 0v130H0z" fill="#2dd4bf" />
      <g transform="translate(96 60) scale(.9) rotate(-6 960 470)">
        <path d="M960 330v120" stroke="#78350f" strokeWidth="8" strokeLinecap="round" />
        <path d="M970 336q74 44 70 98h-70z" fill="#fff" /><path d="M950 352q-46 36-48 82h48z" fill="#e0f2fe" />
        <path d="M960 330l-30-10 30-12z" fill="#a81457" />
        <path d="M862 446h206q-14 72-60 72h-92q-40 0-54-72z" fill="#ef4444" />
        <path d="M862 446h206l-4 16H866z" fill="#fecaca" /><path d="M874 488q8 30 42 30h92q28 0 42-30q-88 20-176 0z" fill="#b91c1c" />
        <g fill="#450a0a"><circle cx="942" cy="480" r="5" /><circle cx="988" cy="480" r="5" /></g>
        <path d="M954 487q11 11 22 0" fill="none" stroke="#450a0a" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path d="M0 520q120-34 240 0t240 0t240 0t240 0t240 0t240 0v80H0z" fill="#0d9488" />
      <path d="M0 572q180-34 360 0t360 0t360 0t360 0v40H0z" fill="#fafaf9" />
    </svg>
  );
};

const Slipper = ({ x, y, turn = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path d="M-16 0h26q28 0 30 14h-56z" fill="#dd2f78" /><path d="M-18 12h60v7h-60z" fill="#5c0a31" />
    <circle cx="26" cy="4" r="5" fill="#fde68a" />
  </g>
);

const Mango = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-22v-22" stroke="#78350f" strokeWidth="3" />
    <path d="M0-22c22 0 28 20 20 38s-30 20-38 4s-4-42 18-42z" fill="#65a30d" />
    <path d="M2-22c20 2 26 20 18 38c-4 9-12 14-20 13c14-14 16-34 2-51z" fill="#bef264" />
  </g>
);

export default Scene;
