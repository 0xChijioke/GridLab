import { CONTROLLER_META } from '../data/presets';
import {
  ComparisonStrategy,
  HourlyProfiles,
  MicrogridParams,
  SimulationOutput,
  SimulationSummary,
  TimestepResult,
} from '../types/microgrid';

export const STEPS = 96; // 15-minute intervals across 24 hours
export const DT = 0.25; // hours per step

function formatTime(step: number): string {
  const totalMinutes = step * 15;
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Deterministic smooth cubic-like interpolation between 24 hourly points */
function interpolateHourly(arr: number[], hour: number): number {
  const h0 = Math.floor(hour) % 24;
  const h1 = (h0 + 1) % 24;
  const frac = hour - Math.floor(hour);
  // Smoothstep for natural physical curves
  const t = frac * frac * (3 - 2 * frac);
  return arr[h0] * (1 - t) + arr[h1] * t;
}

/** Deterministic pseudo-random wave generator for realistic cloud/wind transients */
function cloudFactor(hour: number, cloudCover: number): number {
  if (cloudCover <= 0.001) return 1;
  const wave =
    0.55 * Math.sin(hour * 1.45 + 0.7) +
    0.30 * Math.sin(hour * 3.1 + 1.9) +
    0.15 * Math.cos(hour * 5.8 + 0.3);
  const dip = Math.max(0, 0.55 - 0.45 * wave);
  return Math.max(0.12, 1 - cloudCover * dip * 1.25);
}

function windFactor(hour: number, variability: number): number {
  if (variability <= 0.001) return 1;
  const gust =
    0.50 * Math.sin(hour * 1.1 + 0.4) +
    0.35 * Math.sin(hour * 2.6 + 2.3) +
    0.15 * Math.cos(hour * 4.7 + 1.1);
  return Math.max(0.18, Math.min(1.25, 1 + variability * 0.55 * gust));
}

export function getTariffAtHour(hour: number, params: MicrogridParams): number {
  if (params.gridMode === 'islanded') return 0;
  if (hour >= 16 && hour < 21) return params.peakTariff;
  if ((hour >= 7 && hour < 16) || (hour >= 21 && hour < 23)) return params.shoulderTariff;
  return params.offPeakTariff;
}

interface GeneratedInputs {
  loadKw: number[];
  solarKw: number[];
  windKw: number[];
  tariff: number[];
}

export function buildInputSeries(params: MicrogridParams, profiles: HourlyProfiles): GeneratedInputs {
  const loadKw = new Array<number>(STEPS);
  const solarKw = new Array<number>(STEPS);
  const windKw = new Array<number>(STEPS);
  const tariff = new Array<number>(STEPS);

  for (let t = 0; t < STEPS; t++) {
    const hour = t * DT;
    const baseLoad = interpolateHourly(profiles.load, hour);
    const baseSolar = interpolateHourly(profiles.solar, hour);
    const baseWind = interpolateHourly(profiles.wind, hour);

    loadKw[t] = Math.max(0, baseLoad * params.peakLoadKw);
    solarKw[t] = Math.max(0, baseSolar * params.solarCapacityKw * cloudFactor(hour, params.cloudCover));
    windKw[t] = Math.max(0, baseWind * params.windCapacityKw * windFactor(hour, params.windVariability));
    tariff[t] = getTariffAtHour(hour, params);
  }

  return { loadKw, solarKw, windKw, tariff };
}

interface StepBalance {
  batteryPowerKw: number; // + discharge, - charge
  batteryDischargeKw: number;
  batteryChargeKw: number;
  gridImportKw: number;
  gridExportKw: number;
  dieselKw: number;
  curtailedKw: number;
  unservedKw: number;
  stepCost: number;
}

function resolveBusBalance(
  loadKw: number,
  renewableKw: number,
  batPowerKw: number, // + discharge, - charge
  tariff: number,
  params: MicrogridParams
): StepBalance {
  const batteryDischargeKw = Math.max(0, batPowerKw);
  const batteryChargeKw = Math.max(0, -batPowerKw);

  // Positive residual => deficit needs supply; Negative residual => surplus needs sink
  const residual = loadKw - renewableKw - batPowerKw;

  let gridImportKw = 0;
  let gridExportKw = 0;
  let dieselKw = 0;
  let curtailedKw = 0;
  let unservedKw = 0;

  if (residual > 0) {
    if (params.gridMode === 'grid_connected') {
      gridImportKw = residual;
    } else {
      dieselKw = Math.min(residual, params.dieselMaxKw);
      unservedKw = Math.max(0, residual - dieselKw);
    }
  } else if (residual < 0) {
    const surplus = -residual;
    if (params.gridMode === 'grid_connected' && params.allowExport) {
      gridExportKw = surplus;
    } else {
      curtailedKw = surplus;
    }
  }

  const throughputKw = batteryDischargeKw + batteryChargeKw;
  const stepCost =
    (gridImportKw * tariff -
      gridExportKw * (params.allowExport ? params.exportTariff : 0) +
      dieselKw * params.dieselCostPerKwh +
      unservedKw * 5.0 +
      throughputKw * params.degradationCostPerKwh * 0.5) *
    DT;

  return {
    batteryPowerKw: batPowerKw,
    batteryDischargeKw,
    batteryChargeKw,
    gridImportKw,
    gridExportKw,
    dieselKw,
    curtailedKw,
    unservedKw,
    stepCost,
  };
}

function clampBatteryPower(
  desiredPowerKw: number,
  energyKwh: number,
  eMin: number,
  eMax: number,
  pMax: number,
  etaC: number,
  etaD: number
): number {
  if (desiredPowerKw >= 0) {
    // Discharging
    const maxEnergyDis = Math.max(0, (energyKwh - eMin) * etaD / DT);
    return Math.min(desiredPowerKw, pMax, maxEnergyDis);
  }
  // Charging (negative)
  const maxEnergyCh = Math.max(0, (eMax - energyKwh) / (etaC * DT));
  return -Math.min(-desiredPowerKw, pMax, maxEnergyCh);
}

/**
 * Backward Dynamic Programming optimal controller.
 * Minimizes total 24-h cost (grid energy, export revenue, demand charge proxy,
 * diesel fuel, unserved load, battery degradation, and terminal SoC drift).
 */
function solveDynamicProgramming(
  inputs: GeneratedInputs,
  params: MicrogridParams
): number[] {
  const { batteryCapacityKwh: cap, batteryMaxPowerKw: pMax } = params;
  const eMin = (params.socMinPct / 100) * cap;
  const eMax = (params.socMaxPct / 100) * cap;
  const eInit = Math.min(eMax, Math.max(eMin, (params.initialSocPct / 100) * cap));
  const etaC = Math.sqrt(params.roundTripEfficiencyPct / 100);
  const etaD = etaC;

  if (cap <= 1 || pMax <= 0.1 || eMax <= eMin + 0.1) {
    return new Array<number>(STEPS).fill(0);
  }

  const N = 51; // Discretized SoC grid states
  const dE = (eMax - eMin) / (N - 1);
  const stateE = new Float64Array(N);
  for (let i = 0; i < N; i++) stateE[i] = eMin + i * dE;

  // Value table: flat Float64Array for speed
  const V = new Array<Float64Array>(STEPS + 1);
  const policyNext = new Array<Int16Array>(STEPS);

  V[STEPS] = new Float64Array(N);
  // Terminal SoC penalty to avoid unfairly draining battery to zero at midnight
  const refTariff =
    params.gridMode === 'islanded' ? params.dieselCostPerKwh : params.shoulderTariff;
  for (let i = 0; i < N; i++) {
    const deficit = Math.max(0, eInit - stateE[i]);
    const surplus = Math.max(0, stateE[i] - eInit);
    // Symmetric gentle pull toward initial SoC (slightly penalize ending empty)
    V[STEPS][i] = deficit * refTariff * 1.15 - surplus * refTariff * 0.65;
  }

  // Soft demand-charge shaping penalty above nominal limit to guide DP peak shaving
  const demandPenaltyRate =
    params.gridMode === 'grid_connected' && params.demandChargePerKw > 0
      ? params.demandChargePerKw * 0.08
      : 0;
  const maxAllowedJump = Math.ceil((pMax * DT * 1.05) / dE);

  for (let t = STEPS - 1; t >= 0; t--) {
    const Vt = new Float64Array(N);
    const Vnext = V[t + 1];
    const pol = new Int16Array(N);

    const load = inputs.loadKw[t];
    const ren = inputs.solarKw[t] + inputs.windKw[t];
    const tariff = inputs.tariff[t];
    const residualNoBat = load - ren;

    for (let i = 0; i < N; i++) {
      const eCur = stateE[i];
      let bestCost = Number.POSITIVE_INFINITY;
      let bestJ = i;

      const jMin = Math.max(0, i - maxAllowedJump);
      const jMax = Math.min(N - 1, i + maxAllowedJump);

      for (let j = jMin; j <= jMax; j++) {
        const deltaE = stateE[j] - eCur;
        let batPower = 0;
        if (deltaE > 1e-6) {
          // Charging
          batPower = -deltaE / (etaC * DT);
          if (-batPower > pMax + 1e-4) continue;
        } else if (deltaE < -1e-6) {
          // Discharging
          batPower = (-deltaE * etaD) / DT;
          if (batPower > pMax + 1e-4) continue;
        }

        const residual = residualNoBat - batPower;
        let gridImp = 0;
        let gridExp = 0;
        let diesel = 0;
        let unserved = 0;

        if (residual > 0) {
          if (params.gridMode === 'grid_connected') {
            gridImp = residual;
          } else {
            diesel = residual <= params.dieselMaxKw ? residual : params.dieselMaxKw;
            unserved = residual > params.dieselMaxKw ? residual - params.dieselMaxKw : 0;
          }
        } else if (residual < 0) {
          if (params.gridMode === 'grid_connected' && params.allowExport) {
            gridExp = -residual;
          }
        }

        const throughput = batPower >= 0 ? batPower : -batPower;
        let stageCost =
          (gridImp * tariff -
            gridExp * (params.allowExport ? params.exportTariff : 0) +
            diesel * params.dieselCostPerKwh +
            unserved * 5.0 +
            throughput * params.degradationCostPerKwh * 0.5) *
          DT;

        if (demandPenaltyRate > 0 && gridImp > params.demandLimitKw) {
          const over = gridImp - params.demandLimitKw;
          stageCost += demandPenaltyRate * over * DT + 0.002 * over * over * DT;
        }

        const total = stageCost + Vnext[j];
        if (total < bestCost) {
          bestCost = total;
          bestJ = j;
        }
      }

      Vt[i] = bestCost;
      pol[i] = bestJ;
    }

    V[t] = Vt;
    policyNext[t] = pol;
  }

  // Forward pass extracting exact battery dispatch commands
  const commands = new Array<number>(STEPS).fill(0);
  let idx = Math.round((eInit - eMin) / dE);
  idx = Math.max(0, Math.min(N - 1, idx));
  let simE = eInit;

  for (let t = 0; t < STEPS; t++) {
    const nextIdx = policyNext[t][idx];
    const targetE = stateE[nextIdx];
    const deltaE = targetE - simE;
    let batPower = 0;
    if (deltaE > 1e-6) {
      batPower = -deltaE / (etaC * DT);
    } else if (deltaE < -1e-6) {
      batPower = (-deltaE * etaD) / DT;
    }
    batPower = clampBatteryPower(batPower, simE, eMin, eMax, pMax, etaC, etaD);
    commands[t] = batPower;

    if (batPower >= 0) {
      simE -= (batPower / etaD) * DT;
    } else {
      simE += -batPower * etaC * DT;
    }
    simE = Math.max(eMin, Math.min(eMax, simE));
    idx = Math.max(0, Math.min(N - 1, Math.round((simE - eMin) / dE)));
  }

  return commands;
}

export function simulateStrategy(
  params: MicrogridParams,
  profiles: HourlyProfiles,
  strategy: ComparisonStrategy,
  baselineRef?: SimulationSummary
): SimulationOutput {
  const startMs = performance.now();
  const inputs = buildInputSeries(params, profiles);

  const cap = params.batteryCapacityKwh;
  const pMax = strategy === 'baseline' ? 0 : params.batteryMaxPowerKw;
  const eMin = (params.socMinPct / 100) * cap;
  const eMax = (params.socMaxPct / 100) * cap;
  const etaC = Math.sqrt(params.roundTripEfficiencyPct / 100);
  const etaD = etaC;

  let energyKwh = Math.min(eMax, Math.max(eMin, (params.initialSocPct / 100) * cap));

  let dpCommands: number[] | null = null;
  if (strategy === 'dp_optimal') {
    dpCommands = solveDynamicProgramming(inputs, params);
  }

  const timesteps: TimestepResult[] = [];
  let energyCost = 0;
  let dieselCost = 0;
  let degradationCost = 0;
  let peakGridImportKw = 0;
  let totalLoadKwh = 0;
  let totalSolarKwh = 0;
  let totalWindKwh = 0;
  let curtailedKwh = 0;
  let gridImportKwh = 0;
  let gridExportKwh = 0;
  let dieselKwh = 0;
  let unservedKwh = 0;
  let totalThroughputKwh = 0;
  let minSocPct = 100;
  let maxSocPct = 0;

  for (let t = 0; t < STEPS; t++) {
    const hour = t * DT;
    const loadKw = inputs.loadKw[t];
    const solarKw = inputs.solarKw[t];
    const windKw = inputs.windKw[t];
    const renewableKw = solarKw + windKw;
    const tariff = inputs.tariff[t];
    const netLoadKw = loadKw - renewableKw;

    let desiredBatKw = 0;

    if (strategy === 'baseline') {
      desiredBatKw = 0;
    } else if (strategy === 'rule_based') {
      // Pure self-consumption greedy dispatch
      desiredBatKw = netLoadKw;
    } else if (strategy === 'peak_shaving') {
      if (params.gridMode === 'islanded') {
        desiredBatKw = netLoadKw;
      } else if (netLoadKw > params.demandLimitKw) {
        // Discharge to keep grid import at or below demandLimitKw
        desiredBatKw = netLoadKw - params.demandLimitKw;
      } else if (netLoadKw < 0) {
        // Absorb renewable surplus
        desiredBatKw = netLoadKw;
      } else {
        // Keep reserve topped up during non-peak hours without breaching limit
        const reserveTarget = eMin + 0.65 * (eMax - eMin);
        const isPeakWindow = hour >= 16 && hour < 21;
        if (!isPeakWindow && energyKwh < reserveTarget) {
          const headroomKw = Math.max(0, params.demandLimitKw - netLoadKw);
          desiredBatKw = -Math.min(headroomKw * 0.75, pMax * 0.6);
        } else if (isPeakWindow && netLoadKw > params.demandLimitKw * 0.7) {
          desiredBatKw = netLoadKw - params.demandLimitKw * 0.7;
        }
      }
    } else if (strategy === 'tou_arbitrage') {
      if (params.gridMode === 'islanded') {
        desiredBatKw = netLoadKw;
      } else {
        const isOffPeak = tariff <= params.offPeakTariff * 1.05;
        const isPeak = tariff >= params.peakTariff * 0.95;

        if (isOffPeak) {
          // Charge aggressively from renewable surplus + cheap grid
          desiredBatKw = netLoadKw < 0 ? netLoadKw : -pMax * 0.85;
        } else if (isPeak) {
          // Discharge aggressively to displace expensive peak tariff
          desiredBatKw = netLoadKw > 0 ? netLoadKw : netLoadKw;
        } else {
          // Shoulder window: absorb solar/wind surplus, mild discharge only if above 85%
          desiredBatKw = netLoadKw < 0 ? netLoadKw : 0;
        }
      }
    } else if (strategy === 'dp_optimal' && dpCommands) {
      desiredBatKw = dpCommands[t];
    }

    const actualBatKw =
      strategy === 'baseline'
        ? 0
        : clampBatteryPower(desiredBatKw, energyKwh, eMin, eMax, pMax, etaC, etaD);

    const balance = resolveBusBalance(loadKw, renewableKw, actualBatKw, tariff, params);

    // Advance battery energy state
    if (actualBatKw >= 0) {
      energyKwh -= (actualBatKw / etaD) * DT;
    } else {
      energyKwh += -actualBatKw * etaC * DT;
    }
    energyKwh = Math.max(eMin, Math.min(eMax, energyKwh));

    const socPct = cap > 0 ? (energyKwh / cap) * 100 : 0;

    // Accumulate totals
    totalLoadKwh += loadKw * DT;
    totalSolarKwh += solarKw * DT;
    totalWindKwh += windKw * DT;
    curtailedKwh += balance.curtailedKw * DT;
    gridImportKwh += balance.gridImportKw * DT;
    gridExportKwh += balance.gridExportKw * DT;
    dieselKwh += balance.dieselKw * DT;
    unservedKwh += balance.unservedKw * DT;
    totalThroughputKwh += (balance.batteryChargeKw + balance.batteryDischargeKw) * DT;

    energyCost +=
      (balance.gridImportKw * tariff -
        balance.gridExportKw * (params.allowExport ? params.exportTariff : 0)) *
      DT;
    dieselCost += balance.dieselKw * params.dieselCostPerKwh * DT;
    degradationCost +=
      (balance.batteryChargeKw + balance.batteryDischargeKw) *
      params.degradationCostPerKwh *
      0.5 *
      DT;

    if (balance.gridImportKw > peakGridImportKw) peakGridImportKw = balance.gridImportKw;
    if (socPct < minSocPct) minSocPct = socPct;
    if (socPct > maxSocPct) maxSocPct = socPct;

    timesteps.push({
      step: t,
      hour,
      timeLabel: formatTime(t),
      loadKw: Number(loadKw.toFixed(2)),
      solarKw: Number(solarKw.toFixed(2)),
      windKw: Number(windKw.toFixed(2)),
      renewableKw: Number(renewableKw.toFixed(2)),
      batteryPowerKw: Number(balance.batteryPowerKw.toFixed(2)),
      batteryDischargeKw: Number(balance.batteryDischargeKw.toFixed(2)),
      batteryChargeKw: Number(balance.batteryChargeKw.toFixed(2)),
      gridImportKw: Number(balance.gridImportKw.toFixed(2)),
      gridExportKw: Number(balance.gridExportKw.toFixed(2)),
      dieselKw: Number(balance.dieselKw.toFixed(2)),
      curtailedKw: Number(balance.curtailedKw.toFixed(2)),
      unservedKw: Number(balance.unservedKw.toFixed(2)),
      socPct: Number(socPct.toFixed(2)),
      energyKwh: Number(energyKwh.toFixed(2)),
      tariff: Number(tariff.toFixed(3)),
      netLoadKw: Number(netLoadKw.toFixed(2)),
      stepCost: Number(balance.stepCost.toFixed(3)),
    });
  }

  const demandChargeCost =
    params.gridMode === 'grid_connected' ? peakGridImportKw * params.demandChargePerKw : 0;
  const totalCost = energyCost + demandChargeCost + dieselCost + degradationCost;

  const totalRenewableKwh = totalSolarKwh + totalWindKwh;
  const nonRenewableSuppliedKwh = gridImportKwh + dieselKwh + unservedKwh;
  const renewableSelfConsumptionPct =
    totalLoadKwh > 0
      ? Math.max(0, Math.min(100, ((totalLoadKwh - nonRenewableSuppliedKwh) / totalLoadKwh) * 100))
      : 0;
  const renewableShareOfGenPct =
    totalRenewableKwh > 0
      ? Math.max(0, Math.min(100, ((totalRenewableKwh - curtailedKwh) / totalRenewableKwh) * 100))
      : 0;

  const equivalentCycles = cap > 0 ? totalThroughputKwh / (2 * cap) : 0;
  const emissionsKg =
    gridImportKwh * params.gridEmissionKgPerKwh + dieselKwh * params.dieselEmissionKgPerKwh;

  const baseCost = baselineRef ? baselineRef.totalCost : totalCost;
  const baseEmissions = baselineRef ? baselineRef.emissionsKg : emissionsKg;
  const savingsVsBaseline = baseCost - totalCost;
  const savingsPctVsBaseline = baseCost > 0.01 ? (savingsVsBaseline / baseCost) * 100 : 0;

  const summary: SimulationSummary = {
    strategy,
    label: CONTROLLER_META[strategy].label,
    energyCost,
    demandChargeCost,
    dieselCost,
    degradationCost,
    totalCost,
    savingsVsBaseline,
    savingsPctVsBaseline,
    peakGridImportKw,
    totalLoadKwh,
    totalSolarKwh,
    totalWindKwh,
    totalRenewableKwh,
    renewableSelfConsumptionPct,
    renewableShareOfGenPct,
    curtailedKwh,
    gridImportKwh,
    gridExportKwh,
    dieselKwh,
    unservedKwh,
    equivalentCycles,
    emissionsKg,
    emissionsAvoidedKg: Math.max(0, baseEmissions - emissionsKg),
    minSocPct: strategy === 'baseline' ? 0 : minSocPct,
    maxSocPct: strategy === 'baseline' ? 0 : maxSocPct,
    finalSocPct: cap > 0 ? (energyKwh / cap) * 100 : 0,
  };

  return {
    timesteps,
    summary,
    solverTimeMs: Math.round((performance.now() - startMs) * 10) / 10,
  };
}

export function runAllStrategies(
  params: MicrogridParams,
  profiles: HourlyProfiles
): Record<ComparisonStrategy, SimulationOutput> {
  const baseline = simulateStrategy(params, profiles, 'baseline');
  const rule_based = simulateStrategy(params, profiles, 'rule_based', baseline.summary);
  const peak_shaving = simulateStrategy(params, profiles, 'peak_shaving', baseline.summary);
  const tou_arbitrage = simulateStrategy(params, profiles, 'tou_arbitrage', baseline.summary);
  const dp_optimal = simulateStrategy(params, profiles, 'dp_optimal', baseline.summary);

  return {
    baseline,
    rule_based,
    peak_shaving,
    tou_arbitrage,
    dp_optimal,
  };
}
