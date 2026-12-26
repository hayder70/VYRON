/** A seven-segment digital readout drawn in SVG: no font files, no images. */
const SEGMENTS = [
  '3,0 17,0 14,4 6,4', // top
  '18,1 20,3 20,16 18,18 16,15 16,5', // top right
  '18,18 20,20 20,33 18,35 16,31 16,21', // bottom right
  '6,32 14,32 17,36 3,36', // bottom
  '2,18 4,21 4,31 2,35 0,33 0,20', // bottom left
  '2,1 4,5 4,15 2,18 0,16 0,3', // top left
  '5,16 15,16 17,18 15,20 5,20 3,18', // middle
];
const LIT: Record<string, string> = {
  '0': '012345', '1': '12', '2': '01346', '3': '01236', '4': '1256',
  '5': '02356', '6': '023456', '7': '012', '8': '0123456', '9': '012356',
};

export function DigitalTime({ value, rgb, height = 40 }: { value: string; rgb: string; height?: number }) {
  let x = 0;
  const glyphs = [...value].map((char, at) => {
    const left = x;
    if (char in LIT) {
      x += 25;
      return (
        <g key={at} transform={`translate(${left} 0)`}>
          {SEGMENTS.map((points, s) => (
            <polygon key={s} points={points} fill={`rgb(${rgb})`} opacity={LIT[char].includes(String(s)) ? 1 : 0.1} />
          ))}
        </g>
      );
    }
    x += 11;
    return (
      <g key={at} fill={`rgb(${rgb})`} transform={`translate(${left} 0)`}>
        {char === ':' && <circle cx="3" cy="11" r="2.6" />}
        <circle cx="3" cy={char === ':' ? 25 : 33} r="2.6" />
      </g>
    );
  });
  const width = x - 5;
  return (
    <svg role="img" aria-label={value} height={height} viewBox={`0 0 ${width} 36`} style={{ maxWidth: '100%', transform: 'skewX(-4deg)' }}>
      {glyphs}
    </svg>
  );
}
