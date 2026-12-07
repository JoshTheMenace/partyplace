import { SkyClashArt } from '../../../packages/games/sky-clash/src/art';
import { StarshipArt } from '../../../packages/games/starship-scramble/src/art';
import type { CSSProperties } from 'react';
export const gameLooks: Record<string, { tone: 'sun' | 'coral' | 'sky' | 'lime' | 'grape'; verb: string }> = {
  'inkwave': { tone: 'coral', verb: 'Paint. Swim. Make a splash.' },
  'ichi': { tone: 'coral', verb: 'One card. So many possibilities.' },
  'island-settlers': { tone: 'lime', verb: 'Trade. Build. Settle the island.' },
  'night-job': { tone: 'sky', verb: 'Slip in. Stick together. Get out.' },
  'sky-clash': { tone: 'sun', verb: 'Build damage. Send rivals flying.' },
  'starship-scramble': { tone: 'coral', verb: 'Fly together. Fire together. Break the Armada.' },
  'blockwild': { tone: 'lime', verb: 'Mine. Build. Make a world.' }, 'kitchen-rush': { tone: 'coral', verb: 'A little heat. A lot of teamwork.' },
  'hijinks': { tone: 'grape', verb: 'Scribble. Fib. Steal the show.' },
  'trolley-court': { tone: 'sky', verb: 'Stack the tracks. Plead your case. Pull the lever?' },
  'wall-gremlins': { tone: 'grape', verb: 'One in the glasses. The rest in the walls.' },
  'teapot-tiptoe': { tone: 'sun', verb: 'One giant in the glasses. A house full of mice.' },
  'duck-duck-splat': { tone: 'coral', verb: 'Duck. Swat. Wear the cake.' },
  'thin-air': { tone: 'sky', verb: 'Draw it in mid-air. Everyone else guesses.' },
  'tiny-town-tantrum': { tone: 'sky', verb: 'One giant. One toy town. Floor it.' },
  'somethings-off': { tone: 'grape', verb: 'Memorise it. Lights out. What changed?' },
  'bad-advice': { tone: 'sun', verb: 'Everyone shouts. Somebody is lying.' },
};
export function GameArt({ id, className = '' }: { id: string; className?: string }) {
  if (id === 'inkwave') return <img src="/games/inkwave/assets/stages/tidewater-day.webp" alt="" className={`kp-game-art kp-catalog-cover ${className}`}/>;
  if (id === 'night-job') return <img src="/games/night-job/cover.png" alt="" className={`kp-game-art kp-catalog-cover ${className}`}/>;
  if (id === 'teapot-tiptoe') return <img src="/games/teapot-tiptoe/cover.png" alt="" className={`kp-game-art kp-catalog-cover ${className}`}/>;
  if (id === 'thin-air') return <img src="/games/thin-air/cover.webp" alt="" className={`kp-game-art kp-catalog-cover ${className}`}/>;
  if (id === 'sky-clash') return <SkyClashArt className={`kp-game-art ${className}`}/>;
  if (id === 'starship-scramble') return <StarshipArt className={className}/>;
  const tone = gameLooks[id]?.tone ?? 'sun';
  return <svg viewBox="0 0 300 130" aria-hidden="true" className={`kp-game-art ${className}`} style={{ '--art-accent': `var(--kp-${tone})` } as CSSProperties}>
    <ellipse cx="150" cy="121" rx="96" ry="7" fill="var(--kp-ink)" opacity=".3" />
    <g fill="var(--art-accent)" opacity=".22"><circle cx="150" cy="70" r="63"/><path d="m33 30 8 5-8 5-5 8-5-8-8-5 8-5 5-8Zm232 60 6 4-6 4-4 6-4-6-6-4 6-4 4-6Z"/><circle cx="249" cy="24" r="5"/><circle cx="56" cy="108" r="4"/></g>
    <g stroke="var(--kp-ink)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      {id === 'ichi' && <><rect x="67" y="18" width="70" height="96" rx="12" fill="var(--kp-sky)" transform="rotate(-18 102 66)"/><rect x="121" y="9" width="70" height="106" rx="12" fill="var(--kp-sun)"/><rect x="170" y="23" width="70" height="96" rx="12" fill="var(--kp-coral)" transform="rotate(18 205 71)"/><path d="M145 62h23" strokeWidth="9"/></>}
      {id === 'island-settlers' && <>{([[127.5, 50, 'lime'], [172.5, 50, 'sun'], [150, 89, 'sky']] as const).map(([x, y, c]) => <path key={c} d={`M${x} ${y - 26}l22.5 13v26L${x} ${y + 26}l-22.5-13v-26Z`} fill={`var(--kp-${c})`}/>)}<path d="M118 58V47l9.5-8 9.5 8v11Z" fill="var(--kp-cream)"/></>}
      {id === 'blockwild' && <><path d="m81 65 55-28 57 28v40l-57 25-55-25Z" fill="#a77549"/><path d="m81 65 55 25 57-25-57-28Z" fill="var(--kp-lime)"/><path d="M136 90v40" fill="none"/><path d="m173 57 31-16 32 16v25l-32 16-31-16Z" fill="#c79564"/><path d="m173 57 31 16 32-16-32-16Z" fill="var(--kp-lime)"/><path d="M205 73v25M108 13v34" fill="none" stroke="#825e3e" strokeWidth="12"/><path d="m81 11 27-10 27 10v21l-27 11-27-11Z" fill="#3f914c"/><path d="m81 11 27 11 27-11" fill="none" stroke="#78d955"/></>}
      {id === 'hijinks' && <><g fill="var(--kp-grape)" opacity=".55" stroke="none">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M150 60 143-8h14Z" transform={`rotate(${i * 30} 150 60)`}/>)}</g>
        <path d="M24 12h50a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H50l-14 12 3-12H24a10 10 0 0 1-10-10V22a10 10 0 0 1 10-10Z" fill="var(--kp-sky)" transform="rotate(-8 49 36)"/><path d="M36 33h26M38 42h14" fill="none" transform="rotate(-8 49 36)"/>
        <rect x="60" y="30" width="180" height="64" rx="16" fill="var(--kp-coral)" transform="rotate(-4 150 62)"/>
        <g transform="rotate(-4 150 62)"><rect x="72" y="41" width="156" height="42" rx="9" fill="var(--kp-ink)"/><g fill="var(--kp-cream)" stroke="none">{Array.from({ length: 20 }, (_, i) => <circle key={i} cx={69 + i % 10 * 18} cy={i < 10 ? 35.5 : 88.5} r="3"/>)}</g>
          <text x="150" y="75" textAnchor="middle" className="kp-display" fontSize="32" fill="var(--kp-sun)" stroke="none">Hijinks</text></g>
        <g transform="translate(266 56) rotate(28)"><path d="M-8-34h16v52H-8Z" fill="var(--kp-lime)"/><path d="M-8 18h16L0 38Z" fill="var(--kp-cream)"/><path d="M-8-46h16v12H-8Z" fill="var(--kp-coral)"/></g>
        <path d="M54 128q0-24 20-24t20 24Z" fill="var(--kp-sun)"/><path d="M68 115h1m10 0h1" fill="none"/><path d="M206 128q0-26 22-26t22 26Z" fill="var(--kp-sky)"/><path d="M220 114h1m14 0h1m-12 6q4 3 8 0" fill="none"/>
        <path d="M134 100h32v5q0 15-16 15t-16-15Z" fill="var(--kp-sun)"/><path d="M134 104h-8q0 9 10 10m30-10h8q0 9-10 10M144 128h12l-2-8h-8Z" fill="none"/></>}
      {id === 'trolley-court' && <><path d="M8 104h284M128 104q40 0 62-34t48-12h54" fill="none" strokeWidth="7"/>
        <path d="M226 58q0-18 12-18t12 18Zm32 0q0-18 12-18t12 18Z" fill="var(--kp-sky)"/><circle cx="238" cy="30" r="8" fill="var(--kp-sky)"/><circle cx="270" cy="30" r="8" fill="var(--kp-sky)"/><circle cx="238" cy="76" r="8" fill="var(--kp-coral)"/><path d="M226 104q0-18 12-18t12 18Z" fill="var(--kp-coral)"/>
        <path d="M22 52h82a8 8 0 0 1 8 8v32H14V60a8 8 0 0 1 8-8Z" fill="var(--kp-coral)"/><path d="M26 61h18v14H26Zm28 0h18v14H54Zm28 0h18v14H82Z" fill="var(--kp-cream)"/><path d="M64 52 48 30" fill="none"/><circle cx="34" cy="97" r="8" fill="var(--kp-ink)"/><circle cx="92" cy="97" r="8" fill="var(--kp-ink)"/>
        <path d="M146 126h26" fill="none"/><path d="m159 124 12-36" fill="none" strokeWidth="6"/><circle cx="172" cy="84" r="8" fill="var(--kp-sun)"/></>}
      {id === 'wall-gremlins' && <><path d="M58 114V20h184v94M104 114V64h46M150 20v44M196 114V70" fill="none" strokeWidth="7"/>
        <rect x="112" y="80" width="30" height="20" rx="8" fill="var(--kp-cream)"/><rect x="150" y="80" width="30" height="20" rx="8" fill="var(--kp-cream)"/><path d="M142 88h8M112 88l-10-6m78 6 10-6" fill="none"/>
        <circle cx="214" cy="44" r="6" fill="var(--kp-lime)"/><circle cx="231" cy="44" r="6" fill="var(--kp-lime)"/><path d="m82 34 4 9 10 1-8 6 3 10-9-5-9 5 3-10-8-6 10-1Z" fill="var(--kp-sun)"/></>}
      {id === 'tiny-town-tantrum' && <><path d="M40 112h220" fill="none" strokeWidth="7"/><path d="M58 112V84h30v28Zm38 0V70l16-12 16 12v42Z" fill="var(--kp-sky)"/><path d="M196 112V78h26v34Z" fill="var(--kp-lime)"/><path d="M226 112V92h22v20Z" fill="var(--kp-coral)"/>
        <path d="M134 98h36a6 6 0 0 1 6 6v6h-48v-6a6 6 0 0 1 6-6Z" fill="var(--kp-coral)"/><circle cx="140" cy="111" r="5" fill="var(--kp-ink)"/><circle cx="164" cy="111" r="5" fill="var(--kp-ink)"/>
        <path d="M112 8h76l4 30q14-12 22-4t-12 30q-10 12-28 12h-40q-22 0-26-22Z" fill="var(--kp-cream)"/><path d="M132 10v24m18-24v26m18-26v24" fill="none"/><path d="m92 88-12-8m128 6 12-8M150 90V82" fill="none" stroke="var(--kp-sun)"/></>}
      {id === 'somethings-off' && <><path d="M40 16h220v100H40ZM40 66h220" fill="none" strokeWidth="7"/>
        <path d="M66 36h28l-4 26H70Zm140 0h28l-4 26h-20Z" fill="var(--kp-cream)"/><path d="M136 62h28l-4-26h-20Z" fill="var(--kp-coral)"/><path d="M150 28v-8m-18 12-6-6m42 6 6-6" fill="none" stroke="var(--kp-sun)"/>
        <circle cx="80" cy="98" r="14" fill="var(--kp-sky)"/><path d="m150 82 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="var(--kp-sun)"/><circle cx="220" cy="98" r="14" fill="var(--kp-lime)"/><circle cx="214" cy="95" r="5" fill="var(--kp-cream)"/><circle cx="226" cy="95" r="5" fill="var(--kp-cream)"/></>}
      {id === 'bad-advice' && <><path d="M52 112h196v-14H52Z" fill="var(--kp-cream)"/><path d="M96 98 84 50m66 48V44m54 54 22-42" fill="none" strokeWidth="7"/>
        <circle cx="83" cy="44" r="13" fill="var(--kp-sky)"/><circle cx="150" cy="36" r="13" fill="var(--kp-sun)"/><circle cx="229" cy="50" r="13" fill="var(--kp-coral)"/>
        <path d="M172 6h62a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8h-26l-12 10 2-10h-26a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8Z" fill="var(--kp-cream)"/><path d="M182 20h14m10 0h22" fill="none"/>
        <path d="m36 30 12 6m-14 12 14-2M270 84l-12 4m14 10-14-2" fill="none" stroke="var(--kp-sun)"/></>}
      {id === 'duck-duck-splat' && <><rect x="62" y="52" width="38" height="26" rx="10" fill="var(--kp-sky)"/><rect x="110" y="52" width="38" height="26" rx="10" fill="var(--kp-sky)"/><path d="M100 62h10M62 62 48 54" fill="none"/>
        <path d="M131 36q9 10 21 3-1 13 12 15-10 8-3 19-13-1-15 12-8-10-19-3 1-13-12-15 10-8 3-19 13 1 13-12Z" fill="var(--kp-cream)"/><path d="M127 86v12m12-10v6" fill="none" stroke="var(--kp-cream)"/>
        <path d="M186 84q2-34 34-34t34 34Z" fill="var(--kp-cream)"/><path d="M178 84h84l-8 14h-68Z" fill="var(--kp-sun)"/><circle cx="220" cy="46" r="8" fill="var(--kp-coral)"/><path d="M270 52h18m-14 16h20m-24 16h16" fill="none" stroke="var(--kp-sun)"/></>}
      {id === 'kitchen-rush' && <><path d="M86 65h115l-8 43H94Z" fill="var(--kp-coral)"/><ellipse cx="143" cy="65" rx="57" ry="12" fill="var(--kp-cream)"/><path d="m87 74-19-4m132 4 20-4M113 107h58" fill="none"/><path d="M127 34v-9c-19 1-19-22-3-22 7-16 31-14 38 0 22-3 25 21 6 23v13Z" fill="var(--kp-cream)"/><path d="m127 31 41 4m-53 14 7 6m42-8-6 8m-20-9 3 9" fill="none"/><path d="m107 120 8-8 9 8m26 0 8-8 9 8" fill="none" stroke="var(--kp-sun)"/><path d="m225 30-15 24m4-30 20 12" fill="none" stroke="var(--kp-lime)"/></>}
    </g>
  </svg>;
}
export function CollectionArt() {
  return <div className="kp-collection-art" aria-hidden="true"><div className="kp-art-orbit"/>{Object.keys(gameLooks).filter(id => !['blockwild', 'kitchen-rush', 'island-settlers'].includes(id)).map((id, index) => <div key={id} className={`kp-art-tile kp-art-tile-${index}`}><GameArt id={id}/></div>)}<span className="kp-art-stamp kp-display">{Object.keys(gameLooks).length} games<br/><small>one great night</small></span></div>;
}
