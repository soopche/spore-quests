import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  MousePointer,
  Pause,
  Play,
  Rocket,
  Send,
  Settings,
  Sliders,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdventureHudSnapshot } from '../three/adventureWorldLayer';
import { AMMO_RULES, AmmoInventory, getAmmoTypeForWeapon } from '../core/ammoSystem';
import { CreatureSaveData, SquadCommand } from '../core/dnaContract';
import { GRAPHICS_PRESETS, GraphicsSettings } from '../core/graphicsSettings';
import { WEAPONS_BY_ID } from '../core/partsCatalog';
import {
  COMBAT_STANCE_LABELS,
  FORMATION_LABELS,
  SquadClass,
  SquadCombatStance,
  SquadFormation,
  TacticalOrderState,
  TacticalPingKind,
} from '../core/squadTypes';
import { MqttChatMessage } from '../net/mqttRoom';
import { GraphicsSettingsModal } from './GraphicsSettingsModal';
import { HudActionIcon, HudActionIconKind } from './GameIcons';
import { TouchControlsOverlay } from './TouchControlsOverlay';

export interface FloatingDamageItem {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  alpha: number;
}

export interface WorldHpBarItem {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  isMiniBoss?: boolean;
}

export interface LookedTargetInfo {
  title: string;
  subtitle?: string;
  hp?: number;
  maxHp?: number;
  hpPct?: number;
  interactKey?: string;
  color: string;
  isHostile?: boolean;
  isBoss?: boolean;
}

export interface CoopTeammateMarker {
  playerId: string;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  onScreen: boolean;
  angleDeg: number;
  distance: number;
  isDowned: boolean;
}

export interface HudSquadSummary {
  id: string;
  name: string;
  role: SquadClass;
  level: number;
  hp: number;
  maxHp: number;
  isCommander?: boolean;
  alive: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  playerLevel: number;
  playerXp: number;
  playerNextXp: number;
  meleeWeaponId: string;
  rangedWeaponId: string;
  ammo: AmmoInventory;
  squadCommand: SquadCommand;
  squadFormation: SquadFormation;
  squadCombatStance: SquadCombatStance;
  tacticalOrder: TacticalOrderState | null;
  squadMembers: HudSquadSummary[];
  aliveSquadCount: number;
  totalSquadCount: number;
  isAiming: boolean;
  isGuarding: boolean;
  guardActiveSec: number;
  guardCooldownSec: number;
  isFlying: boolean;
  isSwimming?: boolean;
  isUnderwater?: boolean;
  oxygen?: number;
  inBubbleGeyser?: boolean;
  oxygenSuffocating?: boolean;
  reconCamActive: boolean;
  cursorFree: boolean;
  playerStunTimer: number;
  playerPoisonTimer: number;
  rationCharges?: number;
  rationMaxCharges?: number;
  rationHealRemainingSec?: number;
  rationHealProgress?: number;
  hitmarkerActive: boolean;
  rearDanger: boolean;
  lookedTarget: LookedTargetInfo | null;
  worldHpBars?: WorldHpBarItem[];
  contextHint: string | null;
  toast: string | null;
  floatingDamages: FloatingDamageItem[];
  coopMarkers: CoopTeammateMarker[];
  coopRoom: {
    code: string;
    planetKey?: string;
    isHost: boolean;
    hostId?: string | null;
    playerCount: number;
    maxPlayers: number;
    status: string;
    brokerLabel?: string;
    pingMs?: number | null;
    members?: Array<{
      playerId: string;
      name: string;
      isHost: boolean;
      isLocal: boolean;
      isDowned?: boolean;
    }>;
    chatMessages: MqttChatMessage[];
  } | null;
  isLocalDowned?: boolean;
  reviveHud?: {
    targetName: string;
    progress: number;
    inRange: boolean;
  } | null;
}

export interface GameHUDProps {
  save: CreatureSaveData;
  hud: HudSnapshot;
  adventureHud: AdventureHudSnapshot | null;
  gameState: 'playing' | 'paused';
  focusMode: boolean;
  muted: boolean;
  isFullscreen: boolean;
  escHoldProgress?: number;
  autoAimEnabled: boolean;
  touchControlsEnabled: boolean;
  isLocalPolygonTest: boolean;
  isCoopActive?: boolean;
  graphicsSettings: GraphicsSettings;
  onChangeGraphicsSettings: (next: GraphicsSettings) => void;
  onTogglePause: () => void;
  onToggleFocusMode: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleCursorMode: () => void;
  onToggleAutoAim: () => void;
  onToggleTouchControls: () => void;
  onToggleReconCam: () => void;
  onCycleMeleeWeapon: () => void;
  onTriggerGuard: () => void;
  onUseRation?: () => void;
  onTriggerInteract: () => void;
  onSquadCommand: (cmd: SquadCommand) => void;
  onCycleFormation: () => void;
  onToggleCombatStance: () => void;
  onIssueTacticalOrder: (kind: TacticalPingKind) => void;
  onEvacuateAdventure: (status?: 'victory' | 'evacuated') => void;
  onAbandonDefeat?: () => void;
  onExitToPolygon?: () => void;
  onSendCoopChat: (text: string) => void;
  onTouchJoystick: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchAttack: () => void;
  onTouchToggleAim: () => void;
  onTouchJump: () => void;
  onTouchRise: (held: boolean) => void;
  onTouchGuard: (held: boolean) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  save,
  hud,
  adventureHud,
  gameState,
  focusMode,
  muted,
  isFullscreen,
  escHoldProgress = 0,
  autoAimEnabled,
  touchControlsEnabled,
  isLocalPolygonTest,
  isCoopActive = false,
  graphicsSettings,
  onChangeGraphicsSettings,
  onTogglePause,
  onToggleFocusMode,
  onToggleMute,
  onToggleFullscreen,
  onToggleCursorMode,
  onToggleAutoAim,
  onToggleTouchControls,
  onToggleReconCam,
  onCycleMeleeWeapon,
  onTriggerGuard,
  onUseRation,
  onTriggerInteract,
  onSquadCommand,
  onCycleFormation,
  onToggleCombatStance,
  onIssueTacticalOrder,
  onEvacuateAdventure,
  onAbandonDefeat,
  onExitToPolygon,
  onSendCoopChat,
  onTouchJoystick,
  onTouchLook,
  onTouchAttack,
  onTouchToggleAim,
  onTouchJump,
  onTouchRise,
  onTouchGuard,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [coopPanelOpen, setCoopPanelOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.playerXp / Math.max(1, hud.playerNextXp)) * 100));

  const meleeWeapon = WEAPONS_BY_ID[hud.meleeWeaponId] ?? WEAPONS_BY_ID['melee_energy_blade'];
  const rangedWeapon = WEAPONS_BY_ID[hud.rangedWeaponId] ?? WEAPONS_BY_ID['ranged_plasma'];
  const ammoType = getAmmoTypeForWeapon(rangedWeapon.id);
  const ammoRule = AMMO_RULES[ammoType];
  const ammoCount = hud.ammo[ammoType] ?? 0;

  const modalOpen = gameState === 'paused' || graphicsOpen;
  const graphicsPresetShortLabel = useMemo(
    () =>
      graphicsSettings.preset === 'custom'
        ? 'Свои'
        : GRAPHICS_PRESETS[graphicsSettings.preset]?.label ?? 'Средние',
    [graphicsSettings.preset]
  );

  const squadCommands: { id: SquadCommand; key: string; label: string }[] = [
    { id: 'follow', key: '1', label: 'За мной' },
    { id: 'attack', key: '2', label: 'Атака' },
    { id: 'hold', key: '4', label: 'Оборона' },
    { id: 'heal', key: '5', label: 'Лечение' },
  ];

  const stanceInfo = COMBAT_STANCE_LABELS[hud.squadCombatStance];
  const gActive = hud.guardActiveSec;
  const gCd = hud.guardCooldownSec;
  const isInvuln = gActive > 0.02 || hud.isGuarding;
  const isGuardCooling = !isInvuln && gCd > 0.05;

  return (
    <div className="fixed inset-0 pointer-events-none z-20 select-none">
      {/* Low HP vignette */}
      {hpPct < 30 && gameState === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 50% 50%, transparent 55%, rgba(185, 28, 28, 0.42) 100%)',
          }}
        />
      )}

      {/* Floating World HP Bars Above Wounded Mobs (Screen-Space Projection) */}
      {gameState === 'playing' && !modalOpen && hud.worldHpBars && hud.worldHpBars.length > 0 && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-14">
          {hud.worldHpBars.map((bar) => {
            const pct = Math.max(0, Math.min(100, Math.round((bar.hp / Math.max(1, bar.maxHp)) * 100)));
            return (
              <div
                key={bar.id}
                data-testid="world-mob-hp-bar"
                className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
                style={{ left: `${bar.x}px`, top: `${bar.y}px` }}
              >
                <div
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold leading-tight whitespace-nowrap shadow-md border ${
                    bar.isMiniBoss
                      ? 'bg-[#201206]/92 border-amber-400/70 text-amber-200'
                      : 'bg-[#17090d]/90 border-rose-400/45 text-rose-100'
                  }`}
                >
                  {bar.name}{' '}
                  <span className="font-mono-num text-[8px] opacity-85">
                    {bar.hp}/{bar.maxHp}
                  </span>
                </div>
                <div
                  className={`mt-0.5 h-1.5 rounded-full bg-black/75 border border-white/20 overflow-hidden shadow ${
                    bar.isMiniBoss ? 'w-20' : 'w-14'
                  }`}
                >
                  <div
                    className={`h-full rounded-full ${
                      bar.isMiniBoss
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                        : 'bg-gradient-to-r from-rose-600 to-rose-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Damage Numbers */}
      {gameState === 'playing' && !modalOpen && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-15">
          {hud.floatingDamages.map((fd) => (
            <div
              key={fd.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 font-display text-sm font-extrabold drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
              style={{
                left: `${fd.x}px`,
                top: `${fd.y}px`,
                color: fd.color,
                opacity: fd.alpha,
              }}
            >
              {fd.text}
            </div>
          ))}
        </div>
      )}

      {/* Co-op Teammate Overhead Nameplates */}
      {gameState === 'playing' && !modalOpen && hud.coopMarkers.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-15">
          {hud.coopMarkers.map((m) => {
            const allyPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
            const isDowned = Boolean(m.isDowned);
            if (m.onScreen) {
              return (
                <div
                  key={m.playerId}
                  data-testid={`coop-marker-${m.playerId}`}
                  className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
                  style={{ left: `${m.x}px`, top: `${m.y}px` }}
                >
                  <div
                    className={`rounded-lg px-2 py-0.5 border shadow-md text-[10px] font-bold whitespace-nowrap ${
                      isDowned
                        ? 'bg-rose-950/92 border-amber-400/80 text-amber-200 animate-pulse'
                        : 'bg-[#071c23]/88 border-sky-400/55 text-sky-100'
                    }`}
                  >
                    {isDowned ? `⚠ ${m.name} · РАНЕН` : m.name}
                  </div>
                  {isDowned ? (
                    <div className="mt-0.5 rounded bg-amber-950/90 border border-amber-400/60 px-1.5 py-0.2 text-[9px] font-bold text-amber-200 whitespace-nowrap">
                      {m.distance <= 5 ? '[E] Поднять (1.5с)' : `${Math.round(m.distance)}м · нужна помощь`}
                    </div>
                  ) : (
                    <div className="mt-0.5 w-16 h-1.5 rounded-full bg-black/65 border border-white/15 overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${allyPct}%` }} />
                    </div>
                  )}
                </div>
              );
            }
            return (
              <div
                key={m.playerId}
                data-testid={`coop-marker-${m.playerId}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-bold shadow-lg ${
                  isDowned
                    ? 'bg-rose-950/94 border-amber-400/85 text-amber-200 animate-pulse'
                    : 'bg-[#071c23]/92 border-sky-400/65 text-sky-100'
                }`}
                style={{ left: `${m.x}px`, top: `${m.y}px` }}
              >
                <span
                  className={`inline-block ${isDowned ? 'text-amber-300' : 'text-sky-300'}`}
                  style={{ transform: `rotate(${m.angleDeg}deg)` }}
                >
                  ➤
                </span>
                <span className="max-w-[78px] truncate">
                  {isDowned ? `⚠ ${m.name}` : m.name}
                </span>
                <span className={`font-mono-num text-[9px] ${isDowned ? 'text-amber-300' : 'text-sky-300/90'}`}>
                  {Math.round(m.distance)}м
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* CO-OP TEAMMATE REVIVE HOLD PROGRESS BAR ([E] 1.5s) */}
      {gameState === 'playing' && !modalOpen && hud.reviveHud && !hud.isLocalDowned && (
        <div
          data-testid="coop-revive-bar"
          className="fixed bottom-[172px] left-1/2 -translate-x-1/2 z-30 pointer-events-none flex flex-col items-center gap-1.5 rounded-xl bg-[#071c23]/92 border border-emerald-400/65 px-4 py-2 shadow-xl backdrop-blur-sm"
        >
          <div className="text-[11px] font-bold text-emerald-200 whitespace-nowrap">
            {hud.reviveHud.progress > 0.02
              ? `Поднятие напарника: ${hud.reviveHud.targetName}…`
              : `Удерживайте [E] (1.5с), чтобы поднять ${hud.reviveHud.targetName}`}
          </div>
          <div className="w-52 h-2 rounded-full bg-black/60 border border-white/15 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-75"
              style={{ width: `${Math.max(4, Math.round(hud.reviveHud.progress * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* CO-OP LOCAL DOWNED («РАНЕН») OVERLAY WITH ABANDON OPTION */}
      {gameState === 'playing' && !modalOpen && hud.isLocalDowned && (
        <div
          data-testid="coop-downed-overlay"
          className="fixed bottom-[132px] left-1/2 -translate-x-1/2 z-35 pointer-events-auto flex flex-col items-center gap-2 rounded-2xl bg-[#1f0a10]/94 border border-rose-400/75 px-5 py-3.5 text-center shadow-2xl backdrop-blur-sm max-w-[380px]"
        >
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            ⚠ Вы ранены — движение и бой недоступны
          </div>
          <div className="text-[11px] text-rose-100/90 leading-snug">
            Дождитесь напарника (удержание <span className="font-bold text-emerald-300">[E] 1.5с</span> поднимет вас с 40% HP) или покиньте бой.
          </div>
          {onAbandonDefeat && (
            <button
              type="button"
              data-testid="coop-abandon-defeat-btn"
              onClick={onAbandonDefeat}
              className="mt-0.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 border border-rose-300/60 px-3.5 py-1.5 text-[11px] font-bold text-white shadow cursor-pointer transition-colors"
            >
              Покинуть бой (поражение)
            </button>
          )}
        </div>
      )}

      {/* AIM RETICLE */}
      {gameState === 'playing' && !modalOpen && !hud.cursorFree && (
        <div
          data-testid="aim-reticle"
          className={`fixed left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center transition-[top] duration-150 ${
            hud.isAiming ? 'top-1/2' : 'top-[42%]'
          }`}
        >
          <div
            className={`relative flex items-center justify-center transition-all duration-150 ${
              hud.isAiming ? 'w-11 h-11' : 'w-4 h-4'
            }`}
          >
            {hud.isAiming ? (
              <div className="relative w-10 h-10 rounded-full border-2 border-amber-300/95 flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.55)]">
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-amber-200" />
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-amber-200" />
                <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 h-0.5 w-2 bg-amber-200" />
                <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 h-0.5 w-2 bg-amber-200" />
                <div className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_#fde047]" />
              </div>
            ) : (
              <div className="w-2 h-2 rounded-full border border-white/80 bg-white/40 shadow-[0_0_5px_rgba(0,0,0,0.9)]" />
            )}
            {hud.hitmarkerActive && (
              <div className="absolute inset-0 flex items-center justify-center text-rose-400 font-black text-base drop-shadow">
                ✕
              </div>
            )}
          </div>
          {hud.isAiming && (
            <div className="mt-1 rounded bg-black/65 border border-amber-300/40 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 tracking-wide">
              ЛКМ · выстрел
            </div>
          )}

          {hud.lookedTarget && (
            <div
              data-testid="look-target-badge"
              className={`absolute bottom-full mb-3 min-w-[168px] rounded-xl border px-3 py-1.5 text-center shadow-xl ${
                hud.lookedTarget.isHostile
                  ? 'bg-[#19090f]/94 border-rose-400/60'
                  : 'bg-[#08191e]/92 border-emerald-400/35'
              }`}
            >
              <div className="text-[11px] font-extrabold whitespace-nowrap" style={{ color: hud.lookedTarget.color }}>
                {hud.lookedTarget.title}
                {hud.lookedTarget.interactKey && (
                  <span className="ml-1.5 rounded bg-amber-400 px-1 py-0.5 text-[9px] text-slate-950 font-extrabold">
                    {hud.lookedTarget.interactKey}
                  </span>
                )}
              </div>
              {hud.lookedTarget.subtitle && (
                <div className="text-[9px] font-semibold text-stone-300/90 whitespace-nowrap">
                  {hud.lookedTarget.subtitle}
                </div>
              )}
              {hud.lookedTarget.hpPct !== undefined && (
                <div className="mt-1">
                  <div className="h-1.5 w-36 mx-auto rounded-full bg-black/65 border border-white/15 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        hud.lookedTarget.isHostile
                          ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-300'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.lookedTarget.hpPct))}%` }}
                    />
                  </div>
                  {hud.lookedTarget.hp !== undefined && hud.lookedTarget.maxHp !== undefined && (
                    <div className="mt-0.5 font-mono-num text-[9px] font-bold text-stone-200/90">
                      {hud.lookedTarget.hp} / {hud.lookedTarget.maxHp} HP
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Target Plate fallback when cursor is free & hostile was recently attacked */}
      {gameState === 'playing' && !modalOpen && hud.cursorFree && hud.lookedTarget?.isHostile && (
        <div
          data-testid="look-target-badge"
          className="fixed top-24 left-1/2 -translate-x-1/2 z-25 min-w-[180px] rounded-xl bg-[#19090f]/94 border border-rose-400/60 px-3 py-1.5 text-center shadow-xl pointer-events-none"
        >
          <div className="text-[11px] font-extrabold whitespace-nowrap" style={{ color: hud.lookedTarget.color }}>
            {hud.lookedTarget.title}
          </div>
          {hud.lookedTarget.subtitle && (
            <div className="text-[9px] font-semibold text-stone-300/90 whitespace-nowrap">
              {hud.lookedTarget.subtitle}
            </div>
          )}
          {hud.lookedTarget.hpPct !== undefined && (
            <div className="mt-1">
              <div className="h-1.5 w-36 mx-auto rounded-full bg-black/65 border border-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400"
                  style={{ width: `${Math.max(0, Math.min(100, hud.lookedTarget.hpPct))}%` }}
                />
              </div>
              {hud.lookedTarget.hp !== undefined && hud.lookedTarget.maxHp !== undefined && (
                <div className="mt-0.5 font-mono-num text-[9px] font-bold text-stone-200/90">
                  {hud.lookedTarget.hp} / {hud.lookedTarget.maxHp} HP
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rear Danger Warning */}
      {hud.rearDanger && gameState === 'playing' && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 rounded-lg bg-rose-900/92 border border-rose-400/60 px-2.5 py-1 text-[11px] font-bold text-rose-100 flex items-center gap-1.5 shadow-lg">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
          <span>Угроза со спины!</span>
        </div>
      )}

      {/* Free Cursor Indicator */}
      {hud.cursorFree && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="cursor-mode-banner"
          className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl bg-sky-950/94 border border-sky-400/55 px-3 py-1 text-[11px] font-semibold text-sky-100 shadow-lg"
        >
          <MousePointer className="w-3.5 h-3.5 text-sky-300" />
          <span>Режим курсора</span>
          <button
            type="button"
            onClick={onToggleCursorMode}
            className="rounded-md bg-sky-400 hover:bg-sky-300 px-2 py-0.5 text-[10px] font-bold text-slate-950 cursor-pointer"
          >
            Обзор [Alt]
          </button>
        </div>
      )}

      {/* TOP-CENTER: MISSION OBJECTIVE, MULTI-PHASE BOSS BAR, SAFARI WAVES & VICTORY BANNER */}
      {adventureHud && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="adventure-quest-hud"
          className="fixed top-2.5 left-1/2 -translate-x-1/2 z-20 w-[330px] sm:w-[440px] space-y-1.5 pointer-events-none"
        >
          <div className="rounded-xl bg-[#071822]/94 border border-sky-400/45 px-3 py-2 shadow-2xl">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-display font-extrabold text-sky-200 truncate">
                {adventureHud.planetTitle}
              </span>
              <span className="shrink-0 font-mono-num text-[10px] font-bold text-amber-200">
                {adventureHud.gravity.toFixed(2)}g · Ур.{adventureHud.difficulty}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-200">
              <span className="truncate font-semibold">{adventureHud.objectiveLabel}</span>
              <span className="shrink-0 font-mono-num text-[10px] text-sky-300">
                {adventureHud.objectiveProgress}/{adventureHud.objectiveTarget} · Корабль: {Math.round(adventureHud.distToDropship)}м
              </span>
            </div>
            {adventureHud.mechanicsTag && (
              <div className="mt-0.5 text-[9px] font-semibold text-sky-300/80 truncate">
                {adventureHud.mechanicsTag}
              </div>
            )}
          </div>

          {escHoldProgress > 0.02 && (
            <div
              data-testid="esc-hold-indicator"
              className="mx-auto w-64 rounded-xl bg-[#07161c]/95 border border-amber-300/60 px-3 py-1.5 shadow-2xl pointer-events-none"
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-amber-100 mb-1">
                <span>Удерживайте Esc — выход из полного экрана</span>
                <span className="font-mono-num text-amber-300">
                  {Math.round(escHoldProgress * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-black/60 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(Math.min(1, escHoldProgress) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {adventureHud.lavaWarning && (
            <div
              data-testid="adventure-lava-warning"
              className={`rounded-xl px-3 py-1.5 shadow-xl border text-[11px] font-extrabold flex items-center justify-between gap-2 ${
                adventureHud.lavaWarning.isDangerous
                  ? 'bg-red-950/95 border-orange-400 text-orange-100'
                  : 'bg-amber-950/95 border-amber-400/80 text-amber-100'
              }`}
            >
              <span className="truncate">{adventureHud.lavaWarning.text}</span>
              <span className="font-mono-num text-[10px] shrink-0 text-amber-300">
                {Math.round(adventureHud.lavaWarning.progress * 100)}%
              </span>
            </div>
          )}

          {adventureHud.windHud && (
            <div
              data-testid="adventure-wind-hud"
              className={`rounded-xl px-3 py-1.5 shadow-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                adventureHud.windHud.active
                  ? 'bg-sky-950/95 border-cyan-300 text-cyan-100'
                  : 'bg-slate-900/94 border-sky-400/50 text-sky-200'
              }`}
            >
              <span>
                {adventureHud.windHud.active ? '🌪 УРАГАН' : '💨 Скоро порыв'}:{' '}
                <span className="text-amber-200">{adventureHud.windHud.directionLabel}</span>
              </span>
              <span className="font-mono-num text-[10px] shrink-0">
                {adventureHud.windHud.sheltered
                  ? 'За укрытием ✓'
                  : `${adventureHud.windHud.secondsRemaining.toFixed(1)}с`}
              </span>
            </div>
          )}

          {adventureHud.valveHoldHud && (
            <div
              data-testid="adventure-valve-hud"
              className="rounded-xl bg-[#0b1f29]/95 border border-cyan-400/65 px-3 py-1.5 shadow-xl"
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-cyan-100 mb-1">
                <span>Удерживайте [E] · {adventureHud.valveHoldHud.label}</span>
                <span className="font-mono-num">{Math.round(adventureHud.valveHoldHud.progress * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-cyan-400 transition-all duration-75"
                  style={{ width: `${Math.round(adventureHud.valveHoldHud.progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {adventureHud.colosseumWaveHud && (
            <div
              data-testid="adventure-colosseum-wave-hud"
              className="rounded-xl bg-[#1f1308]/94 border border-amber-400/60 px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="font-extrabold text-amber-200">
                ⚔ Колизей · Волна {adventureHud.colosseumWaveHud.wave}/{adventureHud.colosseumWaveHud.totalWaves}
              </span>
              <span className="font-mono-num text-[10px] font-bold text-rose-300 shrink-0">
                Врагов: {adventureHud.colosseumWaveHud.aliveCount}
              </span>
            </div>
          )}

          {adventureHud.safariWaveHud && (
            <div
              data-testid="adventure-safari-wave-hud"
              className="rounded-xl bg-[#1a1207]/94 border border-amber-400/55 px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="font-extrabold text-amber-200">
                Волна врагов #{adventureHud.safariWaveHud.waveNumber} · Осталось:{' '}
                <span className="font-mono-num text-rose-300">{adventureHud.safariWaveHud.aliveCount}</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-100/90 shrink-0">
                След. волна: {Math.max(0, Math.ceil(adventureHud.safariWaveHud.nextWaveInSec))}с
              </span>
            </div>
          )}

          {hud.playerStunTimer > 0.05 && (
            <div
              data-testid="adventure-stun-badge"
              className="rounded-xl bg-amber-500/95 border border-yellow-200 px-3 py-1.5 text-center text-xs font-extrabold text-slate-950 shadow-2xl animate-pulse"
            >
              ОГЛУШЁН · {hud.playerStunTimer.toFixed(1)}с
            </div>
          )}

          {adventureHud.objectiveCompleted && (
            <div
              data-testid="adventure-victory-banner"
              className="pointer-events-auto rounded-xl bg-emerald-950/95 border border-emerald-400/75 px-3 py-2 shadow-2xl flex items-center justify-between gap-2"
            >
              <span className="text-[11px] font-extrabold text-emerald-200">
                Миссия выполнена! Вернитесь к кораблю [E]
              </span>
              <button
                type="button"
                data-testid="adventure-instant-orbit-btn"
                onClick={() => onEvacuateAdventure('victory')}
                className="rounded-lg bg-emerald-400 hover:bg-emerald-300 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer shrink-0"
              >
                На орбиту сейчас
              </button>
            </div>
          )}
        </div>
      )}

      {/* LABYRINTH FOG-OF-WAR MINIMAP */}
      {adventureHud?.labyrinthMinimap && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="adventure-labyrinth-minimap"
          className="fixed bottom-16 right-3 z-20 rounded-xl bg-[#07131c]/94 border border-sky-400/45 p-2 shadow-2xl pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2 text-[9px] font-bold text-sky-200 mb-1">
            <span>Карта лабиринта</span>
            <span className="font-mono-num text-amber-200">
              {adventureHud.labyrinthMinimap.exploredCount}/{adventureHud.labyrinthMinimap.totalOpenCells}
            </span>
          </div>
          <div
            className="grid gap-[1px] bg-slate-950 p-[2px] rounded-md border border-white/10"
            style={{
              gridTemplateColumns: `repeat(${adventureHud.labyrinthMinimap.gridSize}, 8px)`,
              gridTemplateRows: `repeat(${adventureHud.labyrinthMinimap.gridSize}, 8px)`,
            }}
          >
            {Array.from(adventureHud.labyrinthMinimap.cells).map((cell, idx) => {
              const gSize = adventureHud.labyrinthMinimap!.gridSize;
              const cx = idx % gSize;
              const rz = Math.floor(idx / gSize);
              const isPlayer =
                cx === adventureHud.labyrinthMinimap!.playerCol &&
                rz === adventureHud.labyrinthMinimap!.playerRow;
              let bg = 'bg-slate-950/90';
              if (cell === '#') bg = 'bg-slate-600/90';
              else if (cell === '.') bg = 'bg-sky-900/80';
              else if (cell === 'K') bg = 'bg-amber-400';
              else if (cell === 'V') bg = 'bg-cyan-400';
              else if (cell === 'D') bg = 'bg-emerald-400';
              return (
                <div
                  key={`${cx}_${rz}`}
                  className={`w-[8px] h-[8px] rounded-[1px] ${isPlayer ? 'bg-white ring-1 ring-rose-400' : bg}`}
                />
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between text-[8px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />Вы
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-sm bg-amber-400 inline-block" />Ключ
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-sm bg-cyan-400 inline-block" />Зал
            </span>
          </div>
        </div>
      )}

      {/* TOP-LEFT PURE COMBAT VITALS PANEL (HP, Stamina, Level/XP, Guard Shield, Squad HP) */}
      <div
        data-testid="combat-vitals-panel"
        className="pointer-events-auto fixed top-2.5 left-2.5 sm:top-3 sm:left-3 w-[156px] sm:w-[196px] rounded-xl bg-[#0a1e24]/92 border border-white/15 p-2 text-stone-100 shadow-lg"
      >
        <div className="flex items-center justify-between gap-1.5 mb-1.5">
          <span className="text-[11px] font-display font-bold text-teal-200 truncate">{save.species}</span>
          <span className="font-mono-num text-[10px] font-bold text-sky-300 shrink-0">Ур.{hud.playerLevel}</span>
        </div>

        <div className="space-y-1.5">
          <div>
            <div className="flex justify-between text-[10px] font-semibold">
              <span className="text-emerald-300">HP</span>
              <span className="font-mono-num text-stone-200">
                {Math.round(hud.hp)}/{Math.round(hud.maxHp)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
              <div
                className={`h-full rounded-full transition-all ${hpPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-semibold">
              <span className="text-amber-300">Силы</span>
              <span className="font-mono-num text-stone-200">
                {Math.round(hud.stamina)}/{Math.round(hud.maxStamina)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
              <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${stamPct}%` }} />
            </div>
          </div>

          <div data-testid="hud-xp-bar">
            <div className="flex justify-between text-[9px] font-semibold leading-tight">
              <span className="text-sky-300">Опыт</span>
              <span className="font-mono-num text-stone-400">
                {Math.round(hud.playerXp)}/{Math.round(hud.playerNextXp)}
              </span>
            </div>
            <div className="h-1 rounded-full bg-white/10 overflow-hidden mt-0.5">
              <div className="h-full rounded-full bg-sky-400 transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>

        {!focusMode && (
          <>
            {/* Guard Shield [X] */}
            <button
              type="button"
              data-testid="hud-guard-badge"
              data-active={isInvuln ? 'true' : 'false'}
              data-cooldown={isGuardCooling ? 'true' : 'false'}
              disabled={isGuardCooling || isInvuln}
              onClick={onTriggerGuard}
              title="Защита (X): неуязвимость 1 сек · перезарядка 6 сек"
              className={`mt-2 w-full rounded-lg border px-2 py-1 text-[10px] font-bold flex items-center justify-between transition ${
                isInvuln
                  ? 'bg-sky-500/40 border-sky-300 text-sky-50 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                  : isGuardCooling
                    ? 'bg-white/5 border-white/10 text-stone-400 cursor-not-allowed'
                    : 'bg-sky-500/14 border-sky-400/35 text-sky-100 hover:bg-sky-500/25 cursor-pointer'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <HudActionIcon
                  kind="shield"
                  size={12}
                  className={isInvuln ? 'text-white' : isGuardCooling ? 'text-stone-500' : 'text-sky-300'}
                />
                {isInvuln ? 'НЕУЯЗВИМ!' : 'Щит [X]'}
              </span>
              <span className="font-mono-num text-[9px] text-sky-300">
                {isInvuln ? `${gActive.toFixed(1)}с` : isGuardCooling ? `КД ${gCd.toFixed(1)}с` : '1с'}
              </span>
            </button>

            {/* Hero-only Gradual Healing Food Ration [C] */}
            {(() => {
              const rCharges = hud.rationCharges ?? 1;
              const rMax = hud.rationMaxCharges ?? 1;
              const rRem = hud.rationHealRemainingSec ?? 0;
              const rActive = rRem > 0.05;
              const rDisabled = !rActive && rCharges <= 0;
              return (
                <button
                  type="button"
                  data-testid="ration-heal-btn"
                  data-charges={rCharges}
                  data-max-charges={rMax}
                  disabled={rDisabled}
                  onClick={() => onUseRation?.()}
                  title="Еда [C]: постепенное лечение только героя (+48% HP за 5с)"
                  className={`mt-1 w-full rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                    rActive
                      ? 'bg-emerald-500/35 border-emerald-300 text-emerald-50 shadow-[0_0_12px_rgba(52,211,153,0.45)]'
                      : rDisabled
                        ? 'bg-white/5 border-white/10 text-stone-500 cursor-not-allowed'
                        : 'bg-emerald-500/14 border-emerald-400/35 text-emerald-100 hover:bg-emerald-500/25 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden="true">🍖</span>
                      <span>{rActive ? 'Лечение…' : `Еда ${rCharges}/${rMax} [C]`}</span>
                    </span>
                    {rActive && (
                      <span className="font-mono-num text-[9px] text-emerald-200">
                        +HP {rRem.toFixed(1)}с
                      </span>
                    )}
                  </div>
                  {rActive && (
                    <div className="mt-1 h-1 w-full rounded-full bg-black/45 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-300 transition-all duration-100"
                        style={{ width: `${Math.round((hud.rationHealProgress ?? 0) * 100)}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })()}

            {(hud.playerPoisonTimer > 0.05 || hud.playerStunTimer > 0.05) && (
              <div className="mt-1 flex flex-col gap-1">
                {hud.playerStunTimer > 0.05 && (
                  <div className="w-full rounded-lg bg-amber-500/30 border border-amber-300/70 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 flex items-center justify-between">
                    <span>Оглушение</span>
                    <span className="font-mono-num">{hud.playerStunTimer.toFixed(1)}с</span>
                  </div>
                )}
                {hud.playerPoisonTimer > 0.05 && (
                  <div className="w-full rounded-lg bg-emerald-600/35 border border-emerald-400/70 px-2 py-0.5 text-[10px] font-extrabold text-emerald-100 flex items-center justify-between">
                    <span>Отравление</span>
                    <span className="font-mono-num">{Math.ceil(hud.playerPoisonTimer)}с</span>
                  </div>
                )}
              </div>
            )}

            {/* Compact Squad Status */}
            {hud.squadMembers.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-white/10 space-y-1">
                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-teal-300/90">
                  <span>Отряд</span>
                  <span className="font-mono-num">
                    {hud.aliveSquadCount}/{hud.totalSquadCount}
                  </span>
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                  {hud.squadMembers.map((m) => {
                    const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
                    return (
                      <div key={m.id} className={`text-[9px] ${m.alive ? '' : 'opacity-45'}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-semibold text-stone-200">
                            {m.isCommander ? '★ ' : ''}
                            {m.name}
                          </span>
                          <span className="shrink-0 font-mono-num text-stone-400">
                            {m.alive ? `${Math.round(m.hp)}` : 'Падш.'}
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-white/10 overflow-hidden mt-0.5">
                          <div
                            className={`h-full rounded-full ${
                              !m.alive ? 'bg-slate-600' : m.isCommander ? 'bg-amber-400' : 'bg-teal-400'
                            }`}
                            style={{ width: `${m.alive ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* TOP-RIGHT BAR: Return to Orbit + Co-op Room + Cursor + Fullscreen + Settings + Pause */}
      <div
        data-testid="hud-top-right-bar"
        className="pointer-events-auto fixed top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 flex items-center gap-1 flex-wrap justify-end max-w-[calc(100vw-170px)] sm:max-w-none"
      >
        <button
          type="button"
          data-testid="adventure-evac-btn"
          onClick={() => onEvacuateAdventure(adventureHud?.objectiveCompleted ? 'victory' : 'evacuated')}
          className="flex items-center gap-1 rounded-xl bg-sky-950/94 hover:bg-sky-900 border border-sky-400/60 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-100 shadow-lg cursor-pointer transition"
        >
          <Rocket className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          <span>{adventureHud?.objectiveCompleted ? 'На орбиту (Победа)' : 'На орбиту'}</span>
        </button>

        {isLocalPolygonTest && onExitToPolygon && (
          <button
            type="button"
            data-testid="adventure-polygon-exit-btn"
            onClick={onExitToPolygon}
            className="rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/50 px-2 py-1.5 text-[11px] font-bold text-amber-100 shadow-lg cursor-pointer transition"
          >
            Полигон
          </button>
        )}

        {!focusMode && hud.coopRoom && (
          <button
            type="button"
            data-testid="coop-hud-pill"
            onClick={() => {
              setCoopPanelOpen((o) => !o);
              setToolsOpen(false);
            }}
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold shadow-lg cursor-pointer transition ${
              coopPanelOpen
                ? 'bg-sky-400 text-slate-950 border-sky-200'
                : 'bg-sky-950/92 border-sky-400/50 hover:border-sky-300 text-sky-100'
            }`}
          >
            {hud.coopRoom.isHost ? (
              <Crown className={`w-3.5 h-3.5 shrink-0 ${coopPanelOpen ? 'text-slate-950' : 'text-amber-300'}`} />
            ) : (
              <Users className={`w-3.5 h-3.5 shrink-0 ${coopPanelOpen ? 'text-slate-950' : 'text-sky-300'}`} />
            )}
            <span className="font-mono-num">#{hud.coopRoom.code}</span>
            <span className="opacity-40">·</span>
            <span className="font-mono-num">{hud.coopRoom.playerCount}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="cursor-mode-btn"
          onClick={onToggleCursorMode}
          aria-label="Курсор мыши (Alt)"
          title="Курсор мыши (Alt)"
          className={`hidden sm:inline-flex rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
            hud.cursorFree
              ? 'bg-sky-400 text-slate-950 border-sky-200'
              : 'bg-[#0a1e24]/90 border-white/15 text-sky-200 hover:bg-[#13323b]'
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="hud-fullscreen-btn"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Выйти из полного экрана' : 'Полный экран'}
          title={isFullscreen ? 'Выйти из полного экрана' : 'Полный экран'}
          className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
            isFullscreen
              ? 'bg-sky-400 text-slate-950 border-sky-200'
              : 'bg-[#0a1e24]/90 border-white/15 text-sky-200 hover:bg-[#13323b]'
          }`}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        {focusMode ? (
          <button
            type="button"
            data-testid="focus-mode-btn"
            onClick={onToggleFocusMode}
            aria-label="Показать интерфейс (U)"
            className="rounded-xl bg-amber-400 text-slate-950 border border-amber-200 p-1.5 shadow-lg cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            data-testid="hud-tools-toggle"
            onClick={() => {
              setToolsOpen((o) => !o);
              setCoopPanelOpen(false);
            }}
            aria-label="Настройки"
            title="Настройки экрана, звука и графики"
            className={`rounded-xl border p-1.5 shadow-lg cursor-pointer transition ${
              toolsOpen
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#0a1e24]/90 border-white/15 text-stone-200 hover:bg-[#13323b]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          data-testid="hud-pause-btn"
          onClick={onTogglePause}
          aria-label={isCoopActive ? 'Меню' : 'Пауза'}
          title={isCoopActive ? 'Меню (Esc — мир не на паузе)' : 'Пауза (Esc)'}
          className="rounded-xl bg-[#0a1e24]/90 border border-white/15 p-1.5 text-stone-100 hover:bg-[#13323b] shadow-lg cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* COMPACT CO-OP HUD PLATE (Room 10-99, Status, Ping, Allies on Planet with Host tag) */}
      {!focusMode && hud.coopRoom && (
        <div
          data-testid="coop-hud-plate"
          className="pointer-events-auto fixed top-12 right-3 z-20 w-[212px] rounded-xl bg-[#071820]/92 border border-sky-400/40 px-2.5 py-2 text-stone-100 shadow-xl space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5 text-[10px]">
            <div className="flex items-center gap-1.5 font-bold text-sky-100 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hud.coopRoom.status === 'connected'
                    ? 'bg-emerald-400'
                    : hud.coopRoom.status === 'connecting' || hud.coopRoom.status === 'reconnecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-400'
                }`}
              />
              <span className="truncate">
                Комната <span className="font-mono-num text-amber-300">#{hud.coopRoom.code}</span>
              </span>
            </div>
            <div className="flex items-center gap-1 font-mono-num text-[9px] text-sky-200/90 shrink-0">
              <span>
                {hud.coopRoom.status === 'connected'
                  ? 'Онлайн'
                  : hud.coopRoom.status === 'connecting'
                    ? 'Подкл…'
                    : hud.coopRoom.status === 'reconnecting'
                      ? 'Повтор…'
                      : 'Офлайн'}
              </span>
              {typeof hud.coopRoom.pingMs === 'number' && hud.coopRoom.status === 'connected' && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-emerald-300">{hud.coopRoom.pingMs}мс</span>
                </>
              )}
            </div>
          </div>

          <div
            data-testid="coop-hud-members"
            className="space-y-0.5 border-t border-white/10 pt-1 text-[10px]"
          >
            {(hud.coopRoom.members && hud.coopRoom.members.length > 0
              ? hud.coopRoom.members
              : [
                  {
                    playerId: 'local',
                    name: save.species,
                    isHost: hud.coopRoom.isHost,
                    isLocal: true,
                  },
                ]
            ).map((member) => (
              <div
                key={member.playerId}
                className="flex items-center justify-between gap-1.5 leading-tight"
              >
                <span
                  className={`truncate ${
                    member.isDowned
                      ? 'font-bold text-amber-300'
                      : member.isLocal
                        ? 'font-bold text-white'
                        : 'text-sky-100/90'
                  }`}
                >
                  {member.name}
                  {member.isLocal ? ' (Вы)' : ''}
                </span>
                <div className="shrink-0 flex items-center gap-1">
                  {member.isDowned && (
                    <span className="inline-flex items-center rounded bg-rose-500/25 border border-rose-400/60 px-1 py-0.2 text-[8px] font-extrabold uppercase text-rose-200">
                      Ранен
                    </span>
                  )}
                  {member.isHost && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 border border-amber-300/50 px-1 py-0.2 text-[8px] font-extrabold uppercase text-amber-200">
                      <Crown className="w-2.5 h-2.5" />
                      Хост
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CO-OP CHAT POPOVER (when mission.room is active) */}
      {coopPanelOpen && hud.coopRoom && !focusMode && gameState === 'playing' && (
        <div
          data-testid="coop-room-popover"
          className="pointer-events-auto fixed top-12 right-[232px] z-30 w-[264px] rounded-xl bg-[#0a1e24]/96 border border-sky-400/45 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div>
              <div className="font-bold text-sky-200">
                Высадка · Комната <span className="font-mono-num text-amber-300">#{hud.coopRoom.code}</span>
              </div>
              <div className="text-[10px] text-stone-400">
                {hud.coopRoom.playerCount}/{hud.coopRoom.maxPlayers} · {hud.coopRoom.status}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCoopPanelOpen(false)}
              aria-label="Закрыть"
              className="text-stone-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg bg-black/30 p-2 text-[10px]">
            {hud.coopRoom.chatMessages.length === 0 ? (
              <div className="text-stone-500 text-center py-1.5">Чат высадки пуст</div>
            ) : (
              hud.coopRoom.chatMessages.slice(-8).map((m, idx) => (
                <div key={`${m.ts}-${idx}`} className="leading-snug">
                  <span className="font-bold text-sky-300">{m.name}: </span>
                  <span className="text-stone-200">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              onSendCoopChat(chatInput.trim());
              setChatInput('');
            }}
            className="flex gap-1"
          >
            <input
              type="text"
              maxLength={140}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Сообщение отряду..."
              className="flex-1 rounded-lg bg-black/40 border border-white/15 px-2 py-1 text-[10px] text-white focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Отправить"
              className="rounded-lg bg-sky-400 hover:bg-sky-300 px-2 py-1 text-slate-950 cursor-pointer"
            >
              <Send className="w-3 h-3" />
            </button>
          </form>
        </div>
      )}

      {/* TOOLS POPOVER */}
      {toolsOpen && !focusMode && gameState === 'playing' && (
        <div
          data-testid="hud-tools-popover"
          className="pointer-events-auto fixed top-12 right-3 z-30 w-[240px] rounded-xl bg-[#091c22]/96 border border-white/15 p-3 text-stone-100 shadow-2xl space-y-2 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-[11px] font-bold text-stone-200 flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5 text-amber-300" />
              Настройки
            </span>
            <button
              type="button"
              onClick={() => setToolsOpen(false)}
              aria-label="Закрыть"
              className="text-stone-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="focus-mode-btn"
              onClick={() => {
                setToolsOpen(false);
                onToggleFocusMode();
              }}
              className="rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 py-1.5 px-2 text-[10px] font-semibold text-stone-100 flex items-center justify-center gap-1 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5 text-amber-300" />
              <span>Фокус [U]</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 py-1.5 px-2 text-[10px] font-semibold text-stone-100 flex items-center justify-center gap-1 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
              <span>{muted ? 'Звук ВЫКЛ' : 'Звук ВКЛ'}</span>
            </button>
            <button
              type="button"
              data-testid="hud-graphics-btn"
              onClick={() => {
                setToolsOpen(false);
                setGraphicsOpen(true);
              }}
              className="col-span-2 rounded-lg bg-teal-500/20 hover:bg-teal-500/32 border border-teal-400/40 py-1.5 px-2 text-[10px] font-semibold text-teal-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-300" />
              <span>Графика и FPS: {graphicsPresetShortLabel}</span>
            </button>
            <button
              type="button"
              data-testid="touch-controls-toggle-btn"
              onClick={onToggleTouchControls}
              className={`col-span-2 rounded-lg border py-1.5 px-2 text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                touchControlsEnabled
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                  : 'bg-white/8 hover:bg-white/15 border-white/10 text-stone-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-amber-300" />
              <span>Сенсор: {touchControlsEnabled ? 'ВКЛ' : 'ВЫКЛ'}</span>
            </button>
            <button
              type="button"
              data-testid="auto-aim-toggle-btn"
              onClick={onToggleAutoAim}
              className={`col-span-2 rounded-lg border py-1.5 px-2 text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                autoAimEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-sky-500/25 border-sky-400/60 text-sky-100'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{autoAimEnabled ? 'Автонаведение: ВКЛ' : 'Автонаведение: Ручной'}</span>
            </button>
          </div>
        </div>
      )}

      {/* UNDERWATER OXYGEN BAR (shown when submerged or recovering oxygen) */}
      {gameState === 'playing' &&
        !modalOpen &&
        (hud.isUnderwater || (typeof hud.oxygen === 'number' && hud.oxygen < 99)) && (
          <div
            data-testid="oxygen-bar-hud"
            className={`fixed bottom-[126px] left-1/2 -translate-x-1/2 z-30 w-64 rounded-xl border px-3 py-1.5 shadow-2xl pointer-events-none ${
              hud.oxygenSuffocating
                ? 'bg-rose-950/95 border-rose-400'
                : hud.inBubbleGeyser
                  ? 'bg-cyan-950/95 border-cyan-300'
                  : 'bg-[#07202b]/94 border-cyan-400/55'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-extrabold mb-1">
              <span
                className={
                  hud.oxygenSuffocating
                    ? 'text-rose-200'
                    : hud.inBubbleGeyser
                      ? 'text-cyan-200'
                      : 'text-sky-200'
                }
              >
                {hud.oxygenSuffocating
                  ? '⚠ УДУШЬЕ! Всплывайте!'
                  : hud.inBubbleGeyser
                    ? '🫧 Пузырьковый гейзер · +O₂'
                    : '🫧 Кислород (Пробел ↑ · Ctrl/Shift ↓)'}
              </span>
              <span className="font-mono-num text-cyan-100">{Math.round(hud.oxygen ?? 100)}%</span>
            </div>
            <div className="h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
              <div
                className={`h-full rounded-full transition-all duration-100 ${
                  (hud.oxygen ?? 100) <= 25 ? 'bg-rose-500' : 'bg-cyan-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.oxygen ?? 100))}%` }}
              />
            </div>
          </div>
        )}

      {/* TOAST & CONTEXT HINT */}
      {hud.toast && (
        <div className="fixed bottom-[174px] sm:bottom-[164px] left-1/2 -translate-x-1/2 z-40 max-w-[92vw] sm:max-w-none text-center rounded-xl bg-[#0a1f25]/96 border border-teal-300/40 px-3.5 py-1.5 text-[11px] font-semibold text-teal-100 shadow-xl pointer-events-none">
          {hud.toast}
        </div>
      )}

      {hud.contextHint && !modalOpen && (
        <button
          type="button"
          data-testid="context-hint-btn"
          onClick={onTriggerInteract}
          className="pointer-events-auto fixed bottom-[92px] left-1/2 -translate-x-1/2 rounded-xl bg-amber-400/95 hover:bg-amber-300 px-3.5 py-1 text-xs font-bold text-slate-950 shadow-xl cursor-pointer"
        >
          {hud.contextHint}
        </button>
      )}

      {/* TACTICAL ORDERS BAR (F1/F2/F3) */}
      {!focusMode && gameState === 'playing' && !modalOpen && (
        <div
          data-testid="tactical-orders-bar"
          className="pointer-events-auto fixed bottom-[52px] left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-xl bg-[#0a1e24]/88 border border-white/12 px-2 py-0.5 shadow-md text-[10px] whitespace-nowrap"
        >
          <button
            type="button"
            data-testid="tactical-f1-btn"
            onClick={() => onIssueTacticalOrder('focus')}
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'focus'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-amber-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F1</span>
            <HudActionIcon kind="target" size={12} />
            <span>Цель</span>
          </button>
          <button
            type="button"
            data-testid="tactical-f2-btn"
            onClick={() => onIssueTacticalOrder('guard')}
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'guard'
                ? 'bg-sky-400 text-slate-950 font-bold'
                : 'text-sky-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F2</span>
            <HudActionIcon kind="shield" size={12} />
            <span>Оборона</span>
          </button>
          <button
            type="button"
            data-testid="tactical-f3-btn"
            onClick={() => onIssueTacticalOrder('assault')}
            className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer transition flex items-center gap-1 ${
              hud.tacticalOrder?.kind === 'assault'
                ? 'bg-rose-400 text-slate-950 font-bold'
                : 'text-rose-200/90 hover:bg-white/12'
            }`}
          >
            <span className="opacity-70 font-mono-num">F3</span>
            <HudActionIcon kind="sword" size={12} />
            <span>Штурм</span>
          </button>
        </div>
      )}

      {/* PURE COMBAT BOTTOM DOCK (Weapons + Combat Squad Orders — ZERO home buttons) */}
      {!focusMode && (
        <div
          data-testid="combat-bottom-dock"
          className="pointer-events-auto fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 max-w-[97vw] overflow-x-auto whitespace-nowrap px-1"
        >
          {/* Active Melee & Ranged Weapon / Ammo */}
          <div className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/92 border border-white/15 px-2 py-1 text-stone-100 shadow-lg text-[10px] shrink-0">
            <button
              type="button"
              data-testid="melee-weapon-btn"
              onClick={onCycleMeleeWeapon}
              title="Сменить ближнее оружие (Tab)"
              className="rounded-lg bg-white/8 hover:bg-white/15 px-2 py-1 font-bold text-amber-200 cursor-pointer flex items-center gap-1"
            >
              <HudActionIcon kind="sword" size={12} className="text-amber-300" />
              <span>{meleeWeapon.name}</span>
              <span className="text-[9px] text-stone-400">[Tab]</span>
            </button>
            <div
              data-testid="ranged-ammo-readout"
              className={`rounded-lg px-2 py-1 font-bold flex items-center gap-1.5 ${
                ammoCount <= 0
                  ? 'bg-rose-900/75 text-rose-200 border border-rose-400/50'
                  : 'bg-white/8 text-teal-200'
              }`}
              title={`${rangedWeapon.name} · ПКМ — прицел, ЛКМ — выстрел`}
            >
              <HudActionIcon kind={(ammoRule.icon === 'stone' ? 'target' : ammoRule.icon) as HudActionIconKind} size={12} className="text-sky-300" />
              <span className="text-amber-300">ПКМ+ЛКМ</span>
              <span className="font-mono-num">
                {ammoCount}/{ammoRule.maxStack}
              </span>
            </div>
            <button
              type="button"
              data-testid="dock-ration-btn"
              disabled={(hud.rationCharges ?? 1) <= 0 && (hud.rationHealRemainingSec ?? 0) <= 0.05}
              onClick={() => onUseRation?.()}
              title="Еда [C]: постепенное лечение героя"
              className={`rounded-lg px-2 py-1 font-bold flex items-center gap-1 transition ${
                (hud.rationHealRemainingSec ?? 0) > 0.05
                  ? 'bg-emerald-500/40 text-emerald-100 border border-emerald-300/70'
                  : (hud.rationCharges ?? 1) <= 0
                    ? 'bg-white/5 text-stone-500 cursor-not-allowed'
                    : 'bg-emerald-500/18 hover:bg-emerald-500/30 text-emerald-200 cursor-pointer'
              }`}
            >
              <span aria-hidden="true">🍖</span>
              <span>Еда</span>
              <span className="font-mono-num text-[9px]">
                {hud.rationCharges ?? 1}/{hud.rationMaxCharges ?? 1}
              </span>
              <span className="text-[9px] text-emerald-300/80">[C]</span>
            </button>
          </div>

          {/* Pure Combat Squad Orders */}
          <div
            aria-label="Команды боевого отряда"
            className="flex items-center gap-1 rounded-xl bg-[#0a1e24]/92 border border-white/15 px-2 py-1 shadow-lg shrink-0"
          >
            <span
              data-testid="squad-count-badge"
              className="text-[10px] font-mono-num text-teal-300 font-bold px-1 shrink-0"
            >
              {hud.aliveSquadCount}/{hud.totalSquadCount}
            </span>
            {squadCommands.map((c) => {
              const active = hud.squadCommand === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`squad-cmd-${c.id}`}
                  onClick={() => onSquadCommand(c.id)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer transition shrink-0 ${
                    active ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/8 text-stone-200 hover:bg-white/15'
                  }`}
                >
                  <span className="opacity-65 mr-1">{c.key}</span>
                  {c.label}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="squad-formation-btn"
              onClick={onCycleFormation}
              title="Сменить строй отряда (6)"
              className="rounded-lg bg-white/8 hover:bg-white/15 px-2 py-1 text-[10px] font-semibold text-teal-200 cursor-pointer shrink-0"
            >
              <span className="opacity-65 mr-1">6</span>
              {FORMATION_LABELS[hud.squadFormation]}
            </button>
            <button
              type="button"
              data-testid="squad-stance-btn"
              onClick={onToggleCombatStance}
              title="Режим боя отряда: Мечи / Стрелы (7)"
              className="rounded-lg bg-white/8 hover:bg-white/15 px-2 py-1 text-[10px] font-semibold text-sky-200 cursor-pointer shrink-0 flex items-center gap-1"
            >
              <span className="opacity-65">7</span>
              <HudActionIcon kind={stanceInfo.icon} size={12} />
              <span>{stanceInfo.short}</span>
            </button>
          </div>
        </div>
      )}

      {/* TOUCH CONTROLS OVERLAY */}
      {touchControlsEnabled && gameState === 'playing' && !modalOpen && (
        <TouchControlsOverlay
          isAiming={hud.isAiming}
          isGuarding={hud.isGuarding}
          reconCamActive={hud.reconCamActive}
          hasContextHint={Boolean(hud.contextHint)}
          onJoystick={onTouchJoystick}
          onLook={onTouchLook}
          onAttack={onTouchAttack}
          onToggleAim={onTouchToggleAim}
          onJump={onTouchJump}
          onRiseHold={onTouchRise}
          onGuardHold={onTouchGuard}
          onInteract={onTriggerInteract}
          onToggleReconCam={onToggleReconCam}
        />
      )}

      {/* PAUSE MODAL */}
      {gameState === 'paused' && (
        <div
          data-testid="pause-modal"
          className="pointer-events-auto fixed inset-0 z-40 bg-[#041016]/82 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#091c22] border border-teal-400/35 p-5 text-stone-100 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                {adventureHud?.planetName ?? 'Планетный квест'}
              </div>
              <h2 className="font-display text-xl font-extrabold text-white">
                {isCoopActive ? 'Меню высадки' : 'Пауза'}
              </h2>
              {isCoopActive && (
                <div
                  data-testid="coop-no-pause-badge"
                  className="inline-block rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-200"
                >
                  Кооператив · мир не ставится на паузу
                </div>
              )}
            </div>

            <div className="rounded-xl bg-black/25 border border-white/10 p-3 text-[11px] text-stone-300 space-y-1">
              <div><span className="text-amber-300 font-bold">WASD + Shift</span> — бег · <span className="text-amber-300 font-bold">Space</span> — прыжок / полёт</div>
              <div><span className="text-amber-300 font-bold">ЛКМ</span> — ближний удар · <span className="text-amber-300 font-bold">ПКМ + ЛКМ</span> — прицел и выстрел</div>
              <div><span className="text-amber-300 font-bold">X</span> — щит (1с) · <span className="text-amber-300 font-bold">E</span> — взаимодействие · <span className="text-amber-300 font-bold">1/2/4/5/6/7</span> — отряд</div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={onTogglePause}
                className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-sm font-extrabold text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Продолжить
              </button>
              <button
                type="button"
                onClick={() => setGraphicsOpen(true)}
                className="w-full rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 px-4 py-2 text-xs font-bold text-stone-100 cursor-pointer"
              >
                Графика и FPS ({graphicsPresetShortLabel})
              </button>
              <button
                type="button"
                data-testid="pause-evacuate-btn"
                onClick={() => onEvacuateAdventure(adventureHud?.objectiveCompleted ? 'victory' : 'evacuated')}
                className="w-full rounded-xl bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/45 px-4 py-2 text-xs font-extrabold text-sky-100 cursor-pointer"
              >
                {adventureHud?.objectiveCompleted ? 'Завершить миссию и вернуться на орбиту' : 'Эвакуироваться на орбиту'}
              </button>
              {isLocalPolygonTest && onExitToPolygon && (
                <button
                  type="button"
                  data-testid="pause-polygon-btn"
                  onClick={onExitToPolygon}
                  className="w-full rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-200 cursor-pointer"
                >
                  Вернуться в Полигон Планет
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GRAPHICS SETTINGS MODAL */}
      {graphicsOpen && (
        <GraphicsSettingsModal
          open={graphicsOpen}
          settings={graphicsSettings}
          onChange={onChangeGraphicsSettings}
          onClose={() => setGraphicsOpen(false)}
        />
      )}
    </div>
  );
};
