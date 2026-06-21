/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, Layers, Award, Sparkles, BookOpen, Clock, 
  HelpCircle, Percent, Settings, ChevronRight, Loader2, Globe 
} from 'lucide-react';
import { computeAllMetrics } from './lib/calc_cache';
import RiskReturnModule from './components/RiskReturnModule';
import PortfolioOptimizationModule from './components/PortfolioOptimizationModule';
import CapmValuationModule from './components/CapmValuationModule';
import ReadmeViewer from './components/ReadmeViewer';

// Importar base de datos de origen y tipos
import { ASSETS_DATABASE, BENCHMARK_DATABASE, DATES, AssetData, BenchmarkData } from './data/refinitiv_data';
import DataImporter from './components/DataImporter';

export default function App() {
  // Pestaña activa
  const [activeTab, setActiveTab] = useState<'risk-return' | 'optimizer' | 'capm' | 'ai-audit' | 'readme'>('risk-return');

  // Control Maestro Global de Tasa Libre de Riesgo (Risk-free Rate) y Frecuencia
  const [rfAnnual, setRfAnnual] = useState<number>(0.04); // Default 4%
  const [isFetchingRf, setIsFetchingRf] = useState<boolean>(false);
  const [dataFrequency, setDataFrequency] = useState<string>('monthly');

  const periodsPerYear = useMemo(() => {
    switch (dataFrequency) {
      case 'daily': return 252;
      case 'weekly': return 52;
      case 'monthly': return 12;
      case 'bimonthly': return 6;
      case 'quarterly': return 4;
      case '4monthly': return 3;
      case 'semiannual': return 2;
      case 'annual': return 1;
      default: return 12;
    }
  }, [dataFrequency]);

  const fetchRfRate = async () => {
    try {
      setIsFetchingRf(true);
      const res = await fetch('/api/yfinance-quote?ticker=^IRX');
      if (!res.ok) throw new Error('Failed to fetch IRX rate');
      const data = await res.json();
      if (data.regularMarketPrice) {
        // Yield is returned in percentage e.g. 4.5
        setRfAnnual(Number((data.regularMarketPrice / 100).toFixed(4)));
      }
    } catch (e) {
      console.error(e);
      alert('Error obteniendo la tasa libre de riesgo de Yahoo Finance.');
    } finally {
      setIsFetchingRf(false);
    }
  };

  // Control de visibilidad del importador de datos
  const [showImporter, setShowImporter] = useState<boolean>(false);

  // Estados de Base de Datos Financiera Personalizable
  const [customAssets, setCustomAssets] = useState<AssetData[]>(ASSETS_DATABASE);
  const [customBenchmark, setCustomBenchmark] = useState<BenchmarkData>(BENCHMARK_DATABASE);
  const [customDates, setCustomDates] = useState<string[]>(DATES);

  // Computar métricas unificadas dinámicamente según la tasa Rf y la base de datos activa
  const metrics = useMemo(() => {
    return computeAllMetrics(rfAnnual, periodsPerYear, customAssets, customBenchmark);
  }, [rfAnnual, periodsPerYear, customAssets, customBenchmark]);

  // Funciones callback para importación masiva y restauración
  const handleImport = (newDates: string[], newAssets: AssetData[], newBenchmark: BenchmarkData) => {
    setCustomDates(newDates);
    setCustomAssets(newAssets);
    setCustomBenchmark(newBenchmark);
  };

  const handleRestore = () => {
    setCustomDates(DATES);
    setCustomAssets(ASSETS_DATABASE);
    setCustomBenchmark(BENCHMARK_DATABASE);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white" id="app-root">
      
      {/* HEADER PRINCIPAL DE LA TERMINAL DE TRABAJO */}
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800" id="terminal-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          
          {/* Logo y Branding Académico */}
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2.5 rounded-xl text-white shadow-inner flex items-center justify-center">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] bg-blue-500/20 text-blue-400 font-bold px-2 py-0.5 rounded-full border border-blue-500/30 uppercase tracking-widest font-mono">
                  Finanzas I (Gestion 2026)
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 uppercase tracking-widest font-mono">
                  UPB La Paz
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white mt-1">
                Visualizador de Portafolios & CAPM
              </h1>
            </div>
          </div>

          {/* Panel de Controles Maestros Flotante */}
          <div className="flex flex-wrap items-center gap-4 bg-slate-800 border border-slate-705 p-3 rounded-xl shadow-xs">
            
            {/* Global Tasa Libre de Riesgo (Display only) */}
            <div className="flex items-center gap-3 border-r border-slate-700 pr-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                <Percent className="h-4 w-4 text-blue-400" />
                <span>Tasa Libre Riesgo (<strong className="text-white font-mono">Rf</strong>):</span>
              </div>
              <span className="bg-slate-900 border border-slate-700 px-2 py-1 rounded-md text-emerald-400 font-mono text-xs font-bold shadow-inner">
                {(rfAnnual * 100).toFixed(2)}%
              </span>
            </div>

            {/* Frecuencia de Datos Global */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                <Clock className="h-4 w-4 text-amber-400" />
                <span>Frecuencia Datos:</span>
              </div>
              <select 
                value={dataFrequency}
                onChange={(e) => setDataFrequency(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 text-xs font-mono"
              >
                <option value="daily">Diaria</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensual</option>
                <option value="bimonthly">Bimestral</option>
                <option value="quarterly">Trimestral</option>
                <option value="4monthly">Cuatrimestral</option>
                <option value="semiannual">Semestral</option>
                <option value="annual">Anual</option>
              </select>
            </div>

            {/* Fecha UTC de Auditoría */}
            <div className="hidden sm:flex items-center gap-1.5 text-slate-400 text-xs pl-3 border-l border-slate-700 font-mono">
              <Clock className="h-4 w-4 text-slate-400" />
              <span>9-Jun-2026</span>
            </div>

          </div>

        </div>
      </header>

      {/* BARRA DE NAVEGACIÓN TABULAR */}
      <div className="bg-white border-b border-slate-200/80 sticky top-0 z-40 shadow-xs" id="navigation-bar">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-1">
          <nav className="flex space-x-1 py-1.5 overflow-x-auto scrollbar-none" aria-label="Tabs">
            
            {/* Tab 1 */}
            <button
              onClick={() => setActiveTab('risk-return')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shrink-0 ${
                activeTab === 'risk-return'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              id="tab-risk-return"
            >
              <TrendingUp className="h-4 w-4" />
              Módulo 1: Riesgo y Rentabilidad
            </button>

            {/* Tab 2 */}
            <button
              onClick={() => setActiveTab('optimizer')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shrink-0 ${
                activeTab === 'optimizer'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              id="tab-optimizer"
            >
              <Layers className="h-4 w-4" />
              Módulo 2: Optimización Markowitz
            </button>

            {/* Tab 3 */}
            <button
              onClick={() => setActiveTab('capm')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shrink-0 ${
                activeTab === 'capm'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              id="tab-capm"
            >
              <Award className="h-4 w-4" />
              Módulo 3: Valoración CAPM
            </button>

            {/* Tab 4 */}
            <button
              onClick={() => setActiveTab('readme')}
              className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shrink-0 ${
                activeTab === 'readme'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              id="tab-readme"
            >
              <BookOpen className="h-4 w-4 text-blue-500" />
              Código & Manual [README]
            </button>

          </nav>

          {/* Botón para abrir el panel de importación independiente */}
          <button
            onClick={() => setShowImporter(!showImporter)}
            className={`px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              showImporter
                ? 'bg-blue-650 bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
            id="btn-toggle-importer"
          >
            <Settings className={`h-4 w-4 ${showImporter ? 'rotate-45' : ''} transition-transform duration-300`} />
            {showImporter ? 'Cerrar Importador' : 'Cargar Mis Datos (CSV / Excel)'}
          </button>
        </div>
      </div>

      {/* CONTENEDOR DE CONTENIDO PRINCIPAL */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" id="main-content">
        
        {/* Panel de Importación de Datos Colapsable */}
        {showImporter && (
          <div className="mb-8 transition-all duration-300 animate-slide-down">
            <DataImporter 
              onImport={handleImport} 
              onRestore={handleRestore}
              currentAssetsCount={customAssets.length}
              currentDatesCount={customDates.length}
              rfAnnual={rfAnnual}
              onRfChange={setRfAnnual}
              isFetchingRf={isFetchingRf}
              onFetchRfRate={fetchRfRate}
              globalFrequency={dataFrequency}
            />
          </div>
        )}

        {/* Renderizado Condicional de Módulos */}
        {activeTab === 'risk-return' && (
          <RiskReturnModule 
            metrics={metrics} 
            rfAnnual={rfAnnual} 
            assetsDb={customAssets}
            benchmarkDb={customBenchmark}
            dates={customDates}
            periodsPerYear={periodsPerYear}
          />
        )}

        {activeTab === 'optimizer' && (
          <PortfolioOptimizationModule 
            rfAnnual={rfAnnual} 
            assetsDb={customAssets}
            dates={customDates}
            periodsPerYear={periodsPerYear}
          />
        )}

        {activeTab === 'capm' && (
          <CapmValuationModule 
            metrics={metrics} 
            rfAnnual={rfAnnual} 
            assetsDb={customAssets}
            benchmarkDb={customBenchmark}
            periodsPerYear={periodsPerYear}
          />
        )}

        {activeTab === 'readme' && (
          <ReadmeViewer />
        )}

      </main>

      {/* FOOTER ACADÉMICO */}
      <footer className="bg-slate-900 text-slate-400 text-xs py-8 border-t border-slate-800" id="terminal-footer">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="text-center md:text-left space-y-1">
            <p className="text-slate-100 font-semibold font-mono">TRABAJO FINAL INTEGRADO — FINANZAS I</p>
            <p className="text-[11px] text-slate-400">Universidad Privada Boliviana (UPB) · Sede La Paz · Gestión 2026</p>
          </div>
          
          <div className="flex flex-col items-center md:items-end text-[11px] space-y-1">
            <span className="text-slate-300 font-medium">Herramienta 100% Autónoma y Autoejecutable</span>
            <p className="text-slate-500">Desarrollado con datos de Refinitiv Workspace utilizando Vite, React, Recharts y Tailwind CSS.</p>
          </div>
        </div>
      </footer>

    </div>
  );
}
