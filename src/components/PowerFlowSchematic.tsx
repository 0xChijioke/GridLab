import React from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  Wind,
  BatteryCharging,
  Zap,
  Building2,
  Fuel,
} from 'lucide-react';
import { MicrogridParams, TimestepResult } from '../types/microgrid';

interface PowerFlowSchematicProps {
  currentStep: TimestepResult;
  params: MicrogridParams;
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onTogglePlay: () => void;
  onStepChange: (nextStep: number) => void;
  onSpeedChange: (speed: number) => void;
  onReset: () => void;
}

function flowDuration(kw: number, refMax: number): string {
  const ratio = Math.min(1, Math.max(0.08, Math.abs(kw) / Math.max(10, refMax)));
  const seconds = 2.6 - ratio * 1.9;
  return `${seconds.toFixed(2)}s`;
}

function flowWidth(kw: number, refMax: number): number {
  if (Math.abs(kw) < 0.5) return 1.5;
  const ratio = Math.min(1, Math.abs(kw) / Math.max(10, refMax));
  return 2 + ratio * 2.5;
}

export const PowerFlowSchematic: React.FC<PowerFlowSchematicProps> = ({
  currentStep,
  params,
  stepIndex,
  totalSteps,
  isPlaying,
  playbackSpeed,
  onTogglePlay,
  onStepChange,
  onSpeedChange,
  onReset,
}) => {
  const refMax = Math.max(params.peakLoadKw, params.solarCapacityKw, params.windCapacityKw, 100);
  const solarActive = currentStep.solarKw > 0.5;
  const windActive = currentStep.windKw > 0.5;
  const batDischarging = currentStep.batteryPowerKw > 0.5;
  const batCharging = currentStep.batteryPowerKw < -0.5;
  const batActive = batDischarging || batCharging;
  const isIslanded = params.gridMode === 'islanded';
  const gridImporting = !isIslanded && currentStep.gridImportKw > 0.5;
  const gridExporting = !isIslanded && currentStep.gridExportKw > 0.5;
  const dieselActive = isIslanded && currentStep.dieselKw > 0.5;
  const loadActive = currentStep.loadKw > 0.5;

  const socRatio = Math.max(0, Math.min(1, currentStep.socPct / 100));
  const socBarHeight = Math.round(socRatio * 34);
  const socColor =
    currentStep.socPct <= params.socMinPct + 5
      ? '#dc2626'
      : currentStep.socPct >= 70
        ? '#059669'
        : '#0284c7';

  const sourceStateLabel = isIslanded
    ? dieselActive
      ? 'Diesel On'
      : 'Standby'
    : gridImporting
      ? 'Importing'
      : gridExporting
        ? 'Exporting'
        : 'Balanced';

  const batStateLabel = batDischarging
    ? 'Discharging'
    : batCharging
      ? 'Charging'
      : 'Idle';

  const balanceTotalIn =
    currentStep.solarKw +
    currentStep.windKw +
    currentStep.batteryDischargeKw +
    currentStep.gridImportKw +
    currentStep.dieselKw;

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header strip */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Single-Line Power Flow</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isIslanded ? 'Islanded Microgrid Bus' : 'Grid-Connected AC Bus'}
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-mono tabular-nums">{currentStep.timeLabel}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-mono tabular-nums">
              {balanceTotalIn.toFixed(1)} kW bus supply
            </span>
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
          <span>
            Tariff{' '}
            <strong className="text-slate-900 font-semibold">
              {isIslanded
                ? `$${params.dieselCostPerKwh.toFixed(2)}/kWh diesel`
                : `$${currentStep.tariff.toFixed(2)}/kWh`}
            </strong>
          </span>
          {currentStep.curtailedKw > 0.5 && (
            <span className="text-amber-700 font-medium">
              ▲ Curtailed {currentStep.curtailedKw.toFixed(1)} kW
            </span>
          )}
          {currentStep.unservedKw > 0.5 && (
            <span className="text-red-700 font-medium">
              ✖ Unserved {currentStep.unservedKw.toFixed(1)} kW
            </span>
          )}
        </div>
      </div>

      {/* Interactive SVG Diagram */}
      <div className="w-full overflow-x-auto bg-slate-50/40 px-2 py-3">
        <svg
          viewBox="0 0 820 270"
          className="w-full min-w-[600px] h-auto max-h-[260px] select-none"
          role="img"
          aria-label="Live microgrid single-line diagram showing power flow between solar PV, wind turbine, battery storage, grid or diesel backup, and facility load"
        >
          {/* Subtle coordinate grid backdrop */}
          <defs>
            <pattern id="minorGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.6"
                opacity="0.55"
              />
            </pattern>
          </defs>
          <rect x="0" y="0" width="820" height="270" fill="url(#minorGrid)" />

          {/* ---- WIRE PATHS ---- */}
          {/* Solar -> Bus */}
          <path
            d="M 192 64 L 315 64 L 315 135 L 380 135"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {solarActive && (
            <path
              d="M 192 64 L 315 64 L 315 135 L 380 135"
              fill="none"
              stroke="#d97706"
              strokeWidth={flowWidth(currentStep.solarKw, refMax)}
              strokeDasharray="6 6"
              strokeLinejoin="round"
              className="flow-forward"
              style={{ animationDuration: flowDuration(currentStep.solarKw, refMax) }}
            />
          )}

          {/* Wind -> Bus */}
          <path
            d="M 192 204 L 315 204 L 315 135 L 380 135"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {windActive && (
            <path
              d="M 192 204 L 315 204 L 315 135 L 380 135"
              fill="none"
              stroke="#0891b2"
              strokeWidth={flowWidth(currentStep.windKw, refMax)}
              strokeDasharray="6 6"
              strokeLinejoin="round"
              className="flow-forward"
              style={{ animationDuration: flowDuration(currentStep.windKw, refMax) }}
            />
          )}

          {/* Battery <-> Bus (top vertical branch) */}
          <path d="M 410 74 L 410 117" fill="none" stroke="#e2e8f0" strokeWidth="3" />
          {batActive && (
            <path
              d="M 410 74 L 410 117"
              fill="none"
              stroke="#059669"
              strokeWidth={flowWidth(currentStep.batteryPowerKw, refMax)}
              strokeDasharray="6 6"
              className={batDischarging ? 'flow-forward' : 'flow-reverse'}
              style={{ animationDuration: flowDuration(currentStep.batteryPowerKw, refMax) }}
            />
          )}

          {/* Grid / Diesel <-> Bus (bottom vertical branch) */}
          <path d="M 410 198 L 410 153" fill="none" stroke="#e2e8f0" strokeWidth="3" />
          {(gridImporting || gridExporting || dieselActive) && (
            <path
              d="M 410 198 L 410 153"
              fill="none"
              stroke={gridExporting ? '#475569' : '#dc2626'}
              strokeWidth={
                flowWidth(
                  isIslanded
                    ? currentStep.dieselKw
                    : Math.max(currentStep.gridImportKw, currentStep.gridExportKw),
                  refMax
                )
              }
              strokeDasharray="6 6"
              className={gridExporting ? 'flow-reverse' : 'flow-forward'}
              style={{
                animationDuration: flowDuration(
                  isIslanded
                    ? currentStep.dieselKw
                    : Math.max(currentStep.gridImportKw, currentStep.gridExportKw),
                  refMax
                ),
              }}
            />
          )}

          {/* Bus -> Facility Load */}
          <path d="M 440 135 L 622 135" fill="none" stroke="#e2e8f0" strokeWidth="3" />
          {loadActive && (
            <path
              d="M 440 135 L 622 135"
              fill="none"
              stroke="#0f172a"
              strokeWidth={flowWidth(currentStep.loadKw, refMax)}
              strokeDasharray="6 6"
              className="flow-forward"
              style={{ animationDuration: flowDuration(currentStep.loadKw, refMax) }}
            />
          )}

          {/* ---- CENTRAL AC BUS NODE ---- */}
          <rect
            x="380"
            y="117"
            width="60"
            height="36"
            rx="6"
            fill="#0f172a"
          />
          <text
            x="410"
            y="133"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
          >
            AC BUS
          </text>
          <text
            x="410"
            y="146"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="8.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            480V · 60Hz
          </text>

          {/* Small inline labels on main branches */}
          <text
            x="252"
            y="56"
            textAnchor="middle"
            fill={solarActive ? '#b45309' : '#94a3b8'}
            fontSize="9.5"
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="500"
          >
            → INV
          </text>
          <text
            x="252"
            y="196"
            textAnchor="middle"
            fill={windActive ? '#0e7490' : '#94a3b8'}
            fontSize="9.5"
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="500"
          >
            → INV
          </text>
          <text
            x="530"
            y="126"
            textAnchor="middle"
            fill="#334155"
            fontSize="10"
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="500"
          >
            {currentStep.loadKw.toFixed(1)} kW →
          </text>

          {/* ---- SOLAR PV NODE ---- */}
          <g transform="translate(26, 26)">
            <rect
              width="166"
              height="76"
              rx="8"
              fill="#ffffff"
              stroke={solarActive ? '#d97706' : '#cbd5e1'}
              strokeWidth={solarActive ? 1.5 : 1}
            />
            <foreignObject x="12" y="12" width="22" height="22">
              <div className="flex items-center justify-center w-full h-full text-amber-600">
                <Sun className="w-4 h-4" />
              </div>
            </foreignObject>
            <text x="38" y="27" fill="#0f172a" fontSize="12" fontWeight="600">
              Solar PV Array
            </text>
            <text
              x="14"
              y="52"
              fill="#0f172a"
              fontSize="16"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {currentStep.solarKw.toFixed(1)}
              <tspan fill="#64748b" fontSize="10.5" fontWeight="400">
                {' '}
                kW
              </tspan>
            </text>
            <text
              x="14"
              y="66"
              fill="#64748b"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              Cap {params.solarCapacityKw} kW · {solarActive ? 'Generating' : 'Night / Idle'}
            </text>
          </g>

          {/* ---- WIND TURBINE NODE ---- */}
          <g transform="translate(26, 166)">
            <rect
              width="166"
              height="76"
              rx="8"
              fill="#ffffff"
              stroke={windActive ? '#0891b2' : '#cbd5e1'}
              strokeWidth={windActive ? 1.5 : 1}
            />
            <foreignObject x="12" y="12" width="22" height="22">
              <div className="flex items-center justify-center w-full h-full text-cyan-600">
                <Wind className="w-4 h-4" />
              </div>
            </foreignObject>
            <text x="38" y="27" fill="#0f172a" fontSize="12" fontWeight="600">
              Wind Turbine
            </text>
            <text
              x="14"
              y="52"
              fill="#0f172a"
              fontSize="16"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {currentStep.windKw.toFixed(1)}
              <tspan fill="#64748b" fontSize="10.5" fontWeight="400">
                {' '}
                kW
              </tspan>
            </text>
            <text
              x="14"
              y="66"
              fill="#64748b"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              Cap {params.windCapacityKw} kW · {windActive ? 'Generating' : 'Idle'}
            </text>
          </g>

          {/* ---- BATTERY STORAGE NODE ---- */}
          <g transform="translate(314, 14)">
            <rect
              width="192"
              height="60"
              rx="8"
              fill="#ffffff"
              stroke={batActive ? '#059669' : '#cbd5e1'}
              strokeWidth={batActive ? 1.5 : 1}
            />
            {/* Live vertical battery gauge inside SVG */}
            <rect
              x="12"
              y="13"
              width="16"
              height="34"
              rx="3"
              fill="#f1f5f9"
              stroke="#94a3b8"
              strokeWidth="1"
            />
            <rect
              x="14"
              y={13 + (34 - socBarHeight)}
              width="12"
              height={Math.max(0, socBarHeight - 2)}
              rx="1.5"
              fill={socColor}
            />
            <text x="38" y="25" fill="#0f172a" fontSize="11.5" fontWeight="600">
              Battery Storage · {batStateLabel}
            </text>
            <text
              x="38"
              y="44"
              fill="#0f172a"
              fontSize="13.5"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {currentStep.socPct.toFixed(1)}%
              <tspan fill="#64748b" fontSize="10.5" fontWeight="400">
                {' '}
                ·{' '}
                {batDischarging
                  ? `+${currentStep.batteryPowerKw.toFixed(1)} kW`
                  : batCharging
                    ? `${currentStep.batteryPowerKw.toFixed(1)} kW`
                    : '0.0 kW'}
              </tspan>
            </text>
            <foreignObject x="164" y="12" width="18" height="18">
              <div className="flex items-center justify-center w-full h-full text-emerald-600">
                <BatteryCharging className="w-3.5 h-3.5" />
              </div>
            </foreignObject>
          </g>

          {/* ---- GRID / DIESEL NODE ---- */}
          <g transform="translate(314, 198)">
            <rect
              width="192"
              height="60"
              rx="8"
              fill="#ffffff"
              stroke={gridImporting || dieselActive ? '#dc2626' : '#cbd5e1'}
              strokeWidth={gridImporting || dieselActive ? 1.5 : 1}
            />
            <foreignObject x="12" y="13" width="20" height="20">
              <div
                className={`flex items-center justify-center w-full h-full ${
                  isIslanded ? 'text-red-600' : 'text-slate-700'
                }`}
              >
                {isIslanded ? <Fuel className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
              </div>
            </foreignObject>
            <text x="38" y="25" fill="#0f172a" fontSize="11.5" fontWeight="600">
              {isIslanded ? 'Diesel Backup' : 'Utility Grid'} · {sourceStateLabel}
            </text>
            <text
              x="38"
              y="44"
              fill="#0f172a"
              fontSize="13.5"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {isIslanded
                ? `${currentStep.dieselKw.toFixed(1)} kW`
                : gridImporting
                  ? `+${currentStep.gridImportKw.toFixed(1)} kW`
                  : gridExporting
                    ? `-${currentStep.gridExportKw.toFixed(1)} kW`
                    : '0.0 kW'}
            </text>
          </g>

          {/* ---- FACILITY LOAD NODE ---- */}
          <g transform="translate(622, 97)">
            <rect
              width="172"
              height="76"
              rx="8"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <foreignObject x="12" y="12" width="22" height="22">
              <div className="flex items-center justify-center w-full h-full text-slate-900">
                <Building2 className="w-4 h-4" />
              </div>
            </foreignObject>
            <text x="38" y="27" fill="#0f172a" fontSize="12" fontWeight="600">
              Facility Load
            </text>
            <text
              x="14"
              y="52"
              fill="#0f172a"
              fontSize="16"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {currentStep.loadKw.toFixed(1)}
              <tspan fill="#64748b" fontSize="10.5" fontWeight="400">
                {' '}
                kW
              </tspan>
            </text>
            <text
              x="14"
              y="66"
              fill="#64748b"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
            >
              Peak {params.peakLoadKw} kW · Net{' '}
              {currentStep.netLoadKw >= 0
                ? `+${currentStep.netLoadKw.toFixed(0)}`
                : currentStep.netLoadKw.toFixed(0)}{' '}
              kW
            </text>
          </g>
        </svg>
      </div>

      {/* Transport & Scrubber Bar */}
      <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            title="Reset to 00:00"
            aria-label="Reset time to midnight"
            className="h-8 w-8 flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStepChange((stepIndex - 1 + totalSteps) % totalSteps)}
            title="Previous 15-min step"
            aria-label="Step back 15 minutes"
            className="h-8 w-8 flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause simulation playback' : 'Play simulation playback'}
            className="h-8 px-3 flex items-center gap-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => onStepChange((stepIndex + 1) % totalSteps)}
            title="Next 15-min step"
            aria-label="Step forward 15 minutes"
            className="h-8 w-8 flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Time scrubber */}
        <div className="flex-1 flex items-center gap-3 min-w-0">
          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            00:00
          </span>
          <input
            type="range"
            min={0}
            max={totalSteps - 1}
            step={1}
            value={stepIndex}
            onChange={(e) => onStepChange(Number(e.target.value))}
            aria-label="Simulation time of day"
            className="grid-slider flex-1"
          />
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap w-11 text-right">
            {currentStep.timeLabel}
          </span>
        </div>

        {/* Speed segmented toggle */}
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0 self-start sm:self-auto">
          {[1, 2, 4].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onSpeedChange(spd)}
              className={`px-2 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                playbackSpeed === spd
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {spd}×
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
