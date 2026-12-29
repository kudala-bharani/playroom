import { Spark } from "./Art";

export function TriviaArt() {
  const ink="#201f2f";
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <Spark x={91} y={120} s={1.16} color="#fffdf7" angle={-5}/>
      <Spark x={356} y={56} angle={12} color="#fffdf7"/>
      <Spark x={391} y={180} s={.7} angle={10} color="#fffdf7"/>
      <path d="M148 68l-16-21m3 37-21-6m214 39 24-10m-19 25 27 4" />
      <circle cx="116" cy="198" r="4.5" fill={ink} stroke="none"/>
      <circle cx="392" cy="92" r="5" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="242" cy="232" rx="118" ry="11" fill="#d68548" opacity=".42" stroke="none"/>
      <g transform="translate(237 117) rotate(8)">
        <path d="M-46 37Q-50 18-61 1A72 72 0 1 1 62 1Q47 22 44 37Z" fill="#fff8df"/>
        <path d="M41-80Q86-37 53 7L38 34H17Q44-2 48-29Q52-63 41-80Z" stroke="none" fill="#ffcf87"/>
        <path d="M-58-28q1-28 26-43" stroke="#fff" strokeWidth="11"/>
        <path d="M-25-41C-25-72 27-75 27-42C27-20 0-26 0-9" strokeWidth="25"/>
        <path d="M-25-41C-25-72 27-75 27-42C27-20 0-26 0-9" stroke="#a883ff" strokeWidth="15"/>
        <circle cy="15" r="10.5" fill="#a883ff" strokeWidth="4.5"/>
      </g>
      <path d="M130 194V180H349V198Q349 231 239 231T130 194Z" fill="#7661c4"/>
      <ellipse cx="239" cy="180" rx="109" ry="32" fill="#c3afff"/>
      <path d="M154 173V157Q153 131 237 131T324 157V173Q324 200 239 200T154 173Z" fill="#d34645"/>
      <ellipse cx="239" cy="156" rx="85" ry="26" fill="#ff6b59"/>
      <path d="M178 156Q180 147 209 144" strokeWidth="8" stroke="#ffb197"/>
      <path d="M304 208l11-3" stroke="#fff9df" strokeWidth="6"/>
    </g>
  </>;
}
