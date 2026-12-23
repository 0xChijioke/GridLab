import React, { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BookmarkPlus, FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import { DEFAULT_SOLAR_PROFILE, DEFAULT_WIND_PROFILE, LOAD_ARCHETYPES } from '../data/presets';
import { HourlyProfiles, LoadArchetype, MicrogridParams, SavedScenario } from '../types/microgrid';

interface ProfilesViewProps {
  params: MicrogridParams;
  profiles: HourlyProfiles;
  savedScenarios: SavedScenario[];
  onChangeProfiles: (next: HourlyProfiles) => void;
  onSelectArchetype: (archetype: LoadArchetype) => void;
  onSaveScenario: (name: string) => void;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: string) => void;
}

type CurveChannel = 'load' | 'solar' | 'wind';

const CHANNEL_META: Record<CurveChannel, { label: string; color: string }> = {
  load: { label: 'Facility Load', color: '#0f172a' },
  solar: { label: 'Solar Irradiance', color: '#d97706' },
  wind: { label: 'Wind Resource', color: '#0891b2' },
};

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  params,
  profiles,
  savedScenarios,
  onChangeProfiles,
  onSelectArchetype,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
}) => {
  const [activeChannel, setActiveChannel] = useState<CurveChannel>('load');
  const [scenarioName, setScenarioName] = useState('');

  const chartData = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    load: Number((profiles.load[h] * 100).toFixed(0)),
    solar: Number((profiles.solar[h] * 100).toFixed(0)),
    wind: Number((profiles.wind[h] * 100).toFixed(0)),
  }));

  const handleHourChange = (hour: number, valuePct: number) => {
    const nextArr = [...profiles[activeChannel]];
    nextArr[hour] = Math.max(0, Math.min(1, valuePct / 100));
    onChangeProfiles({ ...profiles, [activeChannel]: nextArr });
  };

  const handleResetChannel = () => {
    if (activeChannel === 'load') {
      onChangeProfiles({
        ...profiles,
        load: [...LOAD_ARCHETYPES[params.loadArchetype].profile],
      });
    } else if (activeChannel === 'solar') {
      onChangeProfiles({ ...profiles, solar: [...DEFAULT_SOLAR_PROFILE] });
    } else {
      onChangeProfiles({ ...profiles, wind: [...DEFAULT_WIND_PROFILE] });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scenarioName.trim();
    if (!trimmed) return;
    onSaveScenario(trimmed);
    setScenarioName('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Main Profile Preview & Editor */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-lg font-semibold text-slate-900">24-Hour Resource Profiles</h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Normalized hourly curves (% of nameplate capacity). Changes update all controllers immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetChannel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset {CHANNEL_META[activeChannel].label}
            </button>
          </div>

          {/* Load Archetype Picker */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500 mr-1">Load Archetype:</span>
            {(Object.keys(LOAD_ARCHETYPES) as LoadArchetype[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onSelectArchetype(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  params.loadArchetype === key
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {LOAD_ARCHETYPES[key].label}
              </button>
            ))}
          </div>

          {/* Preview Chart */}
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'IBM Plex Mono, monospace' }}
                  interval={2}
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
                        <div className="font-semibold text-slate-900 mb-1">{label}</div>
                        {payload.map((entry) => (
                          <div key={String(entry.dataKey)} className="flex justify-between gap-4">
                            <span style={{ color: entry.color }}>
                              {CHANNEL_META[entry.dataKey as CurveChannel].label}
                            </span>
                            <span>{entry.value}%</span>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="load"
                  stroke="#0f172a"
                  strokeWidth={activeChannel === 'load' ? 2.5 : 1.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="solar"
                  stroke="#d97706"
                  strokeWidth={activeChannel === 'solar' ? 2.5 : 1.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="wind"
                  stroke="#0891b2"
                  strokeWidth={activeChannel === 'wind' ? 2.5 : 1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Channel Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
            {(['load', 'solar', 'wind'] as CurveChannel[]).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setActiveChannel(ch)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeChannel === ch
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Edit {CHANNEL_META[ch].label}
              </button>
            ))}
          </div>

          {/* 24-Hour Numeric Grid Editor */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 pt-1">
            {profiles[activeChannel].map((val, hour) => {
              const pct = Math.round(val * 100);
              return (
                <div
                  key={hour}
                  className="p-2 border border-slate-200 rounded-md bg-slate-50/50 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-500">{String(hour).padStart(2, '0')}h</span>
                    <span className="font-semibold text-slate-900">{pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={pct}
                    aria-label={`${CHANNEL_META[activeChannel].label} at hour ${hour}`}
                    onChange={(e) => handleHourChange(hour, Number(e.target.value))}
                    className="grid-slider"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Saved Scenarios Panel (localStorage) */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Saved Scenarios</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Store your current parameters and hourly profiles locally in your browser.
            </p>
          </div>

          <form onSubmit={handleSave} className="flex gap-2">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="e.g. Summer Peak Test"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={!scenarioName.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save
            </button>
          </form>

          {savedScenarios.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 rounded-md text-xs text-slate-500">
              No saved scenarios yet. Save the active configuration to compare later.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {savedScenarios.map((sc) => (
                <li key={sc.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{sc.name}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {sc.params.solarCapacityKw}kW PV · {sc.params.batteryCapacityKwh}kWh ·{' '}
                      {sc.savedAt}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(sc)}
                      title="Load scenario"
                      aria-label={`Load ${sc.name}`}
                      className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(sc.id)}
                      title="Delete scenario"
                      aria-label={`Delete ${sc.name}`}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
