import React, { createContext, useContext } from 'react';

/**
 * Dedicated high-frequency (4 Hz) playback elapsed-time context.
 * Isolates seek-ticker updates from `LmsContext` so the full React tree never
 * re-renders 4 times per second while playing.
 */
export const PlaybackClockContext = createContext<number>(0);

export interface PlaybackClockProviderProps {
  elapsedTime: number;
  children: React.ReactNode;
}

export const PlaybackClockProvider: React.FC<PlaybackClockProviderProps> = ({
  elapsedTime,
  children,
}) => (
  <PlaybackClockContext.Provider value={elapsedTime}>
    {children}
  </PlaybackClockContext.Provider>
);

export function usePlaybackClock(): number {
  return useContext(PlaybackClockContext);
}
