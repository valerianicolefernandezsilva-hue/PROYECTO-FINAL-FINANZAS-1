/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { UploadCloud, CheckCircle, RefreshCw, FileText, Download, AlertCircle, PlayCircle } from 'lucide-react';
import { AssetData, BenchmarkData, ASSETS_DATABASE, BENCHMARK_DATABASE, DATES } from '../data/refinitiv_data';

interface DataImporterProps {
  onImport: (dates: string[], assets: AssetData[], benchmark: BenchmarkData) => void;
  onRestore: () => void;
  currentAssetsCount: number;
  currentDatesCount: number;
}

export default function DataImporter({ onImport, onRestore, currentAssetsCount, currentDatesCount }: DataImporterProps) {
  const [csvContent, setCsvContent] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Generar un string CSV de ejemplo basado en un subconjunto de nuestros datos reales
  const generateSampleCSV = () => {
    const sampleTickers = ['VOO', 'AAPL', 'MSFT', 'GLD', 'TLT'];
    const headers = ['Fecha', 'S_P_500_SPX', ...sampleTickers];
    const rows = [headers.join(',')];

    for (let i = 0; i < DATES.length; i++) {
      const date = DATES[i];
      const bmkPrice = BENCHMARK_DATABASE.prices[i];
      const rowVals = [date, bmkPrice];
      
      sampleTickers.forEach(t => {
        const asset = ASSETS_DATABASE.find(a => a.ticker === t);
        if (asset && asset.prices[i] !== undefined) {
          rowVals.push(asset.prices[i]);
        } else {
          rowVals.push(100);
        }
      });
      rows.push(rowVals.join(','));
    }
    return rows.join('\n');
  };

  const handleDownloadSample = () => {
    const csvString = generateSampleCSV();
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'sample_financial_prices.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleApplySample = () => {
    setCsvContent(generateSampleCSV());
    setErrorMsg(null);
    setSuccessMsg('¡Estructura de datos de plantilla cargada en el editor! Presiona "Aplicar Datos Personalizados" para activar.');
  };

  // Procesar archivo físico subido
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvContent(text);
      setErrorMsg(null);
      setSuccessMsg(`Archivo "${file.name}" cargado con éxito. Revisa el contenido abajo y presiona "Aplicar Datos".`);
    };
    reader.onerror = () => {
      setErrorMsg('Error al leer el archivo físico.');
    };
    reader.readAsText(file);
  };

  // Analítica del CSV para su validación
  const processAndApply = () => {
    if (!csvContent.trim()) {
      setErrorMsg('Por favor escribe, pega o sube un archivo CSV con precios históricos antes de procesar.');
      return;
    }

    try {
      setErrorMsg(null);
      setSuccessMsg(null);

      const lines = csvContent.split('\n').map(l => l.trim()).filter(l => l !== '');
      if (lines.length < 2) {
        throw new Error('El archivo CSV debe tener al menos una fila de cabecera y una fila de datos.');
      }

      // Detectar separador (coma, punto y coma o tabulación)
      const firstLine = lines[0];
      let separator = ',';
      if (firstLine.includes(';')) {
        separator = ';';
      } else if (firstLine.includes('\t')) {
        separator = '\t';
      }

      const headers = firstLine.split(separator).map(h => h.trim().replace(/^["']|["']$/g, ''));
      
      // Buscar columna de Fecha
      let dateColIdx = headers.findIndex(h => {
        const term = h.toLowerCase();
        return term.includes('date') || term.includes('fecha') || term.includes('mes') || term.includes('period') || term.includes('tiempo');
      });
      if (dateColIdx === -1) {
        dateColIdx = 0; // Por defecto la primera
      }

      // Buscar columna de S&P 500 (Benchmark)
      let bmkColIdx = headers.findIndex(h => {
        const term = h.toLowerCase();
        return term === 'spx' || term === 'spy' || term === '^gspc' || term.includes('benchmark') || term.includes('s&p') || term.includes('sp500') || term.includes('market');
      });
      if (bmkColIdx === -1) {
        // Fallback: segunda columna si la primera es fecha
        bmkColIdx = headers.findIndex((_, idx) => idx !== dateColIdx);
      }

      const parsedDates: string[] = [];
      const columnPrices: { [colIdx: number]: number[] } = {};
      
      headers.forEach((_, idx) => {
        if (idx !== dateColIdx) {
          columnPrices[idx] = [];
        }
      });

      for (let r = 1; r < lines.length; r++) {
        const cols = lines[r].split(separator).map(c => c.trim().replace(/^["']|["']$/g, ''));
        // Saltar filas corruptas o incompletas
        if (cols.length < headers.length) continue; 

        const dateVal = cols[dateColIdx] || `Mes ${r}`;
        parsedDates.push(dateVal);

        headers.forEach((_, idx) => {
          if (idx !== dateColIdx) {
            let val = parseFloat(cols[idx]);
            if (isNaN(val)) {
              // Reemplazo robusto por valor anterior o inicial
              const arr = columnPrices[idx];
              val = arr.length > 0 ? arr[arr.length - 1] : 100;
            }
            columnPrices[idx].push(val);
          }
        });
      }

      if (parsedDates.length < 2) {
        throw new Error('Se necesitan al menos 2 meses o periodos para calcular variaciones de retornos.');
      }

      const assets: AssetData[] = [];
      let benchmark: BenchmarkData | null = null;

      headers.forEach((h, idx) => {
        if (idx === dateColIdx) return;

        const prices = columnPrices[idx];
        if (idx === bmkColIdx) {
          benchmark = {
            ticker: h,
            name: `${h} Index (Benchmark Personalizado)`,
            prices
          };
        } else {
          // Detectar sector y tipo de instrumento sugeridos por el ticker o columnas
          const isBond = h.toLowerCase().includes('bond') || h.toLowerCase().includes('shy') || h.toLowerCase().includes('tlt') || h.toLowerCase().includes('bnd');
          const isGold = h.toLowerCase().includes('gld') || h.toLowerCase().includes('oro') || h.toLowerCase().includes('gold');
          assets.push({
            ticker: h,
            name: `${h} (Custom)`,
            sector: isBond ? "Renta Fija" : isGold ? "Materias Primas" : "Otros",
            type: isBond ? "Bono" : isGold ? "Materia Prima" : "Acción",
            marketCap: "N/A",
            volume: "N/A",
            prices
          });
        }
      });

      if (!benchmark) {
        if (assets.length > 0) {
          const first = assets.shift()!;
          benchmark = {
            ticker: first.ticker,
            name: `${first.ticker} (Utilizado como Benchmark)`,
            prices: first.prices
          };
        } else {
          throw new Error('No se detectaron columnas de activos válidas.');
        }
      }

      // Notificar aplicación
      onImport(parsedDates, assets, benchmark);
      
      setSuccessMsg(`¡Base de datos cargada con éxito! Se importaron ${assets.length} activos dinámicos y un benchmark (${benchmark.ticker}) sobre ${parsedDates.length} meses históricos de serie continua.`);
      setCsvContent('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al compilar el archivo CSV. Asegúrate de que las celdas contengan números decimales separados por comas.');
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-gray-100 p-6 space-y-6" id="data-importer-panel">
      
      {/* Explicación de Origen de Datos */}
      <div className="border-b border-gray-100 pb-4 space-y-2">
        <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
          <UploadCloud className="text-blue-600 h-5 w-5" />
          Origen, Configuración e Importación de Datos
        </h3>
        
        <div className="text-xs text-gray-600 leading-relaxed space-y-2.5">
          <p>
            🚀 <strong>¿De dónde salieron los datos actuales?:</strong> Los datos por defecto pregrabados en la herramienta emulan las exportaciones mensuales reales de series continuas de 3 años de <strong>Refinitiv Workspace (LSEG)</strong> correspondientes al periodo de <strong>Junio 2023 - Junio 2026</strong>. Contiene un benchmark global unificado (el índice <strong>S&P 500</strong> con ticker <code>SPX</code>) y un universo diversificado de 30 activos seleccionables que cubren múltiples clases de instrumentos (Renta Variable de 6 sectores, Commodities, Renta Fija con ETFs de bonos de corto/largo plazo y Fondos de Inversión Inmobiliaria).
          </p>
          <p>
            📥 <strong>¿Cómo puedes cargar tus propios datos?:</strong> Puedes importar cualquier matriz de precios en Excel/Python guardándola en formato <strong>CSV plano</strong> (valores separados por comas, punto y coma, o tabs). Las condiciones estructurales son simples:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-gray-500 text-[11px]">
            <li>La primera fila debe contener los nombres (tickers) de las columnas (ej: <code>Fecha,SPX,AAPL,MSFT,NVDA...</code>).</li>
            <li>La columna de fecha/meses se detecta automáticamente si contiene términos como "Fecha", "Date" o similar.</li>
            <li>El modelo de valoración CAPM y OLS usará automáticamente como Benchmark aquella columna que lleve como nombre <code>SPX</code>, <code>SPY</code>, <code>Benchmark</code>, <code>SP500</code> o <code>S_P_500</code>. Cualquier otra columna será tratada como un activo individual diversificado.</li>
            <li>Todas las filas de datos deben contener precios históricos correlativos en orden cronológico (pueden ser de cualquier periodicidad: semanal, mensual, trimestral).</li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Lado izquierdo: Acciones e Instrucciones */}
        <div className="lg:col-span-1 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-widest block">Acciones Rápidas</h4>
            
            {/* Botón Descargar Formato */}
            <button
              onClick={handleDownloadSample}
              className="w-full flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:bg-slate-50 transition-all text-xs text-left"
            >
              <div className="flex gap-2 items-center">
                <FileText className="h-5 w-5 text-indigo-500" />
                <div>
                  <span className="font-semibold block text-slate-900">Descargar Plantilla CSV</span>
                  <span className="text-[10px] text-gray-400">Excelente para ver la estructura</span>
                </div>
              </div>
              <Download className="h-4 w-4 text-gray-400" />
            </button>

            {/* Botón Cargar Datos de Ejemplo en Editor */}
            <button
              onClick={handleApplySample}
              className="w-full flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:bg-slate-50 transition-all text-xs text-left"
            >
              <div className="flex gap-2 items-center">
                <PlayCircle className="h-5 w-5 text-emerald-500" />
                <div>
                  <span className="font-semibold block text-slate-900">Usar Plantilla de Ejemplo</span>
                  <span className="text-[10px] text-gray-400">Prellena el editor con un subconjunto</span>
                </div>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-300" />
            </button>

            {/* Botón Restaurar Base de Datos Refinitiv */}
            <button
              onClick={onRestore}
              className="w-full flex items-center justify-between p-3 rounded-lg border border-blue-100 bg-blue-50/50 hover:bg-blue-50 transition-all text-xs text-left"
            >
              <div className="flex gap-2 items-center">
                <RefreshCw className="h-5 w-5 text-blue-600 animate-spin-hover" />
                <div>
                  <span className="font-semibold block text-blue-800">Restaurar Base UPB Refinitiv</span>
                  <span className="text-[10px] text-blue-600/70">Vuelve a los 30 activos del Trabajo</span>
                </div>
              </div>
            </button>
          </div>

          {/* Estadísticas de la Base cargada actualmente */}
          <div className="bg-slate-50 p-4 border border-slate-100 rounded-lg space-y-1.5 text-xs text-slate-600">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Estado de la Base de Activos Activa</span>
            <div className="flex justify-between font-mono py-1 border-b border-slate-200/50">
              <span>Activos Cargados:</span>
              <strong className="text-slate-900">{currentAssetsCount}</strong>
            </div>
            <div className="flex justify-between font-mono py-1">
              <span>Periodos Históricos (fechas):</span>
              <strong className="text-slate-900">{currentDatesCount} meses</strong>
            </div>
          </div>
        </div>

        {/* Lado derecho: Campo de texto Editor CSV */}
        <div className="lg:col-span-2 space-y-3.5">
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-gray-800 uppercase tracking-widest block">Editor de Datos Planos (CSV)</span>
            <div className="flex gap-2 items-center">
              
              {/* Botón Subir Archivo Físico */}
              <input
                type="file"
                accept=".csv, .txt"
                onChange={handleFileUpload}
                ref={fileInputRef}
                className="hidden"
                id="physical-file-input"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UploadCloud className="h-3.5 w-3.5" /> Subir archivo .CSV
              </button>
            </div>
          </div>

          <textarea
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder="Pega las líneas de tu archivo CSV aquí, o arrastra/sube un archivo. formato sugerido:
Fecha,SPX,AAPL,MSFT,NVDA,GLD
Jun 2023,4400,179.58,335.02,38.95,160.01
Jul 2023,4500,196.45,335.92,41.62,162.33
..."
            className="w-full h-[180px] bg-slate-900 text-slate-200 p-4 rounded-xl font-mono text-xs focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            id="csv-text-editor"
          />

          {/* Mensajes de feedback */}
          {errorMsg && (
            <div className="bg-red-50 text-red-800 p-3 rounded-lg border border-red-100 flex items-start gap-2 text-xs leading-relaxed" id="import-error-banner">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-50 text-emerald-800 p-3 rounded-lg border border-emerald-100 flex items-start gap-2 text-xs leading-relaxed" id="import-success-banner">
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Botón de envío principal */}
          <button
            onClick={processAndApply}
            className="w-full bg-slate-950 hover:bg-slate-900 border border-slate-800 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-2"
            id="apply-import-btn"
          >
            <CheckCircle className="h-4 w-4" /> Aplicar Datos Personalizados
          </button>
        </div>

      </div>

    </div>
  );
}
