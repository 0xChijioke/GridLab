import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { generateCsv, generateMatlabCode, generatePythonCode } from '../lib/codeGenerators';
import { MicrogridParams, TimestepResult } from '../types/microgrid';

interface ExportViewProps {
  params: MicrogridParams;
  timesteps: TimestepResult[];
}

type ExportFormat = 'python' | 'matlab' | 'csv';

const FORMAT_META: Record<
  ExportFormat,
  { label: string; filename: string; mime: string; note: string }
> = {
  python: {
    label: 'Python (Colab / CVXPY)',
    filename: 'microgrid_dispatch.py',
    mime: 'text/x-python;charset=utf-8',
    note: 'Ready to paste directly into Google Colab. Uses cvxpy (CLARABEL LP solver), numpy, and matplotlib with your exact 96-step curves.',
  },
  matlab: {
    label: 'MATLAB (.m Script)',
    filename: 'microgrid_dispatch.m',
    mime: 'text/plain;charset=utf-8',
    note: 'Uses MATLAB Optimization Toolbox (optimproblem) to replicate this microgrid formulation in desktop MATLAB or MATLAB Online.',
  },
  csv: {
    label: 'Simulation Data (CSV)',
    filename: 'microgrid_results.csv',
    mime: 'text/csv;charset=utf-8',
    note: 'Full 96-step 15-minute time series including solar, wind, load, battery power, SoC, grid/diesel flows, curtailment, and interval cost.',
  },
};

export const ExportView: React.FC<ExportViewProps> = ({ params, timesteps }) => {
  const [format, setFormat] = useState<ExportFormat>('python');
  const [copied, setCopied] = useState(false);

  const code = useMemo(() => {
    if (format === 'python') return generatePythonCode(params, timesteps);
    if (format === 'matlab') return generateMatlabCode(params, timesteps);
    return generateCsv(timesteps);
  }, [format, params, timesteps]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = code;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const meta = FORMAT_META[format];
    const blob = new Blob([code], { type: meta.mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = meta.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            Export to Python, MATLAB & CSV
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 max-w-2xl">
            {FORMAT_META[format].note}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 text-slate-700 bg-white rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download {FORMAT_META[format].filename}
          </button>
        </div>
      </div>

      {/* Format Tabs */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
        {(['python', 'matlab', 'csv'] as ExportFormat[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFormat(key);
              setCopied(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              format === key
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {FORMAT_META[key].label}
          </button>
        ))}
      </div>

      {/* Generated Code Block */}
      <div className="p-5 bg-slate-950 overflow-x-auto max-h-[540px] overflow-y-auto">
        <pre className="text-xs leading-relaxed font-mono text-slate-200 whitespace-pre">
          {code}
        </pre>
      </div>
    </section>
  );
};
