/* Ilustrasi halaman autentik — disalin dari web asli
   (gadgetcare/src/components/rbm/auth-illustration.tsx) */

export function AuthIllustration() {
  const dots: [number, number][] = [];
  for (let x = 22; x <= 148; x += 18) for (let y = 12; y <= 38; y += 13) dots.push([x, y]);
  for (let x = 390; x <= 538; x += 18) for (let y = 400; y <= 426; y += 13) dots.push([x, y]);

  const bars = [16, 24, 20, 32, 40, 50];
  const revBars = [18, 26, 22, 34, 30, 44, 52];

  return (
    <svg viewBox="0 0 560 440" className="w-[340px] max-w-full" role="img" aria-label="Ilustrasi aplikasi servis gadget">
      <defs>
        <linearGradient id="lg-phone" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a3f63" />
          <stop offset="1" stopColor="#15223a" />
        </linearGradient>
        <linearGradient id="lg-screen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101f38" />
          <stop offset="1" stopColor="#1a2c4c" />
        </linearGradient>
        <radialGradient id="lg-blob-blue" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#4dabf7" stopOpacity="0.3" />
          <stop offset="1" stopColor="#4dabf7" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lg-blob-green" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#37b24d" stopOpacity="0.24" />
          <stop offset="1" stopColor="#37b24d" stopOpacity="0" />
        </radialGradient>
        <filter id="lg-ds" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0c1826" floodOpacity="0.18" />
        </filter>
      </defs>

      <ellipse cx="96" cy="72" rx="150" ry="128" fill="url(#lg-blob-blue)" />
      <ellipse cx="486" cy="380" rx="150" ry="118" fill="url(#lg-blob-green)" />
      <circle cx="280" cy="228" r="168" fill="#206bc4" opacity="0.05" />
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.6" fill="#7a93b8" opacity="0.4" />
      ))}

      <g stroke="#7a93b8" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.55" fill="none">
        <path d="M180,106 C190,108 194,116 202,130" />
        <path d="M394,116 C382,120 376,128 368,140" />
        <path d="M402,344 C392,344 384,340 372,332" />
      </g>

      <g filter="url(#lg-ds)">
        <rect x="20" y="46" width="160" height="120" rx="14" fill="#ffffff" stroke="#e2eaf4" />
      </g>
      <rect x="34" y="60" width="10" height="10" rx="3" fill="#206bc4" />
      <rect x="50" y="61" width="64" height="8" rx="4" fill="#d7e1ee" />
      <circle cx="39" cy="88" r="5" fill="#f59f00" />
      <rect x="52" y="85" width="72" height="6" rx="3" fill="#e9eef6" />
      <rect x="52" y="85" width="40" height="6" rx="3" fill="#f59f00" />
      <circle cx="39" cy="106" r="5" fill="#206bc4" />
      <rect x="52" y="103" width="72" height="6" rx="3" fill="#e9eef6" />
      <rect x="52" y="103" width="52" height="6" rx="3" fill="#4dabf7" />
      <circle cx="39" cy="124" r="5" fill="#2f9e44" />
      <rect x="52" y="121" width="72" height="6" rx="3" fill="#e9eef6" />
      <rect x="52" y="121" width="62" height="6" rx="3" fill="#2f9e44" />
      <rect x="34" y="142" width="96" height="6" rx="3" fill="#eef2f8" />

      <g filter="url(#lg-ds)">
        <rect x="394" y="60" width="152" height="112" rx="14" fill="#ffffff" stroke="#e2eaf4" />
      </g>
      <rect x="408" y="74" width="58" height="7" rx="3.5" fill="#d7e1ee" />
      {revBars.map((h, i) => (
        <rect
          key={i}
          x={408 + i * 18}
          y={150 - h}
          width="12"
          height={h}
          rx="3"
          fill={i === revBars.length - 1 ? "#2f9e44" : "#4dabf7"}
          opacity={i === revBars.length - 1 ? 1 : 0.85}
        />
      ))}
      <polyline
        points="414,128 432,116 450,122 468,106 486,112 504,92 522,84"
        fill="none"
        stroke="#f59f00"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="522" cy="84" r="3.5" fill="#f59f00" />

      <g filter="url(#lg-ds)">
        <rect x="32" y="290" width="176" height="100" rx="14" fill="#ffffff" stroke="#e2eaf4" />
      </g>
      <circle cx="58" cy="326" r="16" fill="#2f9e44" />
      <path d="M51,326 l5,5 10,-11" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="84" y="314" width="90" height="8" rx="4" fill="#d7e1ee" />
      <rect x="84" y="330" width="64" height="6" rx="3" fill="#e9eef6" />
      <rect x="84" y="350" width="52" height="9" rx="4" fill="#2f9e44" opacity="0.9" />

      <g filter="url(#lg-ds)">
        <rect x="402" y="306" width="136" height="88" rx="14" fill="#ffffff" stroke="#e2eaf4" />
      </g>
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d="M0,-7 L1.9,-2.1 L7,-2.1 L3.1,1.4 L4.6,6.6 L0,3.5 L-4.6,6.6 L-3.1,1.4 L-7,-2.1 L-1.9,-2.1 Z"
          fill="#f59f00"
          transform={`translate(${424 + i * 23},330)`}
        />
      ))}
      <rect x="420" y="352" width="100" height="7" rx="3.5" fill="#e9eef6" />
      <rect x="420" y="366" width="64" height="6" rx="3" fill="#eef2f8" />

      <g transform="translate(112,392) scale(1.9)">
        <path
          d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
          fill="none"
          stroke="#93a9c9"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="translate(438,34)">
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x="-2.5" y="-17.5" width="5" height="7" rx="1.5" fill="#4dabf7" transform={`rotate(${i * 45})`} />
        ))}
        <circle r="10" fill="none" stroke="#4dabf7" strokeWidth="4.5" />
      </g>
      {[
        { x: 76, y: 180, s: 1.2, c: "#4dabf7" },
        { x: 508, y: 236, s: 1.0, c: "#37b24d" },
        { x: 180, y: 30, s: 0.9, c: "#f59f00" },
        { x: 356, y: 18, s: 0.7, c: "#4dabf7" },
        { x: 96, y: 268, s: 0.8, c: "#206bc4" },
      ].map((p, i) => (
        <path
          key={i}
          d="M0,-7 L1.8,-1.8 L7,0 L1.8,1.8 L0,7 L-1.8,1.8 L-7,0 L-1.8,-1.8 Z"
          fill={p.c}
          transform={`translate(${p.x},${p.y}) scale(${p.s})`}
        />
      ))}

      <g transform="rotate(-5 280 260)">
        <ellipse cx="280" cy="414" rx="96" ry="12" fill="#0c1826" opacity="0.16" />
        <rect x="196" y="96" width="168" height="316" rx="30" fill="url(#lg-phone)" stroke="#41608f" strokeWidth="2.5" />
        <rect x="208" y="98" width="144" height="300" rx="22" fill="#0c1626" />
        <rect x="226" y="356" width="46" height="28" rx="6" fill="#2f9e44" />
        <rect x="272" y="364" width="5" height="12" rx="2" fill="#2f9e44" />
        <rect x="232" y="362" width="34" height="16" rx="3" fill="#5cc977" opacity="0.75" />
        <circle cx="318" cy="370" r="14" fill="none" stroke="#c9a15a" strokeWidth="3" />
        <circle cx="318" cy="370" r="6" fill="none" stroke="#c9a15a" strokeWidth="3" />
        <rect x="286" y="344" width="12" height="52" rx="5" fill="#b5793a" opacity="0.9" />
        <g>
          <circle cx="224" cy="344" r="3.5" fill="#8fa6c6" />
          <line x1="221.5" y1="346.5" x2="226.5" y2="341.5" stroke="#0c1626" strokeWidth="1.2" />
          <circle cx="336" cy="390" r="3.5" fill="#8fa6c6" />
          <line x1="333.5" y1="392.5" x2="338.5" y2="387.5" stroke="#0c1626" strokeWidth="1.2" />
        </g>
        <rect x="206" y="330" width="148" height="8" rx="4" fill="#4dabf7" opacity="0.4" />

        <g filter="url(#lg-ds)">
          <rect x="206" y="52" width="148" height="282" rx="20" fill="url(#lg-screen)" stroke="#41608f" strokeWidth="2" />
          <rect x="252" y="62" width="56" height="9" rx="4.5" fill="#0c1626" />
          <rect x="220" y="84" width="24" height="24" rx="7" fill="#206bc4" />
          <rect x="225" y="90" width="14" height="3.5" rx="1.75" fill="#ffffff" opacity="0.95" />
          <rect x="225" y="96.5" width="9" height="3.5" rx="1.75" fill="#ffffff" opacity="0.7" />
          <rect x="252" y="88" width="58" height="7" rx="3.5" fill="#33486f" />
          <rect x="252" y="100" width="38" height="5" rx="2.5" fill="#27395c" />
          <rect x="220" y="120" width="120" height="62" rx="9" fill="#1d3156" />
          {bars.map((h, i) => (
            <rect
              key={i}
              x={228 + i * 17}
              y={174 - h}
              width="9"
              height={h}
              rx="2.5"
              fill={i === bars.length - 1 ? "#2f9e44" : "#4dabf7"}
              opacity={i === bars.length - 1 ? 1 : 0.85}
            />
          ))}
          <circle cx="226" cy="200" r="4" fill="#f59f00" />
          <rect x="238" y="197" width="66" height="6" rx="3" fill="#33486f" />
          <circle cx="226" cy="216" r="4" fill="#4dabf7" />
          <rect x="238" y="213" width="52" height="6" rx="3" fill="#33486f" />
          <circle cx="226" cy="232" r="4" fill="#2f9e44" />
          <rect x="238" y="229" width="60" height="6" rx="3" fill="#33486f" />
          <rect x="220" y="252" width="120" height="22" rx="11" fill="#206bc4" />
          <rect x="258" y="260" width="44" height="6" rx="3" fill="#ffffff" opacity="0.85" />
          <circle cx="256" cy="306" r="3" fill="#4dabf7" />
          <circle cx="280" cy="306" r="3" fill="#33486f" />
          <circle cx="304" cy="306" r="3" fill="#33486f" />
          <rect x="252" y="318" width="56" height="4" rx="2" fill="#33486f" />
        </g>
      </g>
    </svg>
  );
}
