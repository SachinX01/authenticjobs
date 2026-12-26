export function Art() {
  return (
    <svg className="art" viewBox="0 0 300 166" aria-hidden="true">
      <defs>
        <linearGradient id="a" x2=".8" y2="1">
          <stop stopColor="#56e3bf" />
          <stop offset="1" stopColor="#008585" />
        </linearGradient>
        <linearGradient id="b" x2=".9" y2="1">
          <stop stopColor="#0aa89c" />
          <stop offset="1" stopColor="#004264" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#93d5cc">
        <circle cx="155" cy="84" r="78" strokeDasharray="4 5" />
        <circle cx="155" cy="84" r="62" />
        <ellipse
          cx="155"
          cy="87"
          rx="136"
          ry="36"
          transform="rotate(-15 155 87)"
        />
      </g>
      <g transform="rotate(9 155 80)">
        <path
          fill="url(#b)"
          d="M155 19Q181 37 211 39V79Q210 127 155 152Q100 127 99 79V39Q128 37 155 19"
        />
        <path
          fill="url(#a)"
          stroke="white"
          strokeWidth="2"
          d="M150 14Q177 32 206 34V74Q205 122 150 147Q95 122 94 74V34Q123 32 150 14"
        />
        <path
          fill="url(#b)"
          d="M150 29Q170 42 193 45V74Q193 108 150 132Q107 108 107 74V45Q130 42 150 29"
        />
        <path
          stroke="white"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="10"
          fill="none"
          d="M128 78l16 16 29-34"
        />
      </g>
      <g fill="#13aa9e">
        <circle cx="43" cy="91" r="5" />
        <circle cx="258" cy="43" r="5" />
        <path d="M65 22l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM244 105l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" />
      </g>
    </svg>
  );
}
