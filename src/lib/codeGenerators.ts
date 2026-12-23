import { MicrogridParams, TimestepResult } from '../types/microgrid';

export function generatePythonCode(params: MicrogridParams, timesteps: TimestepResult[]): string {
  const loadArr = timesteps.map((t) => t.loadKw.toFixed(1)).join(', ');
  const solarArr = timesteps.map((t) => t.solarKw.toFixed(1)).join(', ');
  const windArr = timesteps.map((t) => t.windKw.toFixed(1)).join(', ');
  const tariffArr = timesteps.map((t) => t.tariff.toFixed(3)).join(', ');
  const etaSingle = Math.sqrt(params.roundTripEfficiencyPct / 100).toFixed(4);

  return `# GridLab Microgrid Dispatch Optimization (Python / Google Colab)
# Install dependencies in Colab: !pip install cvxpy numpy matplotlib

import numpy as np
import cvxpy as cp
import matplotlib.pyplot as plt

# ------------------------------------------------------------------
# 1. Simulation Parameters (exported from GridLab)
# ------------------------------------------------------------------
T = ${timesteps.length}          # 15-minute intervals over 24 hours
dt = 0.25         # hours per timestep
grid_mode = "${params.gridMode}"

E_cap = ${params.batteryCapacityKwh.toFixed(1)}       # Battery capacity [kWh]
P_bat_max = ${params.batteryMaxPowerKw.toFixed(1)}   # Max charge/discharge power [kW]
soc_min = ${(params.socMinPct / 100).toFixed(2)} * E_cap
soc_max = ${(params.socMaxPct / 100).toFixed(2)} * E_cap
E_init = ${(params.initialSocPct / 100).toFixed(2)} * E_cap
eta_c = ${etaSingle}    # Charge efficiency (sqrt of round-trip ${params.roundTripEfficiencyPct}%)
eta_d = ${etaSingle}    # Discharge efficiency
c_deg = ${params.degradationCostPerKwh.toFixed(3)}     # Battery degradation cost [$/kWh throughput]
demand_charge = ${params.demandChargePerKw.toFixed(2)} # Peak demand charge [$/kW-day]
export_tariff = ${params.allowExport ? params.exportTariff.toFixed(3) : '0.000'} # Feed-in tariff [$/kWh]
diesel_max = ${params.dieselMaxKw.toFixed(1)}    # Diesel backup max [kW]
diesel_cost = ${params.dieselCostPerKwh.toFixed(3)}   # Diesel fuel cost [$/kWh]

# Time series [kW] and tariff [$/kWh]
load = np.array([${loadArr}])
solar = np.array([${solarArr}])
wind = np.array([${windArr}])
renewable = solar + wind
tariff = np.array([${tariffArr}])

# ------------------------------------------------------------------
# 2. Convex Optimization Formulation (LP)
# ------------------------------------------------------------------
P_ch = cp.Variable(T, nonneg=True)      # Battery charge power [kW]
P_dis = cp.Variable(T, nonneg=True)     # Battery discharge power [kW]
E = cp.Variable(T + 1)                  # Battery energy state [kWh]
P_imp = cp.Variable(T, nonneg=True)     # Grid import [kW]
P_exp = cp.Variable(T, nonneg=True)     # Grid export [kW]
P_diesel = cp.Variable(T, nonneg=True)  # Diesel backup [kW]
P_curt = cp.Variable(T, nonneg=True)    # Renewable curtailment [kW]
P_peak = cp.Variable(nonneg=True)       # Peak grid import [kW]

constraints = [
    E[0] == E_init,
    E >= soc_min,
    E <= soc_max,
    E[T] >= E_init,                     # Neutral terminal SoC constraint
    P_ch <= P_bat_max,
    P_dis <= P_bat_max,
    P_curt <= renewable,
    P_peak >= P_imp,
    # Power balance at AC microgrid bus
    renewable + P_dis + P_imp + P_diesel == load + P_ch + P_exp + P_curt,
]

for t in range(T):
    constraints.append(E[t + 1] == E[t] + (eta_c * P_ch[t] - P_dis[t] / eta_d) * dt)

if grid_mode == "islanded":
    constraints += [P_imp == 0, P_exp == 0, P_diesel <= diesel_max]
else:
    constraints += [P_diesel == 0]
    if export_tariff <= 0:
        constraints += [P_exp == 0]

cost = (
    cp.sum(cp.multiply(tariff, P_imp) - export_tariff * P_exp) * dt
    + cp.sum(diesel_cost * P_diesel) * dt
    + cp.sum(0.5 * c_deg * (P_ch + P_dis)) * dt
    + demand_charge * P_peak
)

prob = cp.Problem(cp.Minimize(cost), constraints)
prob.solve(solver=cp.CLARABEL)

print(f"Status: {prob.status}")
print(f"Optimal daily cost: \${prob.value:.2f}")
print(f"Peak grid import: {P_peak.value:.1f} kW")

# ------------------------------------------------------------------
# 3. Plot Dispatch & State of Charge
# ------------------------------------------------------------------
hours = np.arange(T) * dt
fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(12, 7), sharex=True)

ax1.plot(hours, load, label="Load [kW]", color="#0f172a", lw=2)
ax1.stackplot(
    hours,
    solar,
    wind,
    P_dis.value,
    P_imp.value + P_diesel.value,
    labels=["Solar PV", "Wind", "Battery Dis.", "Grid / Diesel"],
    colors=["#f59e0b", "#06b6d4", "#10b981", "#ef4444"],
    alpha=0.55,
)
ax1.set_ylabel("Power [kW]")
ax1.set_title("Optimal Microgrid Dispatch — ${params.name}")
ax1.legend(loc="upper left", ncol=5, frameon=False)
ax1.grid(True, alpha=0.25)

ax2.plot(np.arange(T + 1) * dt, 100 * E.value / E_cap, color="#2563eb", lw=2, label="SoC [%]")
ax2.axhline(${params.socMinPct}, color="#94a3b8", ls="--", lw=1, label="SoC Bounds")
ax2.axhline(${params.socMaxPct}, color="#94a3b8", ls="--", lw=1)
ax2.set_ylabel("Battery SoC [%]")
ax2.set_xlabel("Hour of Day")
ax2.set_ylim(0, 100)
ax2.legend(loc="upper right", frameon=False)
ax2.grid(True, alpha=0.25)

plt.tight_layout()
plt.show()
`;
}

export function generateMatlabCode(params: MicrogridParams, timesteps: TimestepResult[]): string {
  const loadArr = timesteps.map((t) => t.loadKw.toFixed(1)).join(' ');
  const solarArr = timesteps.map((t) => t.solarKw.toFixed(1)).join(' ');
  const windArr = timesteps.map((t) => t.windKw.toFixed(1)).join(' ');
  const tariffArr = timesteps.map((t) => t.tariff.toFixed(3)).join(' ');
  const etaSingle = Math.sqrt(params.roundTripEfficiencyPct / 100).toFixed(4);

  return `%% GridLab Microgrid Dispatch Simulation (MATLAB / Optimization Toolbox)
% Preset: ${params.name} (${params.gridMode})
% Run in MATLAB Online or Desktop MATLAB with Optimization Toolbox.

clear; clc; close all;

T = ${timesteps.length};           % 15-minute steps over 24 hours
dt = 0.25;          % hours per step
hours = (0:T-1)' * dt;

% Battery Storage Parameters
E_cap = ${params.batteryCapacityKwh.toFixed(1)};        % [kWh]
P_bat_max = ${params.batteryMaxPowerKw.toFixed(1)};    % [kW]
E_min = ${(params.socMinPct / 100).toFixed(2)} * E_cap;
E_max = ${(params.socMaxPct / 100).toFixed(2)} * E_cap;
E_init = ${(params.initialSocPct / 100).toFixed(2)} * E_cap;
eta_c = ${etaSingle};     % Charge efficiency
eta_d = ${etaSingle};     % Discharge efficiency
c_deg = ${params.degradationCostPerKwh.toFixed(3)};      % [$/kWh throughput]
export_tariff = ${params.allowExport ? params.exportTariff.toFixed(3) : '0.000'};
diesel_cost = ${params.dieselCostPerKwh.toFixed(3)};

% Exported 96-step profiles [kW] and tariff [$/kWh]
load_kw   = [${loadArr}]';
solar_kw  = [${solarArr}]';
wind_kw   = [${windArr}]';
ren_kw    = solar_kw + wind_kw;
tariff    = [${tariffArr}]';

%% Problem-Based Linear Programming Formulation
prob = optimproblem('ObjectiveSense', 'minimize');

P_ch     = optimvar('P_ch', T, 'LowerBound', 0, 'UpperBound', P_bat_max);
P_dis    = optimvar('P_dis', T, 'LowerBound', 0, 'UpperBound', P_bat_max);
P_imp    = optimvar('P_imp', T, 'LowerBound', 0);
P_exp    = optimvar('P_exp', T, 'LowerBound', 0);
P_diesel = optimvar('P_diesel', T, 'LowerBound', 0, 'UpperBound', ${params.dieselMaxKw.toFixed(1)});
P_curt   = optimvar('P_curt', T, 'LowerBound', 0, 'UpperBound', ren_kw);
E        = optimvar('E', T + 1, 'LowerBound', E_min, 'UpperBound', E_max);

% Objective: Daily Energy + Diesel + Battery Degradation Cost
prob.Objective = sum((tariff .* P_imp - export_tariff .* P_exp ...
    + diesel_cost .* P_diesel + 0.5 * c_deg .* (P_ch + P_dis)) * dt);

% Bus Power Balance & Battery Dynamics
prob.Constraints.powerBalance = ren_kw + P_dis + P_imp + P_diesel == load_kw + P_ch + P_exp + P_curt;
prob.Constraints.socInit      = E(1) == E_init;
prob.Constraints.socFinal     = E(T + 1) >= E_init;
prob.Constraints.socDyn       = E(2:T+1) == E(1:T) + (eta_c * P_ch - P_dis / eta_d) * dt;

${
  params.gridMode === 'islanded'
    ? 'prob.Constraints.noGrid = P_imp == 0;\nprob.Constraints.noExport = P_exp == 0;'
    : 'prob.Constraints.noDiesel = P_diesel == 0;'
}

[sol, fval, exitflag] = solve(prob);
fprintf('Exit flag: %d | Daily operating cost: $%.2f\\n', exitflag, fval);

%% Plot Results
figure('Color', 'w', 'Position', [100 100 980 620]);
subplot(2,1,1);
plot(hours, load_kw, 'k-', 'LineWidth', 1.8); hold on;
plot(hours, ren_kw, 'Color', [0.85 0.47 0.02], 'LineWidth', 1.5);
plot(hours, sol.P_dis - sol.P_ch, 'Color', [0.02 0.59 0.41], 'LineWidth', 1.4);
plot(hours, sol.P_imp + sol.P_diesel, 'Color', [0.86 0.15 0.15], 'LineWidth', 1.4);
grid on; ylabel('Power [kW]');
title('Optimal Microgrid Dispatch — ${params.name}');
legend('Load', 'Solar + Wind', 'Battery Net (+Dis/-Ch)', 'Grid / Diesel', 'Location', 'northwest');

subplot(2,1,2);
plot((0:T)' * dt, 100 * sol.E / E_cap, 'Color', [0.15 0.39 0.92], 'LineWidth', 2); hold on;
yline(${params.socMinPct}, '--', 'Color', [0.5 0.5 0.5]);
yline(${params.socMaxPct}, '--', 'Color', [0.5 0.5 0.5]);
grid on; ylim([0 100]); xlabel('Hour of Day'); ylabel('Battery SoC [%]');
`;
}

export function generateCsv(timesteps: TimestepResult[]): string {
  const headers = [
    'step',
    'time',
    'hour',
    'load_kw',
    'solar_kw',
    'wind_kw',
    'renewable_kw',
    'battery_power_kw',
    'battery_charge_kw',
    'battery_discharge_kw',
    'grid_import_kw',
    'grid_export_kw',
    'diesel_kw',
    'curtailed_kw',
    'unserved_kw',
    'soc_pct',
    'energy_kwh',
    'tariff_usd_kwh',
    'step_cost_usd',
  ];

  const rows = timesteps.map((t) =>
    [
      t.step,
      t.timeLabel,
      t.hour.toFixed(2),
      t.loadKw.toFixed(2),
      t.solarKw.toFixed(2),
      t.windKw.toFixed(2),
      t.renewableKw.toFixed(2),
      t.batteryPowerKw.toFixed(2),
      t.batteryChargeKw.toFixed(2),
      t.batteryDischargeKw.toFixed(2),
      t.gridImportKw.toFixed(2),
      t.gridExportKw.toFixed(2),
      t.dieselKw.toFixed(2),
      t.curtailedKw.toFixed(2),
      t.unservedKw.toFixed(2),
      t.socPct.toFixed(2),
      t.energyKwh.toFixed(2),
      t.tariff.toFixed(3),
      t.stepCost.toFixed(3),
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
