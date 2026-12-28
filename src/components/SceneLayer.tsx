import { memo } from 'react';
import { PROFILES, useProfile } from '../utils/performance';
import { MOODS, type Effect, type Scene } from '../utils/scene';

const COUNT: Record<Exclude<Effect, 'none'>, number> = { stars: 90, snow: 70, rain: 90, fireflies: 28 };

/** Fixed, repeatable scatter, so the sky does not jump on every render. */
const spread = (i: number, salt: number) => ((i * 73.13 + salt * 37.77) % 100);

const Particles = memo(function Particles({ effect, share }: { effect: Exclude<Effect, 'none'>; share: number }) {
  return (
    <div className={`vyron-sky vyron-sky-${effect} absolute inset-0 overflow-hidden`}>
      {Array.from({ length: Math.round(COUNT[effect] * share) }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${spread(i, 1)}%`,
            top: `${spread(i * 3 + 1, 2)}%`,
            animationDelay: `-${spread(i, 5) / 9}s`,
            animationDuration: `${effect === 'rain' ? 0.7 + (i % 5) / 10 : effect === 'snow' ? 7 + (i % 7) : effect === 'fireflies' ? 6 + (i % 6) : 2 + (i % 4)}s`,
            scale: String(0.6 + (i % 5) / 6),
          }}
        />
      ))}
    </div>
  );
});

/** The colour wash, dark edges and living sky that sit on top of the wallpaper. */
export function SceneLayer({ scene }: { scene: Scene }) {
  const { particles } = PROFILES[useProfile()];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0" style={{ background: MOODS[scene.mood].tint }} />
      {scene.vignette > 0 && (
        <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 46%, transparent 35%, rgba(0,0,0,${scene.vignette / 100}) 100%)` }} />
      )}
      {scene.effect !== 'none' && scene.effect !== 'rain' && scene.effect !== 'snow' && <Particles key={scene.effect} effect={scene.effect} share={particles} />}
    </div>
  );
}
