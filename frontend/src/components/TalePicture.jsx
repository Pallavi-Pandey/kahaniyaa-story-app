const INK = '#3b0a24';

const Crow = ({ x, y, flip }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
    <path d="M20 12l44 30-12 9-44-22z" fill="#0f172a" />
    <path d="M26 32c-26 12-54-2-54-30c0-18 12-31 28-31c20 0 28 15 32 32z" fill="#1e293b" />
    <path d="M28 26c-18 6-34-4-36-22c18-6 32 4 36 22z" fill="#0f172a" />
    <path d="M-26-10l-26 5 25 7z" fill="#475569" />
    <circle cx="-10" cy="-10" r="5" fill="#fff" /><circle cx="-11" cy="-10" r="2.5" fill={INK} />
    <path d="M-2 34v14M10 34v14" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
  </g>
);

const Tree = ({ x, fill = '#15803d', shade = '#14532d' }) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M-12 200q8-60 0-130h26q-6 70 6 130z" fill="#78350f" />
    <circle cx="-34" cy="46" r="38" fill={shade} /><circle cx="36" cy="42" r="40" fill={shade} />
    <circle cx="0" cy="26" r="46" fill={fill} />
  </g>
);

const Well = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-52 0h104v56h-104z" fill="#a8a29e" />
    <path d="M-52 18h104M-52 37h104M-20 0v18M18 0v18M-36 18v19M0 18v19M34 18v19M-18 37v19M20 37v19" stroke="#78716c" strokeWidth="2.5" />
    <ellipse rx="56" ry="13" fill="#d6d3d1" /><ellipse rx="44" ry="8" fill="#134e4a" />
  </g>
);

const PICTURES = {
  monkey: (
    <>
      <rect width="360" height="200" fill="#fde68a" />
      <circle cx="70" cy="48" r="24" fill="#fff7dc" />
      <Tree x={318} />
      {[[286, 62], [300, 76], [336, 72], [350, 56], [276, 46]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="5" ry="7" fill="#581c87" />)}
      <path d="M0 138q45-14 90 0t90 0t90 0t90 0v62H0z" fill="#2dd4bf" />
      {/* Crocodile */}
      <path d="M22 150q34-32 100-26h70q12-16 26-6q8 6 6 12l64 10q8 6 0 12l-84 10H100q-46 2-78-12z" fill="#15803d" />
      <path d="M66 134l8-13 9 9 9-11 9 9 9-10 9 9" fill="#14532d" />
      <path d="M214 148h70" stroke="#14532d" strokeWidth="2.5" />
      <path d="M232 148l5 7 5-7 5 7 5-7 5 7 5-7 5 7 5-7z" fill="#fff" />
      <circle cx="209" cy="122" r="6" fill="#fff" /><circle cx="211" cy="122" r="3" fill={INK} />
      {/* Monkey */}
      <path d="M126 118q-34 2-32-26q2-14 14-10" fill="none" stroke="#92400e" strokeWidth="6" strokeLinecap="round" />
      <path d="M126 124q-6-46 22-46t24 46z" fill="#92400e" /><path d="M136 124q-4-32 13-32t14 32z" fill="#fcd9a5" />
      <circle cx="126" cy="58" r="9" fill="#92400e" /><circle cx="172" cy="58" r="9" fill="#92400e" />
      <circle cx="149" cy="58" r="24" fill="#92400e" />
      <path d="M149 52c8-12 20-4 17 7c-2 12-9 18-17 18s-15-6-17-18c-3-11 9-19 17-7z" fill="#fcd9a5" />
      <circle cx="142" cy="58" r="3" fill={INK} /><circle cx="157" cy="58" r="3" fill={INK} />
      <path d="M142 67q7 6 14 0" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M0 172q45-14 90 0t90 0t90 0t90 0v28H0z" fill="#0d9488" />
    </>
  ),
  khichdi: (
    <>
      <rect width="360" height="200" fill="#1e1b4b" />
      {[[40, 30], [96, 66], [210, 26], [262, 74], [330, 36], [180, 90]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill="#fff7dc" />)}
      {/* The palace with its far-away lamp */}
      <g fill="#4338ca"><path d="M252 172v-40h90v40z" /><path d="M272 132q0-28 25-38q25 10 25 38z" /><path d="M246 172v-58h10v58zM338 172v-58h10v58z" /><path d="M296 82h2v14h-2z" /></g>
      <path d="M288 172v-18q9-13 18 0v18z" fill="#fbbf24" />
      <path d="M0 166q180-14 360 0v34H0z" fill="#14532d" />
      {/* The pot, much too high above the fire */}
      <path d="M44 200q10-90-6-200h30q-8 110 8 200z" fill="#78350f" /><path d="M56 26q60-16 120-6" fill="none" stroke="#78350f" strokeWidth="11" strokeLinecap="round" />
      <path d="M150 20l-22 34M150 20l22 34" stroke="#fde68a" strokeWidth="2.5" />
      <path d="M120 54h60q14 40-30 42q-44-2-30-42z" fill="#c2410c" /><rect x="116" y="49" width="68" height="9" rx="4.5" fill="#ea580c" />
      <path d="M126 49q24-14 48 0z" fill="#fde047" />
      <path d="M128 182l44-9M128 173l44 9" stroke="#92400e" strokeWidth="7" strokeLinecap="round" />
      <path d="M150 140q22 20 12 36h-24q-10-14 4-22q2-8 8-14z" fill="#f97316" /><path d="M151 156q10 10 5 20h-12q-4-10 7-20z" fill="#fde047" />
    </>
  ),
  vadai: (
    <>
      <rect width="360" height="200" fill="#fdba74" />
      <circle cx="306" cy="44" r="26" fill="#fff7dc" />
      <path d="M0 164q180-18 360 0v36H0z" fill="#65a30d" />
      <Tree x={58} />
      <path d="M66 96q60-8 118 2" fill="none" stroke="#78350f" strokeWidth="10" strokeLinecap="round" />
      <Crow x={146} y={48} flip />
      <g transform="translate(206 47)"><circle r="12" fill="#b45309" /><circle r="12" fill="none" stroke="#92400e" strokeWidth="2" /><circle r="4" fill="#fdba74" /></g>
      {/* Fox, looking up */}
      <path d="M312 176q46-4 38-50q-26 6-46 34z" fill="#ea580c" /><path d="M350 126q4 18-4 30q-8-8-14-20q8-8 18-10z" fill="#fff7dc" />
      <path d="M258 184q-4-56 30-56t32 56z" fill="#ea580c" /><path d="M264 184q-2-38 12-46q12 14 8 46z" fill="#fff7dc" />
      <path d="M262 92l2-26 18 16zM296 84l18-16 0 28z" fill="#c2410c" />
      <path d="M314 94q4 30-26 40q-24-4-46-26q14-26 40-26q22 0 32 12z" fill="#ea580c" />
      <path d="M288 134q-24-4-46-26q24 2 46 26z" fill="#fff7dc" /><circle cx="243" cy="107" r="5" fill={INK} />
      <circle cx="274" cy="101" r="4" fill={INK} />
    </>
  ),
  crow: (
    <>
      <rect width="360" height="200" fill="#fcd34d" />
      <circle cx="296" cy="46" r="30" fill="#f97316" /><circle cx="296" cy="46" r="42" fill="#f97316" opacity=".25" />
      <path d="M0 158q180-18 360 0v42H0z" fill="#d97706" />
      {/* A pot we can look into */}
      <path d="M96 84h72q-4 12 8 22q22 20 14 48q-8 26-38 28h-40q-30-2-38-28q-8-28 14-48q12-10 8-22z" fill="#b45309" />
      <path d="M92 122q40-8 80 0q12 14 7 30q-6 20-28 21h-38q-22-1-28-21q-5-16 7-30z" fill="#38bdf8" />
      <g fill="#78716c"><circle cx="110" cy="162" r="9" /><circle cx="130" cy="164" r="8" /><circle cx="150" cy="162" r="9" /><circle cx="120" cy="149" r="8" /><circle cx="141" cy="149" r="8" /></g>
      <rect x="88" y="76" width="88" height="12" rx="6" fill="#92400e" />
      <Crow x={226} y={54} />
      <circle cx="170" cy="52" r="8" fill="#78716c" />
      <path d="M200 176q2-74 26-74h22q22 0 26 74z" fill="#a8a29e" /><path d="M200 176q2-74 26-74h6q-16 20-14 74z" fill="#78716c" />
      <g fill="#78716c"><circle cx="292" cy="172" r="8" /><circle cx="308" cy="174" r="6" /><circle cx="300" cy="162" r="6" /></g>
    </>
  ),
  rabbit: (
    <>
      <rect width="360" height="200" fill="#a7f3d0" />
      <Tree x={336} fill="#0d9488" shade="#115e59" /><Tree x={10} fill="#0d9488" shade="#115e59" />
      <path d="M0 160q180-16 360 0v40H0z" fill="#16a34a" />
      {/* Lion */}
      <path d="M60 184q-6-62 40-62t44 62z" fill="#f59e0b" />
      <path d="M62 178q-34 0-30-34" fill="none" stroke="#f59e0b" strokeWidth="7" strokeLinecap="round" /><circle cx="32" cy="142" r="8" fill="#92400e" />
      <circle cx="112" cy="88" r="46" fill="#b45309" />
      <circle cx="88" cy="58" r="10" fill="#f59e0b" /><circle cx="138" cy="58" r="10" fill="#f59e0b" />
      <circle cx="114" cy="90" r="31" fill="#fbbf24" />
      <path d="M96 76l12 6M134 76l-12 6" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="104" cy="88" r="3.5" fill={INK} /><circle cx="126" cy="88" r="3.5" fill={INK} />
      <path d="M109 97h12l-6 7z" fill={INK} /><path d="M102 113q13-12 26 0z" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <Well x={204} y={134} />
      {/* Rabbit */}
      <path d="M276 186q-6-44 18-44t22 44z" fill="#fff" />
      <path d="M284 104q-14-46 0-48q12 4 8 46zM298 102q2-46 16-42q10 8-6 46z" fill="#fff" /><path d="M286 98q-6-30 0-34q5 6 3 34z" fill="#f9a8d4" />
      <circle cx="294" cy="122" r="23" fill="#fff" />
      <circle cx="284" cy="119" r="3.5" fill={INK} /><circle cx="301" cy="119" r="3.5" fill={INK} />
      <path d="M289 126h7l-3.5 4z" fill="#dd2f78" /><path d="M285 132q8 6 15 0" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M278 156l-16-12" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
    </>
  ),
  tenali: (
    <>
      <rect width="360" height="200" fill="#312e81" />
      <circle cx="300" cy="42" r="24" fill="#fff7dc" /><circle cx="310" cy="36" r="21" fill="#312e81" />
      {[[30, 26], [84, 50], [150, 22], [214, 44], [250, 18], [340, 84]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill="#fff7dc" />)}
      <path d="M0 160q180-14 360 0v40H0z" fill="#166534" />
      {/* Tenali Raman, laughing at his window */}
      <path d="M0 84h112v90H0z" fill="#fcd9a5" /><path d="M-6 88l62-44 66 44z" fill="#c2410c" />
      <rect x="28" y="96" width="58" height="56" rx="4" fill="#fbbf24" />
      <path d="M36 152q2-20 21-20t21 20z" fill="#dd2f78" /><circle cx="57" cy="120" r="14" fill="#a16207" />
      <path d="M43 115q2-16 14-16t14 16z" fill={INK} /><circle cx="57" cy="99" r="4" fill={INK} />
      <circle cx="52" cy="119" r="2" fill={INK} /><circle cx="62" cy="119" r="2" fill={INK} /><path d="M51 125q6 7 12 0z" fill="#fff" />
      <Well x={186} y={128} />
      {/* A thief watering the garden */}
      <path d="M252 184q-4-54 20-54t22 54z" fill="#0f172a" /><circle cx="272" cy="110" r="21" fill="#a16207" />
      <path d="M251 108q-1-22 21-22t21 22z" fill="#0f172a" /><path d="M251 105h42v11h-42z" fill={INK} />
      <circle cx="265" cy="110" r="3" fill="#fff" /><circle cx="281" cy="110" r="3" fill="#fff" />
      <path d="M288 142l24 2" stroke="#0f172a" strokeWidth="9" strokeLinecap="round" />
      <g transform="rotate(35 318 146)"><path d="M306 134h28l-5 26h-18z" fill="#94a3b8" /></g>
      <path d="M334 152q10 8 8 26" fill="none" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" />
      <g fill="#4ade80"><path d="M342 190q-20-4-18-20q16 2 18 20zM342 190q18-4 16-20q-15 2-16 20z" /></g>
    </>
  ),
};

const TalePicture = ({ name, className }) => (
  <svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
    {PICTURES[name]}
  </svg>
);

export default TalePicture;
