import React from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MicrogridParams, TimestepResult } from '../types/microgrid';

interface DispatchChartsProps {
  timesteps: TimestepResult[];
  params: MicrogridParams;
  activeStep: number;
  onSelectStep: (step: number) => void;
}

interface ChartPoint extends TimestepResult {
  batChargeNeg: number;
  gridExportNeg: number;
  gridOrDieselKw: number;
}

export const DispatchCharts: React.FC<DispatchChartsProps> = ({
  timesteps,
  params,
  activeStep,
  onSelectStep,
}) => {
  const isIslanded = params.gridMode === 'islanded';
  const activeTimeLabel = timesteps[activeStep]?.timeLabel ?? '00:00';

  const chartData: ChartPoint[] = timesteps.map((t) => ({
    ...t,
    batChargeNeg: -t.batteryChargeKw,
    gridExportNeg: -t.gridExportKw,
    gridOrDieselKw: isIslanded ? t.dieselKw : t.gridImportKw,
  }));

  const handleChartClick = (state: { activeTooltipIndex?: number | string | null }) => {
    if (state && typeof state.activeTooltipIndex === 'number') {
      onSelectStep(state.activeTooltipIndex);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      {/* Primary Power Dispatch Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              24-Hour Power Dispatch & Load Balance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any point to inspect that 15-minute step in the single-line diagram
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> Solar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-cyan-600" /> Wind
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Battery Dis.
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />{' '}
              {isIslanded ? 'Diesel' : 'Grid Import'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-900" /> Load
            </span>
          </div>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
              onClick={handleChartClick}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                interval={7}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                unit=" kW"
                width={62}
              />
              <Tooltip
                cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0].payload as ChartPoint;
                  return (
                    <div className="bg-white border border-slate-200 rounded-md shadow-sm p-2.5 text-xs font-mono tabular-nums">
                      <div className="font-semibold text-slate-900 pb-1 mb-1 border-b border-slate-100 flex justify-between gap-4">
                        <span>{row.timeLabel}</span>
                        <span className="text-slate-500">${row.tariff.toFixed(2)}/kWh</span>
                      </div>
                      <div className="space-y-0.5 text-slate-700">
                        <div className="flex justify-between gap-5">
                          <span className="text-slate-900 font-medium">Load</span>
                          <span>{row.loadKw.toFixed(1)} kW</span>
                        </div>
                        <div className="flex justify-between gap-5">
                          <span className="text-amber-700">Solar PV</span>
                          <span>{row.solarKw.toFixed(1)} kW</span>
                        </div>
                        <div className="flex justify-between gap-5">
                          <span className="text-cyan-700">Wind</span>
                          <span>{row.windKw.toFixed(1)} kW</span>
                        </div>
                        <div className="flex justify-between gap-5">
                          <span className="text-emerald-700">Battery</span>
                          <span>
                            {row.batteryPowerKw >= 0
                              ? `+${row.batteryPowerKw.toFixed(1)}`
                              : row.batteryPowerKw.toFixed(1)}{' '}
                            kW ({row.socPct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="flex justify-between gap-5">
                          <span className="text-red-700">
                            {isIslanded ? 'Diesel' : 'Grid Import'}
                          </span>
                          <span>{row.gridOrDieselKw.toFixed(1)} kW</span>
                        </div>
                        {row.gridExportKw > 0.1 && (
                          <div className="flex justify-between gap-5">
                            <span className="text-slate-500">Grid Export</span>
                            <span>{row.gridExportKw.toFixed(1)} kW</span>
                          </div>
                        )}
                        {row.curtailedKw > 0.1 && (
                          <div className="flex justify-between gap-5">
                            <span className="text-amber-600">Curtailed</span>
                            <span>{row.curtailedKw.toFixed(1)} kW</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />

              {/* Positive Supply Stack */}
              <Area
                type="monotone"
                dataKey="solarKw"
                stackId="supply"
                stroke="#d97706"
                fill="#f59e0b"
                fillOpacity={0.38}
                strokeWidth={1}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="windKw"
                stackId="supply"
                stroke="#0891b2"
                fill="#06b6d4"
                fillOpacity={0.35}
                strokeWidth={1}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="batteryDischargeKw"
                stackId="supply"
                stroke="#059669"
                fill="#10b981"
                fillOpacity={0.42}
                strokeWidth={1}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="gridOrDieselKw"
                stackId="supply"
                stroke="#dc2626"
                fill="#ef4444"
                fillOpacity={0.30}
                strokeWidth={1}
                isAnimationActive={false}
              />

              {/* Negative sinks (Battery Charge & Export) */}
              <Area
                type="monotone"
                dataKey="batChargeNeg"
                stackId="sink"
                stroke="#047857"
                fill="#059669"
                fillOpacity={0.28}
                strokeWidth={1}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="gridExportNeg"
                stackId="sink"
                stroke="#64748b"
                fill="#94a3b8"
                fillOpacity={0.32}
                strokeWidth={1}
                isAnimationActive={false}
              />

              <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />
              {!isIslanded && params.controller === 'peak_shaving' && (
                <ReferenceLine
                  y={params.demandLimitKw}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                  label={{
                    value: `Limit ${params.demandLimitKw} kW`,
                    position: 'insideTopRight',
                    fill: '#b45309',
                    fontSize: 10,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                />
              )}

              {/* Active Playback Cursor */}
              <ReferenceLine x={activeTimeLabel} stroke="#2563eb" strokeWidth={1.5} />

              {/* Load Demand Curve */}
              <Line
                type="monotone"
                dataKey="loadKw"
                stroke="#0f172a"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Secondary Chart: Battery SoC & TOU Tariff */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Battery State of Charge & Tariff Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Operating envelope {params.socMinPct}%–{params.socMaxPct}% across{' '}
              {params.batteryCapacityKwh} kWh nameplate capacity
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-blue-600" /> SoC (%)
            </span>
            {!isIslanded && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-600 border-b border-dashed border-amber-600" />{' '}
                TOU Tariff ($/kWh)
              </span>
            )}
          </div>
        </div>

        <div className="h-[195px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
              onClick={handleChartClick}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                interval={7}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="soc"
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                unit="%"
                width={48}
              />
              {!isIslanded && (
                <YAxis
                  yAxisId="tariff"
                  orientation="right"
                  domain={[0, Math.max(0.5, params.peakTariff * 1.2)]}
                  tick={{ fontSize: 11, fill: '#b45309', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `$${v.toFixed(2)}`}
                  width={52}
                />
              )}
              <Tooltip
                cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0].payload as ChartPoint;
                  return (
                    <div className="bg-white border border-slate-200 rounded-md shadow-sm p-2.5 text-xs font-mono tabular-nums">
                      <div className="font-semibold text-slate-900 pb-1 mb-1 border-b border-slate-100">
                        {row.timeLabel}
                      </div>
                      <div className="flex justify-between gap-4 text-blue-700">
                        <span>SoC</span>
                        <span>
                          {row.socPct.toFixed(1)}% ({row.energyKwh.toFixed(0)} kWh)
                        </span>
                      </div>
                      {!isIslanded && (
                        <div className="flex justify-between gap-4 text-amber-700 mt-0.5">
                          <span>Tariff</span>
                          <span>${row.tariff.toFixed(2)}/kWh</span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />

              <ReferenceLine
                yAxisId="soc"
                y={params.socMinPct}
                stroke="#94a3b8"
                strokeDasharray="3 3"
              />
              <ReferenceLine
                yAxisId="soc"
                y={params.socMaxPct}
                stroke="#94a3b8"
                strokeDasharray="3 3"
              />
              <ReferenceLine
                yAxisId="soc"
                x={activeTimeLabel}
                stroke="#2563eb"
                strokeWidth={1.5}
              />

              <Area
                yAxisId="soc"
                type="monotone"
                dataKey="socPct"
                stroke="#2563eb"
                fill="#2563eb"
                fillOpacity={0.12}
                strokeWidth={2}
                isAnimationActive={false}
              />
              {!isIslanded && (
                <Line
                  yAxisId="tariff"
                  type="stepAfter"
                  dataKey="tariff"
                  stroke="#d97706"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
