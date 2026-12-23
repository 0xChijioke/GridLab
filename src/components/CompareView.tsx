import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CONTROLLER_META } from '../data/presets';
import {
  ComparisonStrategy,
  ControllerType,
  MicrogridParams,
  SimulationOutput,
} from '../types/microgrid';

interface CompareViewProps {
  results: Record<ComparisonStrategy, SimulationOutput>;
  params: MicrogridParams;
  onActivateController: (controller: ControllerType) => void;
}

const ORDER: ComparisonStrategy[] = [
  'baseline',
  'rule_based',
  'peak_shaving',
  'tou_arbitrage',
  'dp_optimal',
];

export const CompareView: React.FC<CompareViewProps> = ({
  results,
  params,
  onActivateController,
}) => {
  const summaries = ORDER.map((key) => results[key].summary);
  const lowestCost = Math.min(...summaries.map((s) => s.totalCost));
  const bestRe = Math.max(...summaries.map((s) => s.renewableSelfConsumptionPct));
  const isIslanded = params.gridMode === 'islanded';

  const barData = summaries.map((s) => ({
    name: CONTROLLER_META[s.strategy].shortLabel,
    strategy: s.strategy,
    totalCost: Number(s.totalCost.toFixed(2)),
    peakKw: Number(s.peakGridImportKw.toFixed(1)),
    color: CONTROLLER_META[s.strategy].color,
  }));

  const socOverlayData = results.dp_optimal.timesteps.map((t, idx) => ({
    timeLabel: t.timeLabel,
    rule_based: results.rule_based.timesteps[idx].socPct,
    peak_shaving: results.peak_shaving.timesteps[idx].socPct,
    tou_arbitrage: results.tou_arbitrage.timesteps[idx].socPct,
    dp_optimal: t.socPct,
  }));

  return (
    <div className="space-y-4">
      {/* Header summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Controller Strategy Benchmark</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Comparing all four dispatch algorithms against a no-storage baseline on{' '}
              <span className="font-medium text-slate-700">{params.name}</span> (
              {params.batteryCapacityKwh} kWh / {params.batteryMaxPowerKw} kW BESS)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            DP solver runtime: {results.dp_optimal.solverTimeMs.toFixed(1)} ms
          </span>
        </div>

        {/* Comparison Table */}
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 pr-4">Strategy</th>
                <th className="py-2.5 px-3 text-right">Daily Cost</th>
                <th className="py-2.5 px-3 text-right">Savings vs Base</th>
                <th className="py-2.5 px-3 text-right">
                  {isIslanded ? 'Diesel Used' : 'Peak Grid'}
                </th>
                <th className="py-2.5 px-3 text-right">RE Coverage</th>
                <th className="py-2.5 px-3 text-right">Curtailed</th>
                <th className="py-2.5 px-3 text-right">Cycles</th>
                <th className="py-2.5 px-3 text-right">CO₂</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
              {summaries.map((s) => {
                const isBestCost = Math.abs(s.totalCost - lowestCost) < 0.01;
                const isBestRe = Math.abs(s.renewableSelfConsumptionPct - bestRe) < 0.05;
                const isActive = params.controller === s.strategy;
                return (
                  <tr
                    key={s.strategy}
                    className={`${
                      isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                    } transition-colors`}
                  >
                    <td className="py-3 pr-4 font-sans">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: CONTROLLER_META[s.strategy].color }}
                        />
                        <span className="font-semibold text-slate-900">
                          {CONTROLLER_META[s.strategy].label}
                        </span>
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right ${
                        isBestCost ? 'font-semibold text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      ${s.totalCost.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700">
                      {s.strategy === 'baseline'
                        ? '—'
                        : `${s.savingsVsBaseline >= 0 ? '+' : ''}$${s.savingsVsBaseline.toFixed(
                            2
                          )} (${s.savingsPctVsBaseline.toFixed(1)}%)`}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700">
                      {isIslanded
                        ? `${s.dieselKwh.toFixed(1)} kWh`
                        : `${s.peakGridImportKw.toFixed(1)} kW`}
                    </td>
                    <td
                      className={`py-3 px-3 text-right ${
                        isBestRe ? 'font-semibold text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      {s.renewableSelfConsumptionPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700">
                      {s.curtailedKwh.toFixed(1)} kWh
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700">
                      {s.strategy === 'baseline' ? '—' : s.equivalentCycles.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700">
                      {s.emissionsKg.toFixed(0)} kg
                    </td>
                    <td className="py-3 pl-3 text-right font-sans">
                      {s.strategy === 'baseline' ? (
                        <span className="text-slate-400 text-xs">Ref.</span>
                      ) : isActive ? (
                        <span className="text-blue-700 font-medium text-xs">Active</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onActivateController(s.strategy as ControllerType)}
                          className="text-blue-600 hover:text-blue-800 font-medium text-xs hover:underline cursor-pointer"
                        >
                          Use in Simulator
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two side-by-side comparison charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Daily Cost Comparison Bar Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Daily Operating Cost ($/day)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Includes energy imports minus exports, demand charges, fuel, and battery cycling cost
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof barData)[number];
                    return (
                      <div className="bg-white border border-slate-200 rounded-md shadow-sm p-2.5 text-xs font-mono tabular-nums">
                        <div className="font-sans font-semibold text-slate-900 mb-1">
                          {row.name}
                        </div>
                        <div className="text-slate-700">Cost: ${row.totalCost.toFixed(2)} / day</div>
                        {!isIslanded && (
                          <div className="text-slate-500 mt-0.5">
                            Peak import: {row.peakKw.toFixed(1)} kW
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar dataKey="totalCost" radius={[4, 4, 0, 0]} maxBarSize={56}>
                  {barData.map((entry) => (
                    <Cell key={entry.strategy} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Battery SoC Trajectory Overlay */}
        <section className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Battery SoC Trajectory Overlay
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                How each controller allocates storage capacity across the 24-hour horizon
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              {(['rule_based', 'peak_shaving', 'tou_arbitrage', 'dp_optimal'] as ControllerType[]).map(
                (key) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-3 h-0.5"
                      style={{ backgroundColor: CONTROLLER_META[key].color }}
                    />
                    {CONTROLLER_META[key].shortLabel}
                  </span>
                )
              )}
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={socOverlayData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                  interval={11}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                  width={48}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="bg-white border border-slate-200 rounded-md shadow-sm p-2.5 text-xs font-mono tabular-nums">
                        <div className="font-semibold text-slate-900 pb-1 mb-1 border-b border-slate-100">
                          {label}
                        </div>
                        {payload.map((entry) => (
                          <div key={String(entry.dataKey)} className="flex justify-between gap-4">
                            <span style={{ color: entry.color }}>
                              {CONTROLLER_META[entry.dataKey as ControllerType].shortLabel}
                            </span>
                            <span>{Number(entry.value).toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="rule_based"
                  stroke={CONTROLLER_META.rule_based.color}
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="peak_shaving"
                  stroke={CONTROLLER_META.peak_shaving.color}
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="tou_arbitrage"
                  stroke={CONTROLLER_META.tou_arbitrage.color}
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="dp_optimal"
                  stroke={CONTROLLER_META.dp_optimal.color}
                  strokeWidth={2.25}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
