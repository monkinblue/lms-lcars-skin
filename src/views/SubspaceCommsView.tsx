import React from 'react';
import { Radio } from 'lucide-react';
import { SubspaceAppsSection } from './SubspaceAppsSection';

export const SubspaceCommsView: React.FC = () => {
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Subspace Comms Overview" className="lcars-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="lcars-badge lcars-badge-cyan">47-02</span>
              <h1 className="lcars-display flex items-center gap-2 text-lg font-bold uppercase tracking-[0.12em] text-[var(--lcars-cyan)]">
                <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>SUBSPACE COMMS</span>
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[var(--lcars-text-muted)]">
              Subspace streaming relays, internet radio broadcasts, and installed LMS XMLBrowser services.
            </p>
          </div>
        </div>
      </section>

      <SubspaceAppsSection />
    </div>
  );
};
