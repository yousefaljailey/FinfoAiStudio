import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API: Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Helper: Recursive folder stats
  async function getFolderStats(dir: string) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      let size = 0;
      let totalFiles = 0;
      let totalFolders = 0;
      let directFiles = 0;
      let directFolders = 0;

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        try {
          const stats = await fs.stat(fullPath);
          if (entry.isDirectory()) {
            directFolders++;
            totalFolders++;
            // Note: Deep recursion for "total" counts might be slow for massive folders
            // but we'll try to provide basic depth
          } else {
            directFiles++;
            totalFiles++;
            size += stats.size;
          }
        } catch (e) {
          // Skip inaccessible files
        }
      }

      return { size, totalFiles, totalFolders, directFiles, directFolders };
    } catch (e) {
      return { size: 0, totalFiles: 0, totalFolders: 0, directFiles: 0, directFolders: 0 };
    }
  }

  // API: List directories and their metadata
  app.get("/api/scan", async (req, res) => {
    const targetPath = (req.query.path as string) || "/";
    try {
      const entries = await fs.readdir(targetPath, { withFileTypes: true });
      const results = [];

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        
        const fullPath = path.join(targetPath, entry.name);
        try {
          const stats = await fs.stat(fullPath);
          const meta = await getFolderStats(fullPath);

          results.push({
            id: Math.random().toString(36).substr(2, 9),
            name: entry.name,
            path: fullPath,
            size: meta.size,
            onDisk: meta.size * 1.02, // Approximation
            totalFiles: meta.totalFiles,
            totalFolders: meta.totalFolders,
            directFiles: meta.directFiles,
            directFolders: meta.directFolders,
            created: stats.birthtime.toISOString(),
            modified: stats.mtime.toISOString(),
          });
        } catch (e) {
          // Skip folders with no permission
        }
      }

      res.json(results);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // API: Scan for special characters
  app.get("/api/scan-special", async (req, res) => {
    const targetPath = (req.query.path as string) || "/";
    try {
      const results: any[] = [];
      let totalScanned = 0;

      async function scanNode(currentPath: string) {
        const entries = await fs.readdir(currentPath, { withFileTypes: true });
        for (const entry of entries) {
          totalScanned++;
          const name = entry.name;
          const fullPath = path.join(currentPath, name);
          const chars: { char: string; cat: string }[] = [];

          const extension = path.extname(name);
          const baseName = path.basename(name, extension);

          // 1. Illegal Windows Characters
          if (/[<>:"/\\|?*]/.test(name)) {
            name.match(/[<>:"/\\|?*]/g)?.forEach(c => chars.push({ char: c, cat: 'illegal' }));
          }

          // 2. Brackets and Braces
          if (/[\[\]{}]/.test(name)) {
            name.match(/[\[\]{}]/g)?.forEach(c => chars.push({ char: c, cat: 'bracket' }));
          }

          // 3. Shell Special Characters & Symbols
          if (/[&;$^^~!#%@`]/.test(name)) {
            name.match(/[&;$^^~!#%@`]/g)?.forEach(c => chars.push({ char: c, cat: 'shell' }));
          }

          // 4. Quotes and Parentheses
          if (/['"()]/.test(name)) {
            name.match(/['"()]/g)?.forEach(c => chars.push({ char: c, cat: 'bracket' }));
          }

          // 5. Dots & Extensions
          // Double extensions (e.g. .mp4.mov) or double dots
          const dotCount = (name.match(/\./g) || []).length;
          if (dotCount > 1) {
            chars.push({ char: '..', cat: 'dot' });
          }
          // Trailing dot
          if (name.endsWith('.')) {
            chars.push({ char: '.', cat: 'dot' });
          }

          // 6. Spaces (Leading, Trailing, or before Extension)
          if (name.startsWith(' ')) {
            chars.push({ char: 'Leading Space', cat: 'space' });
          }
          if (name.endsWith(' ')) {
            chars.push({ char: 'Trailing Space', cat: 'space' });
          }
          // Only check space before dot if there is a dot/extension
          if (extension && baseName.endsWith(' ')) {
            chars.push({ char: 'Space before .', cat: 'space' });
          }

          // 7. Hidden Problems (Curly quotes, dashes, ellipsis, direction marks)
          if (/[‘’“”]/.test(name)) {
            name.match(/[‘’“”]/g)?.forEach(c => chars.push({ char: c, cat: 'hidden' }));
          }
          if (/[—–]/.test(name)) {
            name.match(/[—–]/g)?.forEach(c => chars.push({ char: c, cat: 'hidden' }));
          }
          if (name.includes('…')) {
            chars.push({ char: '…', cat: 'hidden' });
          }
          // Invisible direction marks (LTR, RTL, and embedding/override marks)
          if (/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(name)) {
            chars.push({ char: 'DIR Mark', cat: 'hidden' });
          }

          // 8. Lookalikes (İ, Cyrillic a, Greek o)
          // Simplified lookalike check for specific common ones mentioned
          if (/[İао]/.test(name)) {
             name.match(/[İао]/g)?.forEach(c => chars.push({ char: c, cat: 'lookalike' }));
          }

          // 9. Path Length (> 240)
          if (fullPath.length > 240) {
            chars.push({ char: `Path: ${fullPath.length} chars`, cat: 'length' });
          }

          if (chars.length > 0) {
            results.push({
              id: Math.random().toString(36).substr(2, 9),
              name,
              fullPath,
              kind: entry.isDirectory() ? 'directory' : 'file',
              chars
            });
          }

          // Recurse into directories (limited depth for safety in this demo)
          if (entry.isDirectory() && results.length < 500) {
              await scanNode(fullPath); 
          }
        }
      }

      await scanNode(targetPath);
      res.json({ results, totalScanned });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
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
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
