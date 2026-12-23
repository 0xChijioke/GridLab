import { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { CompareView } from './components/CompareView';
import { ControlSidebar } from './components/ControlSidebar';
import { DispatchCharts } from './components/DispatchCharts';
import { ExportView } from './components/ExportView';
import { PowerFlowSchematic } from './components/PowerFlowSchematic';
import { ProfilesView } from './components/ProfilesView';
import { CONTROLLER_META, LOAD_ARCHETYPES, SCENARIO_PRESETS } from './data/presets';
import { runAllStrategies, STEPS } from './lib/simulation';
import {
  ActiveView,
  ControllerType,
  HourlyProfiles,
  LoadArchetype,
  MicrogridParams,
  SavedScenario,
} from './types/microgrid';

const STORAGE_KEY = 'gridlab_saved_scenarios_v1';

function loadSavedScenarios(): SavedScenario[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const NAV_ITEMS: Array<{ id: ActiveView; label: string }> = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'compare', label: 'Compare' },
  { id: 'profiles', label: 'Profiles' },
  { id: 'export', label: 'Export Code' },
];

export default function App() {
  const initialPreset = SCENARIO_PRESETS[0];

  const [activeView, setActiveView] = useState<ActiveView>('simulator');
  const [params, setParams] = useState<MicrogridParams>({ ...initialPreset.params });
  const [profiles, setProfiles] = useState<HourlyProfiles>({
    load: [...initialPreset.profiles.load],
    solar: [...initialPreset.profiles.solar],
    wind: [...initialPreset.profiles.wind],
  });
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(() => loadSavedScenarios());

  // Playback state
  const [stepIndex, setStepIndex] = useState<number>(48); // Start at 12:00 noon for immediate rich flow
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(2);
  const [mobileControlsOpen, setMobileControlsOpen] = useState<boolean>(false);

  // Persist saved scenarios to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [savedScenarios]);

  // Run all 5 controllers (including backward DP optimal solver) reactively
  const allResults = useMemo(() => runAllStrategies(params, profiles), [params, profiles]);
  const activeResult = allResults[params.controller];
  const currentStep = activeResult.timesteps[stepIndex] ?? activeResult.timesteps[0];
  const { summary } = activeResult;
  const isIslanded = params.gridMode === 'islanded';

  // Playback timer
  useEffect(() => {
    if (!isPlaying || activeView !== 'simulator') return;
    const intervalMs = Math.max(90, Math.round(420 / playbackSpeed));
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % STEPS);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, activeView]);

  const handleChangeParams = (patch: Partial<MicrogridParams>) => {
    setParams((prev) => ({
      ...prev,
      ...patch,
      presetId: patch.presetId ?? prev.presetId,
    }));
  };

  const handleSelectPreset = (presetId: string) => {
    const found = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setParams({ ...found.params });
    setProfiles({
      load: [...found.profiles.load],
      solar: [...found.profiles.solar],
      wind: [...found.profiles.wind],
    });
    setStepIndex(48);
    setIsPlaying(false);
  };

  const handleSelectArchetype = (archetype: LoadArchetype) => {
    setParams((prev) => ({ ...prev, loadArchetype: archetype }));
    setProfiles((prev) => ({
      ...prev,
      load: [...LOAD_ARCHETYPES[archetype].profile],
    }));
  };

  const handleSaveScenario = (name: string) => {
    const now = new Date();
    const formattedDate = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const entry: SavedScenario = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      savedAt: formattedDate,
      params: { ...params, presetId: 'custom', name },
      profiles: {
        load: [...profiles.load],
        solar: [...profiles.solar],
        wind: [...profiles.wind],
      },
    };
    setSavedScenarios((prev) => [entry, ...prev]);
    setParams((prev) => ({ ...prev, presetId: 'custom', name }));
  };

  const handleLoadScenario = (scenario: SavedScenario) => {
    setParams({ ...scenario.params });
    setProfiles({
      load: [...scenario.profiles.load],
      solar: [...scenario.profiles.solar],
      wind: [...scenario.profiles.wind],
    });
    setActiveView('simulator');
    setStepIndex(48);
    setIsPlaying(false);
  };

  const handleDeleteScenario = (id: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
  };

  const handleRunOptimization = () => {
    setParams((prev) => ({ ...prev, controller: 'dp_optimal' }));
    setActiveView('simulator');
  };

  const handleActivateController = (controller: ControllerType) => {
    setParams((prev) => ({ ...prev, controller }));
    setActiveView('simulator');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: exactly 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveView('simulator')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          GridLab
        </button>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-slate-900 border-blue-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRunOptimization}
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Optimize Dispatch
          </button>
        </div>
      </header>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                active
                  ? 'text-slate-900 border-blue-600 font-semibold'
                  : 'text-slate-600 border-transparent'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Main Workspace */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {activeView === 'simulator' && (
          <div className="flex flex-col lg:flex-row gap-5 items-start">
            {/* Mobile parameter drawer trigger */}
            <div className="w-full flex lg:hidden items-center justify-between bg-white border border-slate-200 rounded-lg px-4 py-2.5">
              <div className="text-xs min-w-0">
                <span className="font-semibold text-slate-900">{params.name}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-slate-600">
                  {CONTROLLER_META[params.controller].shortLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileControlsOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
              >
                {mobileControlsOpen ? (
                  <>
                    <X className="w-3.5 h-3.5" /> Close
                  </>
                ) : (
                  <>
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Parameters
                  </>
                )}
              </button>
            </div>

            {/* Left Control Console */}
            <div className={`${mobileControlsOpen ? 'block w-full' : 'hidden'} lg:block shrink-0`}>
              <ControlSidebar
                params={params}
                onChangeParams={handleChangeParams}
                onSelectPreset={handleSelectPreset}
              />
            </div>

            {/* Right Main Viewport */}
            <div className="flex-1 min-w-0 w-full space-y-4">
              {/* Quiet scenario header + active controller readout */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                    {params.name}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {CONTROLLER_META[params.controller].label}
                    <span className="mx-1.5 text-slate-300">·</span>
                    {isIslanded ? 'Islanded Mode' : 'Grid-Connected Mode'}
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-mono tabular-nums">
                      {activeResult.solverTimeMs.toFixed(1)} ms solve
                    </span>
                  </p>
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-600">
                  Load {summary.totalLoadKwh.toFixed(0)} kWh
                  <span className="mx-1.5 text-slate-300">·</span>
                  RE Gen {summary.totalRenewableKwh.toFixed(0)} kWh
                  <span className="mx-1.5 text-slate-300">·</span>
                  CO₂ {summary.emissionsKg.toFixed(0)} kg
                </div>
              </div>

              {/* 4-Column Flat KPI Summary Strip */}
              <section className="grid grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y xl:divide-y-0 divide-x-0 xl:divide-x divide-slate-200 overflow-hidden">
                <div className="p-4 border-r border-slate-200 xl:border-r-0">
                  <div className="text-xs font-medium text-slate-500">Daily Operating Cost</div>
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      ${summary.totalCost.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-400">/ day</span>
                  </div>
                  <div
                    className={`mt-1 text-xs font-mono tabular-nums ${
                      summary.savingsVsBaseline >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {summary.savingsVsBaseline >= 0 ? '▼ Save ' : '▲ +'}
                    ${Math.abs(summary.savingsVsBaseline).toFixed(2)} (
                    {Math.abs(summary.savingsPctVsBaseline).toFixed(1)}% vs no BESS)
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">Renewable Integration</div>
                  <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      {summary.renewableSelfConsumptionPct.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400">% of load</span>
                  </div>
                  <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                    {summary.renewableShareOfGenPct.toFixed(1)}% of RE utilized
                  </div>
                </div>

                <div className="p-4 border-r border-slate-200 xl:border-r-0">
                  <div className="text-xs font-medium text-slate-500">
                    {isIslanded ? 'Diesel Backup Used' : 'Peak Grid Import'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      {isIslanded
                        ? summary.dieselKwh.toFixed(0)
                        : summary.peakGridImportKw.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400">
                      {isIslanded ? 'kWh' : 'kW'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                    {isIslanded
                      ? summary.unservedKwh > 0.1
                        ? `✖ Unserved ${summary.unservedKwh.toFixed(1)} kWh`
                        : `Fuel $${summary.dieselCost.toFixed(2)} / day`
                      : `Import ${summary.gridImportKwh.toFixed(0)} kWh · Exp ${summary.gridExportKwh.toFixed(0)}`}
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">Curtailment & Cycling</div>
                  <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      {summary.curtailedKwh.toFixed(0)}
                    </span>
                    <span className="text-xs text-slate-400">kWh curt.</span>
                  </div>
                  <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                    {summary.equivalentCycles.toFixed(2)} eq. cycles · SoC end{' '}
                    {summary.finalSocPct.toFixed(0)}%
                  </div>
                </div>
              </section>

              {/* Animated Single-Line Power Flow Schematic + Playback Scrubber */}
              <PowerFlowSchematic
                currentStep={currentStep}
                params={params}
                stepIndex={stepIndex}
                totalSteps={STEPS}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onStepChange={setStepIndex}
                onSpeedChange={setPlaybackSpeed}
                onReset={() => {
                  setIsPlaying(false);
                  setStepIndex(0);
                }}
              />

              {/* Multi-channel synchronized time-series charts */}
              <DispatchCharts
                timesteps={activeResult.timesteps}
                params={params}
                activeStep={stepIndex}
                onSelectStep={setStepIndex}
              />
            </div>
          </div>
        )}

        {activeView === 'compare' && (
          <CompareView
            results={allResults}
            params={params}
            onActivateController={handleActivateController}
          />
        )}

        {activeView === 'profiles' && (
          <ProfilesView
            params={params}
            profiles={profiles}
            savedScenarios={savedScenarios}
            onChangeProfiles={setProfiles}
            onSelectArchetype={handleSelectArchetype}
            onSaveScenario={handleSaveScenario}
            onLoadScenario={handleLoadScenario}
            onDeleteScenario={handleDeleteScenario}
          />
        )}

        {activeView === 'export' && (
          <ExportView params={params} timesteps={activeResult.timesteps} />
        )}
      </main>
    </div>
  );
}
