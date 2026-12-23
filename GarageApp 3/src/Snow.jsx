import { useState } from 'react'

// Falling snow over the whole site.
// The flakes are plain elements moved by CSS animations (see the "Snow" block at the end of
// index.css), so the browser animates them without running any script per frame and pauses
// them by itself while the tab is in the background. The layer never blocks taps or clicks,
// and it is hidden for printing and for people whose device asks for reduced motion.
// To turn the snow off, remove <Snow /> from main.jsx.

const rand = (min, max) => min + Math.random() * (max - min)

function makeFlake(id) {
  const crystal = id % 4 === 0 // every fourth flake is a small crystal, the rest are soft dots
  const size = crystal ? rand(13, 21) : rand(6, 14) // px
  const fall = rand(11, 20) * (1.15 - size / 50) // seconds to cross the screen; bigger flakes fall a little faster
  return {
    id,
    className: crystal ? 'snowflake crystal' : 'snowflake',
    style: {
      '--x': `${rand(0, 100).toFixed(2)}%`,
      '--size': `${size.toFixed(1)}px`,
      '--alpha': rand(0.55, 0.95).toFixed(2),
      '--fall': `${fall.toFixed(2)}s`,
      '--delay': `${(-rand(0, fall)).toFixed(2)}s`, // negative: already falling when the page opens
      '--drift': `${rand(-40, 40).toFixed(0)}px`,
      '--sway': `${rand(6, 18).toFixed(0)}px`,
      '--sway-time': `${rand(2.2, 4.5).toFixed(2)}s`,
      '--spin': crystal ? `${rand(25, 70).toFixed(0)}deg` : '0deg',
    },
  }
}

export default function Snow() {
  // Fewer flakes on a phone, more on a wide screen. Made once, so they never jump on re-render.
  const [flakes] = useState(() => {
    const count = Math.round(Math.min(80, Math.max(32, window.innerWidth / 18)))
    return Array.from({ length: count }, (_, i) => makeFlake(i))
  })
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f) => (
        <span key={f.id} className={f.className} style={f.style}><span /></span>
      ))}
    </div>
  )
}
