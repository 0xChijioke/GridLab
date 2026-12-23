import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CONTROLLER_META, SCENARIO_PRESETS } from '../data/presets';
import { ControllerType, MicrogridParams } from '../types/microgrid';

interface ControlSidebarProps {
  params: MicrogridParams;
  onChangeParams: (next: Partial<MicrogridParams>) => void;
  onSelectPreset: (presetId: string) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  format?: (val: number) => string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  format,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <label className="text-xs font-medium text-slate-700">{label}</label>
      <span className="text-xs font-mono tabular-nums text-slate-900 font-medium whitespace-nowrap">
        {format ? format(value) : value}
        <span className="text-slate-400 font-normal ml-1">{unit}</span>
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="grid-slider"
    />
  </div>
);

interface SectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const AccordionSection: React.FC<SectionProps> = ({ title, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-slate-200">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <span className="text-xs font-semibold text-slate-900">{title}</span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
        )}
      </button>
      {open && <div className="px-4 pb-4 space-y-3.5">{children}</div>}
    </div>
  );
};

const CONTROLLERS: ControllerType[] = [
  'rule_based',
  'peak_shaving',
  'tou_arbitrage',
  'dp_optimal',
];

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  params,
  onChangeParams,
  onSelectPreset,
}) => {
  const isIslanded = params.gridMode === 'islanded';

  return (
    <aside className="w-full lg:w-[320px] shrink-0 bg-white border border-slate-200 rounded-lg overflow-hidden h-fit">
      {/* Preset selector */}
      <div className="p-4 space-y-3">
        <div>
          <label
            htmlFor="preset-select"
            className="block text-xs font-semibold text-slate-900 mb-1.5"
          >
            Scenario Preset
          </label>
          <select
            id="preset-select"
            value={params.presetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            className="w-full px-2.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 cursor-pointer"
          >
            {SCENARIO_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
            {params.presetId === 'custom' && <option value="custom">Custom Scenario</option>}
          </select>
        </div>

        {/* Grid Mode Toggle */}
        <div>
          <div className="text-xs font-semibold text-slate-900 mb-1.5">Operating Mode</div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => onChangeParams({ gridMode: 'grid_connected' })}
              className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                !isIslanded
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Grid-Connected
            </button>
            <button
              type="button"
              onClick={() => onChangeParams({ gridMode: 'islanded' })}
              className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                isIslanded
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Islanded
            </button>
          </div>
        </div>

        {/* Controller Selection */}
        <div>
          <div className="text-xs font-semibold text-slate-900 mb-1.5">Dispatch Controller</div>
          <div className="grid grid-cols-2 gap-1.5">
            {CONTROLLERS.map((ctrl) => {
              const active = params.controller === ctrl;
              return (
                <button
                  key={ctrl}
                  type="button"
                  onClick={() => onChangeParams({ controller: ctrl })}
                  className={`py-2 px-2.5 text-left rounded-md border text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                    active
                      ? 'bg-blue-50 border-blue-600 text-blue-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {CONTROLLER_META[ctrl].shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            {CONTROLLER_META[params.controller].description}
          </p>
        </div>
      </div>

      {/* Generation Accordion */}
      <AccordionSection title="Renewable Generation" defaultOpen>
        <SliderRow
          label="Solar PV Capacity"
          value={params.solarCapacityKw}
          min={0}
          max={600}
          step={10}
          unit="kW"
          onChange={(v) => onChangeParams({ solarCapacityKw: v })}
        />
        <SliderRow
          label="Wind Turbine Capacity"
          value={params.windCapacityKw}
          min={0}
          max={500}
          step={10}
          unit="kW"
          onChange={(v) => onChangeParams({ windCapacityKw: v })}
        />
        <SliderRow
          label="Cloud Cover"
          value={params.cloudCover}
          min={0}
          max={0.8}
          step={0.02}
          unit="%"
          format={(v) => Math.round(v * 100).toString()}
          onChange={(v) => onChangeParams({ cloudCover: v })}
        />
        <SliderRow
          label="Wind Variability"
          value={params.windVariability}
          min={0}
          max={0.8}
          step={0.02}
          unit="%"
          format={(v) => Math.round(v * 100).toString()}
          onChange={(v) => onChangeParams({ windVariability: v })}
        />
      </AccordionSection>

      {/* Battery Storage Accordion */}
      <AccordionSection title="Battery Storage (BESS)" defaultOpen>
        <SliderRow
          label="Energy Capacity"
          value={params.batteryCapacityKwh}
          min={50}
          max={2000}
          step={25}
          unit="kWh"
          onChange={(v) => onChangeParams({ batteryCapacityKwh: v })}
        />
        <SliderRow
          label="Max Charge / Discharge"
          value={params.batteryMaxPowerKw}
          min={20}
          max={800}
          step={10}
          unit="kW"
          onChange={(v) => onChangeParams({ batteryMaxPowerKw: v })}
        />
        <SliderRow
          label="Initial SoC"
          value={params.initialSocPct}
          min={params.socMinPct}
          max={params.socMaxPct}
          step={1}
          unit="%"
          onChange={(v) => onChangeParams({ initialSocPct: v })}
        />
        <SliderRow
          label="Min SoC Limit"
          value={params.socMinPct}
          min={5}
          max={35}
          step={1}
          unit="%"
          onChange={(v) =>
            onChangeParams({
              socMinPct: v,
              initialSocPct: Math.max(v, params.initialSocPct),
            })
          }
        />
        <SliderRow
          label="Max SoC Limit"
          value={params.socMaxPct}
          min={65}
          max={100}
          step={1}
          unit="%"
          onChange={(v) =>
            onChangeParams({
              socMaxPct: v,
              initialSocPct: Math.min(v, params.initialSocPct),
            })
          }
        />
        <SliderRow
          label="Round-Trip Efficiency"
          value={params.roundTripEfficiencyPct}
          min={75}
          max={98}
          step={1}
          unit="%"
          onChange={(v) => onChangeParams({ roundTripEfficiencyPct: v })}
        />
      </AccordionSection>

      {/* Load & Tariff Accordion */}
      <AccordionSection title={isIslanded ? 'Load & Diesel Backup' : 'Load & Grid Tariffs'}>
        <SliderRow
          label="Peak Facility Load"
          value={params.peakLoadKw}
          min={50}
          max={600}
          step={10}
          unit="kW"
          onChange={(v) => onChangeParams({ peakLoadKw: v })}
        />
        {!isIslanded ? (
          <>
            <SliderRow
              label="Peak Shaving Limit"
              value={params.demandLimitKw}
              min={40}
              max={500}
              step={5}
              unit="kW"
              onChange={(v) => onChangeParams({ demandLimitKw: v })}
            />
            <SliderRow
              label="Off-Peak Tariff"
              value={params.offPeakTariff}
              min={0.03}
              max={0.25}
              step={0.01}
              unit="$/kWh"
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChangeParams({ offPeakTariff: v })}
            />
            <SliderRow
              label="Shoulder Tariff"
              value={params.shoulderTariff}
              min={0.08}
              max={0.40}
              step={0.01}
              unit="$/kWh"
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChangeParams({ shoulderTariff: v })}
            />
            <SliderRow
              label="Peak Tariff (16:00–21:00)"
              value={params.peakTariff}
              min={0.15}
              max={0.80}
              step={0.01}
              unit="$/kWh"
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChangeParams({ peakTariff: v })}
            />
            <SliderRow
              label="Demand Charge"
              value={params.demandChargePerKw}
              min={0}
              max={2.0}
              step={0.05}
              unit="$/kW-d"
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChangeParams({ demandChargePerKw: v })}
            />
            <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
              <span className="text-xs font-medium text-slate-700">Allow Grid Export</span>
              <input
                type="checkbox"
                checked={params.allowExport}
                onChange={(e) => onChangeParams({ allowExport: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </label>
            {params.allowExport && (
              <SliderRow
                label="Export Feed-in Tariff"
                value={params.exportTariff}
                min={0}
                max={0.20}
                step={0.01}
                unit="$/kWh"
                format={(v) => v.toFixed(2)}
                onChange={(v) => onChangeParams({ exportTariff: v })}
              />
            )}
          </>
        ) : (
          <>
            <SliderRow
              label="Diesel Generator Max"
              value={params.dieselMaxKw}
              min={50}
              max={500}
              step={10}
              unit="kW"
              onChange={(v) => onChangeParams({ dieselMaxKw: v })}
            />
            <SliderRow
              label="Diesel Fuel Cost"
              value={params.dieselCostPerKwh}
              min={0.15}
              max={0.90}
              step={0.01}
              unit="$/kWh"
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChangeParams({ dieselCostPerKwh: v })}
            />
          </>
        )}
      </AccordionSection>
    </aside>
  );
};
