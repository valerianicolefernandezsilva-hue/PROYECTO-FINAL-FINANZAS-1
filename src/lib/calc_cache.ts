/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ASSETS_DATABASE, BENCHMARK_DATABASE } from '../data/refinitiv_data';
import { 
  calculateReturns, 
  mean, 
  standardDeviation, 
  calculateMaxDrawdown, 
  calculateDownsideDeviation, 
  calculateHistoricalVaR95, 
  calculateExpectedShortfall95, 
  estimateOLS 
} from './finance_math';
import { PerformanceMetrics } from '../types';

/**
 * Computa de forma unificada el set completo de indicadores para todos los activos
 * basándose en una tase libre de riesgo anualizada dinámica.
 */
export function computeAllMetrics(
  rfAnnual: number,
  assetsDb = ASSETS_DATABASE,
  benchmarkDb = BENCHMARK_DATABASE
): PerformanceMetrics[] {
  const benchmarkPrices = benchmarkDb.prices;
  const benchmarkReturns = calculateReturns(benchmarkPrices);
  const benchmarkAnnReturn = mean(benchmarkReturns) * 12;
  const rfMonthly = rfAnnual / 12;

  return assetsDb.map(asset => {
    const assetReturns = calculateReturns(asset.prices);
    
    // 1. Retorno esperado anualizado (R_mensual_medio * 12)
    const annualReturn = mean(assetReturns) * 12;
    
    // 2. Volatilidad anualizada (DesvEst_mensual * sqrt(12))
    const annualVolatility = standardDeviation(assetReturns) * Math.sqrt(12);
    
    // 3. Sharpe Ratio
    const sharpeRatio = annualVolatility === 0 ? 0 : (annualReturn - rfAnnual) / annualVolatility;
    
    // 4. Sortino Ratio
    const downsideDevMonthly = calculateDownsideDeviation(assetReturns, rfMonthly);
    const annualDownsideVolatility = downsideDevMonthly * Math.sqrt(12);
    const sortinoRatio = annualDownsideVolatility === 0 ? 0 : (annualReturn - rfAnnual) / annualDownsideVolatility;
    
    // 5. Máximo Drawdown
    const maxDrawdown = calculateMaxDrawdown(asset.prices);
    
    // 6. Value at Risk (VaR 95% mensual histórico)
    const var95 = calculateHistoricalVaR95(assetReturns);
    
    // 7. Conditional Value at Risk (CVaR 95% mensual histórico)
    const cvar95 = calculateExpectedShortfall95(assetReturns, var95);
    
    // 8. Calmar Ratio
    const calmarRatio = maxDrawdown === 0 ? 0 : annualReturn / maxDrawdown;
    
    // 9. Beta por regresión OLS y R_cuadrado (R^2)
    const ols = estimateOLS(assetReturns, benchmarkReturns);
    
    // 10. Alfa de Jensen anualizado: R_i - [ R_f + Beta_i * (R_m - R_f) ]
    const expectedCapmReturn = rfAnnual + ols.beta * (benchmarkAnnReturn - rfAnnual);
    const alphaJensen = annualReturn - expectedCapmReturn;

    return {
      ticker: asset.ticker,
      name: asset.name,
      sector: asset.sector,
      type: asset.type,
      annualReturn,
      annualVolatility,
      sharpeRatio,
      sortinoRatio,
      maxDrawdown,
      var95,
      cvar95,
      calmarRatio,
      beta: ols.beta,
      alphaJensen,
      rSquared: ols.rSquared
    };
  });
}
