import React from 'react';
import { AnyCosmicBodyId } from '../types/cosmos';
import { SOLAR_SYSTEM_BODIES } from '../data/solarSystemData';
import { DEEP_SPACE_BODIES } from '../data/deepSpaceData';
import { SceneScope } from './canvas/CameraController';

interface QuickPlanetDockProps {
  sceneScope: SceneScope;
  selectedBodyId: AnyCosmicBodyId | null;
  onSelectBody: (id: AnyCosmicBodyId) => void;
}

export const QuickPlanetDock: React.FC<QuickPlanetDockProps> = ({
  sceneScope,
  selectedBodyId,
  onSelectBody,
}) => {
  const items =
    sceneScope === 'solar'
      ? SOLAR_SYSTEM_BODIES
      : DEEP_SPACE_BODIES.filter((b) => {
          if (sceneScope === 'galaxy-nearby') return b.subView === 'nearby';
          if (sceneScope === 'galaxy-interior') return b.subView === 'interior';
          if (sceneScope === 'galaxy-group') return b.subView === 'group';
          return b.subView === 'cosmic-web';
        });

  return (
    <div className="fixed bottom-3 left-3 right-3 z-30 flex justify-center pointer-events-none">
      <div className="pointer-events-auto glass-panel rounded-2xl p-1.5 max-w-full overflow-x-auto hud-scroll-x no-scrollbar">
        <div className="flex items-center gap-1.5">
          {items.map((body) => {
            const active = selectedBodyId === body.id;
            return (
              <button
                key={body.id}
                type="button"
                onClick={() => onSelectBody(body.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border ${
                  active
                    ? 'bg-sky-500/30 border-sky-400/70 text-white shadow-md shadow-sky-500/20'
                    : 'bg-slate-900/45 border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: body.badgeColor,
                    boxShadow: active ? `0 0 8px ${body.badgeColor}` : 'none',
                  }}
                />
                <span>{body.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
