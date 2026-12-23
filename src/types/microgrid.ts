export type ControllerType =
  | 'rule_based'
  | 'peak_shaving'
  | 'tou_arbitrage'
  | 'dp_optimal';

export type ComparisonStrategy = ControllerType | 'baseline';

export type GridMode = 'grid_connected' | 'islanded';

export type LoadArchetype = 'commercial' | 'residential' | 'hospital' | 'industrial';

export type ActiveView = 'simulator' | 'compare' | 'profiles' | 'export';

export interface MicrogridParams {
  presetId: string;
  name: string;
  gridMode: GridMode;
  controller: ControllerType;

  // Generation
  solarCapacityKw: number;
  windCapacityKw: number;
  cloudCover: number; // 0 to 0.8
  windVariability: number; // 0 to 0.8

  // Battery Storage (BESS)
  batteryCapacityKwh: number;
  batteryMaxPowerKw: number;
  socMinPct: number; // e.g. 10
  socMaxPct: number; // e.g. 95
  initialSocPct: number; // e.g. 50
  roundTripEfficiencyPct: number; // e.g. 90
  degradationCostPerKwh: number; // $/kWh throughput

  // Load & Grid
  peakLoadKw: number;
  loadArchetype: LoadArchetype;
  demandLimitKw: number; // Peak shaving cap
  demandChargePerKw: number; // $/kW-day amortized equivalent
  offPeakTariff: number; // $/kWh
  shoulderTariff: number; // $/kWh
  peakTariff: number; // $/kWh
  exportTariff: number; // $/kWh
  allowExport: boolean;

  // Islanded Diesel Backup
  dieselMaxKw: number;
  dieselCostPerKwh: number; // $/kWh

  // Environmental
  gridEmissionKgPerKwh: number; // kg CO2 / kWh
  dieselEmissionKgPerKwh: number; // kg CO2 / kWh
}

export interface HourlyProfiles {
  load: number[]; // 24 normalized values [0..1]
  solar: number[]; // 24 normalized values [0..1]
  wind: number[]; // 24 normalized values [0..1]
}

export interface TimestepResult {
  step: number; // 0..95
  hour: number; // 0..23.75
  timeLabel: string; // "HH:MM"
  loadKw: number;
  solarKw: number;
  windKw: number;
  renewableKw: number;
  batteryPowerKw: number; // + discharging, - charging
  batteryDischargeKw: number;
  batteryChargeKw: number;
  gridImportKw: number;
  gridExportKw: number;
  dieselKw: number;
  curtailedKw: number;
  unservedKw: number;
  socPct: number;
  energyKwh: number;
  tariff: number; // $/kWh
  netLoadKw: number; // load - renewable
  stepCost: number; // $ for this 15-min interval
}

export interface SimulationSummary {
  strategy: ComparisonStrategy;
  label: string;
  energyCost: number; // $ energy import - export
  demandChargeCost: number; // $ peak demand charge
  dieselCost: number; // $
  degradationCost: number; // $
  totalCost: number; // $ / day
  savingsVsBaseline: number; // $ / day
  savingsPctVsBaseline: number; // %
  peakGridImportKw: number;
  totalLoadKwh: number;
  totalSolarKwh: number;
  totalWindKwh: number;
  totalRenewableKwh: number;
  renewableSelfConsumptionPct: number; // % of load supplied directly or via BESS from RE
  renewableShareOfGenPct: number; // % of generated RE utilized
  curtailedKwh: number;
  gridImportKwh: number;
  gridExportKwh: number;
  dieselKwh: number;
  unservedKwh: number;
  equivalentCycles: number;
  emissionsKg: number;
  emissionsAvoidedKg: number;
  minSocPct: number;
  maxSocPct: number;
  finalSocPct: number;
}

export interface SimulationOutput {
  timesteps: TimestepResult[];
  summary: SimulationSummary;
  solverTimeMs: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string;
  params: MicrogridParams;
  profiles: HourlyProfiles;
}
