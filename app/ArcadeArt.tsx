const ink = "#201f2f";
const ivory = "#fffdf6";

function Sparkle({ x, y, angle, small = false }: {
  x: number; y: number; angle: number; small?: boolean;
}) {
  return <path transform={`translate(${x} ${y}) rotate(${angle}) scale(${small ? .47 : 1})`}
    d="M0-20C2-8 6-3 16 0C6 2 2 7 0 20C-2 7-6 3-16 0C-6-3-2-8 0-20Z"
    fill={small ? ivory : "#ffdf5a"} stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />;
}

function Apple() {
  return (
    <g transform="translate(391 113) rotate(12)">
      <path d="M0-18Q-1-32-12-39" strokeWidth="6" />
      <path d="M-1-28Q3-51 28-47Q24-23-1-28Z" fill="#57d66a" strokeWidth="3.8" />
      <path d="M-31-5C-28-23-14-28 0-20C18-32 35-16 33 4C31 21 22 39 4 33
        Q0 31-5 33C-24 39-35 12-31-5Z" fill="#ff594e" />
      <path d="M-13 30Q-8 30-3 28C4 26 10 31 16 27Q32 17 30-5C25 15 10 24-13 30Z"
        fill="#d93744" stroke="none" />
      <path d="M-22 0Q-21-10-13-12" stroke="white" strokeWidth="5.5" />
      <path d="M-6-15Q0-12 7-16" strokeWidth="3" />
    </g>
  );
}

function Coils() {
  const silhouette = "M227 50C170 32 127 66 133 110C138 148 172 169 228 165" +
    "C263 163 277 169 266 182C255 194 201 196 161 188Q102 178 91 125" +
    "Q88 114 82 125C57 182 111 230 196 234C285 240 337 210 316 153" +
    "C304 119 264 111 221 114C185 117 171 104 188 92Q202 83 222 89Z";
  return (
    <>
      <path d={silhouette} fill="#84e963" stroke="none" />
      <path d="M136 98Q141 147 228 139C272 135 289 151 278 174Q280 161 251 160
        C167 166 133 147 136 98ZM177 97Q187 75 213 82L226 51Q176 53 177 97Z
        M89 154C111 225 284 232 319 163C331 213 270 239 183 230Q97 220 89 154Z"
        fill="#36bc69" stroke="none" />
      <path d="M84 133C74 186 138 218 206 219C262 220 306 207 319 179
        C315 219 267 239 196 234C116 231 62 184 84 133Z" fill="#ffe982" strokeWidth="3.8" />
      <path d={silhouette} />
      <path d="M169 218 167 223M198 222 197 229M227 222 228 229M256 219 259 226M285 212 289 216"
        stroke="#c58b34" strokeWidth="3.5" />
      <g stroke="none" fill="#2fb464">
        <ellipse cx="157" cy="111" rx="8" ry="7" /><circle cx="175" cy="127" r="5" />
        <ellipse cx="246" cy="131" rx="8.5" ry="5.6" /><circle cx="269" cy="136" r="4.4" />
        <circle cx="300" cy="165" r="8" /><circle cx="286" cy="179" r="5" />
        <ellipse cx="194" cy="205" rx="9" ry="6" /><circle cx="215" cy="202" r="5" />
      </g>
      <path d="M146 89Q153 66 178 61M283 137Q293 142 297 151M121 185Q135 196 155 198"
        stroke="#daff98" strokeWidth="6.2" />
    </>
  );
}

function SnakeHead() {
  return (
    <>
      <path d="M199 75C199 44 219 29 245 33Q278 23 298 54Q324 67 318 93
        C312 118 271 128 234 117Q199 106 199 75Z" fill="#84e963" />
      <path d="M203 81Q226 107 258 104Q295 104 315 90C305 123 220 131 203 81Z"
        fill="#42c974" stroke="none" />
      <path d="M225 102Q236 93 257 97Q295 104 313 87C304 118 251 119 225 102Z" fill="#fff1a1" stroke="none" />
      <g strokeWidth="4">
        <ellipse cx="273" cy="58" rx="16.5" ry="20" fill={ivory} />
        <ellipse cx="236" cy="61" rx="18" ry="21.5" fill={ivory} />
      </g>
      {[240, 277].map((x, i) => (
        <g transform={`translate(${x} ${i ? 63 : 66})`} key={x} stroke="none">
          <ellipse rx="9.3" ry="11" fill={ink} />
          <circle cx="2.5" cy="-5" r="3.7" fill="white" />
        </g>
      ))}
      <ellipse cx="226" cy="89" rx="11" ry="6" fill="#ff918c" stroke="none" />
      <path d="M285 83V84M302 80V81" strokeWidth="6" />
      <path d="M272 102Q278 122 310 113L342 109L333 116L345 121Q323 122 308 126Q273 133 263 103Z"
        fill="#fc6290" strokeWidth="3.9" />
      <path d="M245 91Q254 106 281 101Q305 98 317 88M241 94 249 88" />
      <path d="M207 75Q206 62 212 55" stroke="#e1ffad" strokeWidth="5" />
    </>
  );
}

export function SnakeArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Sparkle x={77} y={77} angle={-11} />
        <Sparkle x={97} y={52} angle={-11} small />
        <Sparkle x={383} y={195} angle={11} />
        <Sparkle x={407} y={172} angle={11} small />
        <path d="M79 191 59 199M88 204 78 221M343 67 348 46M355 75 369 61" />
        <circle cx="112" cy="99" r="4" fill={ink} stroke="none" />
        <circle cx="149" cy="36" r="5" fill={ivory} stroke="none" />
        <circle cx="333" cy="214" r="4.5" fill={ivory} stroke="none" />
      </g>
      <g className="main-toy" stroke={ink} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Coils />
        <SnakeHead />
        <Apple />
      </g>
    </>
  );
}

const digits: Record<string, string> = {
  "1": "M-4-3 0-7V7M-4 7H4",
  "2": "M-5-4C-3-10 7-7 4-1L-5 7H5",
  "3": "M-5-6Q-1-8 5-6L-1-1Q6-1 4 5Q0 9-5 6",
  "4": "M1-7-6 2H5M3-2V7",
  "5": "M5-7H-4L-5 0C7-5 8 11-5 6",
  "6": "M3-7Q-5-5-5 3C-5 9 5 9 5 3Q5-3-5 1",
  "7": "M-5-7H5L-2 7",
  "8": "M0 0C-9-1-4-8 0-7C6-7 6-1 0 0C9 1 5 7 0 7C-5 7-8 2 0 0Z",
  "9": "M-3 7Q5 5 5-3C5-9-5-9-5-3Q-5 3 5-1",
};

// A rotationally symmetric puzzle with one solution.
const clues = [
  "..6.....7", "53.....8.", ".7.1..95.",
  "9.3....64", ".57.6.39.", "64....7.5",
  ".95..4.3.", ".6.....12", "1.....5..",
];

function NumberGrid() {
  return (
    <g transform="translate(-99 -99)" stroke={ink}>
      <g stroke="none">
        <rect width="198" height="198" fill={ivory} />
        <path d="M132 0H154V198H132ZM0 110H198V132H0Z" fill="#d0f3ee" />
        {clues.map((row,i) => row.includes("7") && (
          <rect key={i} x={row.indexOf("7")*22} y={i*22} width="22" height="22" fill="#ffe16d" />
        ))}
      </g>
      {[1,2,4,5,7,8].map(i => <path key={i} d={`M${i*22} 0v198M0 ${i*22}h198`} stroke="#8f8ca2" strokeWidth="1.9" />)}
      <path d="M0 0H198V198H0ZM0 66H198M0 132H198M66 0V198M132 0V198" strokeWidth="3.8" />
      {clues.flatMap((row,i) => [...row].map((v,j) => v === "." ? null : (
        <path key={i*9+j} d={digits[v]} strokeWidth="3.85"
          transform={`translate(${j*22+11} ${i*22+11}) rotate(${(i*5+j*3)%9-4}) scale(.93 .86)`} />
      )))}
    </g>
  );
}

function Notebook() {
  return (
    <g transform="translate(225 131) rotate(7) scale(1 .87)">
      <rect x="-127" y="-104" width="238" height="229" rx="15" fill="#7c6bd7" />
      <rect x="-127" y="-111" width="238" height="228" rx="14" fill="#d8cfee" />
      <rect x="-127" y="-111" width="238" height="221" rx="14" fill={ivory} />
      <NumberGrid />
      {[-81,-41,-1,39,79].map(offset => (
        <g key={offset} transform={`translate(-127 ${offset})`}>
          <circle cx="12" r="7.4" fill={ink} />
          <rect x="-13" y="-6" width="29" height="12" fill="#b7b9dc" rx="6" strokeWidth="4.3" />
          <path d="M-6-2H5" strokeWidth="4" stroke="white" />
        </g>
      ))}
    </g>
  );
}

function CoralPencil() {
  return (
    <g transform="translate(274 151) rotate(-34)" stroke={ink} strokeWidth="4.7">
      <path d="M0 0L39-19H144V19H39Z" fill="#ffdfaf" />
      <path d="M0 0 16-8Q12 0 16 8Z" fill={ink} />
      <path d="M39-19H143V19H39Q51 13 42 7Q54 0 42-7Q51-13 39-19Z" fill="#ff6b60" />
      <path d="M47 8H134V16H48Q51 12 47 8Z" fill="#d23d46" stroke="none" />
      <path d="M57-10H115" strokeWidth="5.5" stroke="#ffbeb2" />
      <path d="M144-19H164Q177-19 177-6V6Q177 19 164 19H144Z" fill="#ffd553" />
      <path d="M156-11H166" stroke="#fff7af" strokeWidth="5.5" />
      <rect x="130" y="-20" width="21" height="40" rx="4.5" fill="#d1ccf0" />
      <path d="M137-12V1" stroke={ivory} strokeWidth="4.5" />
    </g>
  );
}

export function SudokuArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Sparkle x={59} y={71} angle={-11} />
        <Sparkle x={78} y={43} angle={-11} small />
        <Sparkle x={386} y={184} angle={11} />
        <Sparkle x={410} y={158} angle={11} small />
        <path d="M61 172 43 172M65 183 51 196M347 38 344 21M361 40 370 25" />
        <circle cx="52" cy="126" r="4.5" fill={ivory} stroke="none" />
        <circle cx="361" cy="226" r="4.7" fill={ivory} stroke="none" />
        <circle cx="430" cy="116" r="4" stroke="none" fill={ink} />
      </g>
      <g className="main-toy" fill="none" stroke={ink} strokeWidth="4.8" strokeLinejoin="round" strokeLinecap="round">
        <Notebook />
        <CoralPencil />
      </g>
    </>
  );
}
