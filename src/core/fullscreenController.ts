/**
 * Automatic Fullscreen & 1.0s Esc-Hold Controller
 *
 * Behavior:
 * - Respects native browser F11 fullscreen (never intercepts or toggles over F11).
 * - Automatically requests DOM fullscreen on the first user gesture unless the user
 *   already exited fullscreen manually or is in native F11.
 * - Uses navigator.keyboard.lock(['Escape']) when supported so Escape does not
 *   immediately kick the player out of fullscreen.
 * - Short Escape press -> opens/closes the Pause menu (via onShortEscape).
 * - Holding Escape for 1.0 second while in DOM fullscreen -> exits fullscreen
 *   and marks manual exit so it does not auto-reenter.
 */

export const ESC_HOLD_DURATION_MS = 1000;

export interface EscHoldState {
  isHolding: boolean;
  startTimeMs: number | null;
  progress: number;
  triggeredExit: boolean;
}

export interface EscHoldStepResult {
  state: EscHoldState;
  shouldExitFullscreen: boolean;
}

export interface EscHoldReleaseResult {
  state: EscHoldState;
  shouldTogglePause: boolean;
}

export function createEscHoldState(): EscHoldState {
  return {
    isHolding: false,
    startTimeMs: null,
    progress: 0,
    triggeredExit: false,
  };
}

export function beginEscHold(state: EscHoldState, nowMs: number): EscHoldState {
  if (state.isHolding) return state;
  return {
    isHolding: true,
    startTimeMs: nowMs,
    progress: 0,
    triggeredExit: false,
  };
}

export function stepEscHold(
  state: EscHoldState,
  nowMs: number,
  durationMs: number = ESC_HOLD_DURATION_MS,
): EscHoldStepResult {
  if (!state.isHolding || state.startTimeMs === null || state.triggeredExit) {
    return { state, shouldExitFullscreen: false };
  }
  const elapsed = Math.max(0, nowMs - state.startTimeMs);
  const progress = Math.min(1, elapsed / Math.max(1, durationMs));
  if (progress >= 1) {
    return {
      state: {
        isHolding: false,
        startTimeMs: null,
        progress: 1,
        triggeredExit: true,
      },
      shouldExitFullscreen: true,
    };
  }
  return {
    state: {
      ...state,
      progress,
    },
    shouldExitFullscreen: false,
  };
}

export function releaseEscHold(state: EscHoldState): EscHoldReleaseResult {
  const shouldTogglePause = state.isHolding && !state.triggeredExit;
  return {
    state: createEscHoldState(),
    shouldTogglePause,
  };
}

export interface ViewportMetrics {
  innerWidth: number;
  innerHeight: number;
  screenWidth: number;
  screenHeight: number;
  hasDomFullscreen: boolean;
}

export function isNativeF11FullscreenFromMetrics(metrics: ViewportMetrics): boolean {
  if (metrics.hasDomFullscreen) return false;
  if (metrics.screenWidth <= 0 || metrics.screenHeight <= 0) return false;
  return (
    Math.abs(metrics.innerHeight - metrics.screenHeight) < 8 &&
    Math.abs(metrics.innerWidth - metrics.screenWidth) < 8
  );
}

export function isNativeF11Fullscreen(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return isNativeF11FullscreenFromMetrics({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    screenWidth: window.screen?.width ?? 0,
    screenHeight: window.screen?.height ?? 0,
    hasDomFullscreen: Boolean(document.fullscreenElement),
  });
}

// Shared session flag so manual exit persists across screen transitions within the session
let userExitedFullscreenManually = false;

export function hasUserExitedFullscreenManually(): boolean {
  return userExitedFullscreenManually;
}

export function setUserExitedFullscreenManually(exited: boolean): void {
  userExitedFullscreenManually = exited;
}

function lockEscapeKey(): void {
  try {
    const nav = navigator as Navigator & {
      keyboard?: {
        lock?: (keys: string[]) => Promise<void>;
        unlock?: () => void;
      };
    };
    nav.keyboard?.lock?.(['Escape']).catch(() => {});
  } catch {
    // Keyboard Lock API is optional and unavailable in some browsers / iframes
  }
}

function unlockEscapeKey(): void {
  try {
    const nav = navigator as Navigator & {
      keyboard?: {
        lock?: (keys: string[]) => Promise<void>;
        unlock?: () => void;
      };
    };
    nav.keyboard?.unlock?.();
  } catch {
    // Ignore
  }
}

export async function requestDomFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isNativeF11Fullscreen()) return false;
  if (document.fullscreenElement) return true;
  try {
    await document.documentElement.requestFullscreen();
    lockEscapeKey();
    return true;
  } catch {
    return false;
  }
}

export async function exitDomFullscreen(markManual: boolean = true): Promise<void> {
  if (markManual) {
    userExitedFullscreenManually = true;
  }
  unlockEscapeKey();
  if (typeof document === 'undefined' || !document.fullscreenElement) return;
  try {
    await document.exitFullscreen();
  } catch {
    // Ignore
  }
}

export async function toggleFullscreenManually(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isNativeF11Fullscreen()) {
    // Native F11 fullscreen is owned by the browser; never interfere
    return true;
  }
  if (document.fullscreenElement) {
    await exitDomFullscreen(true);
    return false;
  }
  userExitedFullscreenManually = false;
  return requestDomFullscreen();
}

export function isAnyFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement) || isNativeF11Fullscreen();
}

export interface FullscreenControllerOptions {
  autoEnterOnFirstGesture?: boolean;
  onShortEscape?: () => void;
  onHoldProgress?: (progress: number) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

export function attachFullscreenController(options: FullscreenControllerOptions): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let escState = createEscHoldState();
  let rafId: number | null = null;
  let lastReportedProgress = 0;

  const reportProgress = (value: number) => {
    const rounded = value <= 0.005 ? 0 : Math.min(1, value);
    if (Math.abs(rounded - lastReportedProgress) > 0.01 || (rounded === 0 && lastReportedProgress !== 0)) {
      lastReportedProgress = rounded;
      options.onHoldProgress?.(rounded);
    }
  };

  const stopEscTicker = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tickEscHold = () => {
    if (!escState.isHolding) {
      stopEscTicker();
      return;
    }
    if (!document.fullscreenElement) {
      escState = createEscHoldState();
      reportProgress(0);
      stopEscTicker();
      return;
    }
    const stepped = stepEscHold(escState, performance.now(), ESC_HOLD_DURATION_MS);
    escState = stepped.state;
    reportProgress(escState.progress);
    if (stepped.shouldExitFullscreen) {
      stopEscTicker();
      reportProgress(0);
      void exitDomFullscreen(true);
      return;
    }
    rafId = requestAnimationFrame(tickEscHold);
  };

  const handleFirstGesture = (e: Event) => {
    if (e instanceof KeyboardEvent && e.code === 'F11') return;
    if (userExitedFullscreenManually) return;
    if (isNativeF11Fullscreen()) return;
    if (document.fullscreenElement) return;
    void requestDomFullscreen();
  };

  const handleFullscreenChange = () => {
    const inDomFs = Boolean(document.fullscreenElement);
    if (inDomFs) {
      lockEscapeKey();
    } else {
      unlockEscapeKey();
      if (escState.isHolding) {
        escState = createEscHoldState();
        stopEscTicker();
        reportProgress(0);
      }
    }
    options.onFullscreenChange?.(isAnyFullscreenActive());
  };

  const handleResize = () => {
    options.onFullscreenChange?.(isAnyFullscreenActive());
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.code !== 'Escape') return;
    const inDomFs = Boolean(document.fullscreenElement);
    if (!inDomFs) {
      // Native F11 or windowed mode: immediate pause toggle on fresh press
      if (!e.repeat) {
        e.preventDefault();
        options.onShortEscape?.();
      }
      return;
    }

    // In DOM fullscreen: hold for 1.0s to exit, short tap toggles pause
    e.preventDefault();
    if (!escState.isHolding) {
      escState = beginEscHold(escState, performance.now());
      reportProgress(0.02);
      stopEscTicker();
      rafId = requestAnimationFrame(tickEscHold);
    }
  };

  const handleKeyUp = (e: KeyboardEvent) => {
    if (e.code !== 'Escape') return;
    if (!escState.isHolding && !escState.triggeredExit) return;
    const released = releaseEscHold(escState);
    escState = released.state;
    stopEscTicker();
    reportProgress(0);
    if (released.shouldTogglePause) {
      options.onShortEscape?.();
    }
  };

  const handleWindowBlur = () => {
    if (escState.isHolding) {
      escState = createEscHoldState();
      stopEscTicker();
      reportProgress(0);
    }
  };

  if (options.autoEnterOnFirstGesture !== false) {
    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, once: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, once: true });
  }
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', handleKeyDown, { capture: true });
  window.addEventListener('keyup', handleKeyUp, { capture: true });
  window.addEventListener('blur', handleWindowBlur);

  // Report initial state
  if (document.fullscreenElement) {
    lockEscapeKey();
  }
  options.onFullscreenChange?.(isAnyFullscreenActive());

  return () => {
    stopEscTicker();
    window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
    window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleKeyDown, { capture: true });
    window.removeEventListener('keyup', handleKeyUp, { capture: true });
    window.removeEventListener('blur', handleWindowBlur);
  };
}
