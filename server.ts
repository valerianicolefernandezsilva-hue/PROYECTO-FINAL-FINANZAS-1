import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import yfImport from 'yahoo-finance2';

// Handle CJS/ESM interop for default export
const YFClass = (yfImport as any).default || yfImport;
const yahooFinance = new YFClass();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Add JSON body parser
  app.use(express.json());

  // API handler for fetching Yahoo Finance data
  app.post("/api/yfinance", async (req, res) => {
    try {
      const { tickers, period1, period2, interval = '1mo' } = req.body;
      
      if (!tickers || !Array.isArray(tickers) || tickers.length === 0) {
        return res.status(400).json({ error: "No tickers provided." });
      }

      const results: any = {};
      for (const ticker of tickers) {
        try {
          const chartResult = await yahooFinance.chart(ticker, {
            period1: new Date(period1).getTime() / 1000, 
            period2: new Date(period2).getTime() / 1000,
            interval: interval as any,
          });
          results[ticker] = chartResult.quotes;
        } catch (error) {
          console.error(`Failed to fetch for ${ticker}:`, error);
          results[ticker] = null;
        }
      }

      // We might also want to fetch SPY for benchmark if not requested
      res.json(results);
    } catch (error) {
      console.error('Yahoo Finance API Error:', error);
      res.status(500).json({ error: 'Failed to fetch data' });
    }
  });

  // API handler for fetching a single Yahoo Finance quote
  app.get("/api/yfinance-quote", async (req, res) => {
    try {
      const { ticker } = req.query;
      
      if (!ticker || typeof ticker !== 'string') {
        return res.status(400).json({ error: "No ticker provided." });
      }

      const quote = await yahooFinance.quote(ticker);
      res.json(quote);
    } catch (error) {
      console.error('Yahoo Finance API Error (Quote):', error);
      res.status(500).json({ error: 'Failed to fetch quote data' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
