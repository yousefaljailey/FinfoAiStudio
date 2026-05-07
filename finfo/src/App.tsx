import { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Folder, 
  File, 
  ChevronLeft, 
  ChevronRight, 
  ArrowRight, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  HardDrive,
  ListFilter,
  Layers,
  Calendar,
  MoreVertical,
  MousePointer2,
  Scan
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Types & Constants ---

type ViewMode = 'info' | 'spchar';
type SortKey = 'size' | 'name' | 'files' | 'date';

interface FolderData {
  id: string;
  name: string;
  path: string;
  size: number;
  onDisk: number;
  totalFiles: number;
  totalFolders: number;
  directFiles: number;
  directFolders: number;
  created: string;
  modified: string;
}

interface SpecialCharResult {
  id: string;
  name: string;
  fullPath: string;
  kind: 'file' | 'directory';
  chars: { char: string; cat: string }[];
}

const CATEGORIES = {
  all: { label: 'All Warnings', color: 'text-[#8E9299]', bg: 'bg-white/5', border: 'border-white/10' },
  illegal: { label: 'Windows Forbidden', color: 'text-rose-400', bg: 'bg-rose-400/10', border: 'border-rose-400/30' },
  shell: { label: 'Shell/Symbols', color: 'text-amber-400', bg: 'bg-amber-400/10', border: 'border-amber-400/30' },
  bracket: { label: 'Brackets/Parens', color: 'text-blue-400', bg: 'bg-blue-400/10', border: 'border-blue-400/30' },
  dot: { label: 'Extension Fix', color: 'text-orange-400', bg: 'bg-orange-400/10', border: 'border-orange-400/30' },
  space: { label: 'Bad Spacing', color: 'text-indigo-400', bg: 'bg-indigo-400/10', border: 'border-indigo-400/30' },
  hidden: { label: 'Hidden Problems', color: 'text-emerald-400', bg: 'bg-emerald-400/10', border: 'border-emerald-400/30' },
  lookalike: { label: 'Lookalikes', color: 'text-purple-400', bg: 'bg-purple-400/10', border: 'border-purple-400/30' },
  length: { label: 'Long Paths', color: 'text-fuchsia-400', bg: 'bg-fuchsia-400/10', border: 'border-fuchsia-400/30' },
};

// --- Utilities ---

const formatSize = (bytes: number) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(i < 2 ? 0 : 2)) + ' ' + sizes[i];
};

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString(undefined, { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
};

// --- Mock Data Service ---

const generateMockScan = (path: string): FolderData[] => {
  const folders = ['node_modules', 'src', 'public', 'dist', '.git', 'assets', 'lib', 'tests', 'docs', 'scripts'];
  return folders.map(name => {
    const size = Math.random() * 1024 * 1024 * 500;
    return {
      id: Math.random().toString(36).substr(2, 9),
      name,
      path: `${path}/${name}`,
      size,
      onDisk: size * 1.05,
      totalFiles: Math.floor(Math.random() * 5000),
      totalFolders: Math.floor(Math.random() * 200),
      directFiles: Math.floor(Math.random() * 50),
      directFolders: Math.floor(Math.random() * 10),
      created: '2023-11-20',
      modified: new Date().toISOString()
    };
  });
};

const generateMockSpecialChars = (): SpecialCharResult[] => {
  return [
    { id: '1', name: 'report [final].pdf', fullPath: '/documents/report [final].pdf', kind: 'file', chars: [{ char: '[', cat: 'bracket' }, { char: ']', cat: 'bracket' }] },
    { id: '2', name: 'data_&_notes.txt', fullPath: '/data/data_&_notes.txt', kind: 'file', chars: [{ char: '&', cat: 'shell' }] },
    { id: '3', name: '🔥 project_alpha', fullPath: '/projects/🔥 project_alpha', kind: 'directory', chars: [{ char: '🔥', cat: 'emoji' }, { char: ' ', cat: 'space' }] },
    { id: '4', name: 'bad:file.log', fullPath: '/logs/bad:file.log', kind: 'file', chars: [{ char: ':', cat: 'illegal' }] },
    { id: '5', name: 'résumé.docx', fullPath: '/personal/résumé.docx', kind: 'file', chars: [{ char: 'é', cat: 'unicode' }] },
  ];
};

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('info');
  const [path, setPath] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scanResults, setScanResults] = useState<FolderData[]>([]);
  const [scResults, setScResults] = useState<SpecialCharResult[]>([]);
  const [totalScanned, setTotalScanned] = useState(0);
  const [scFilter, setScFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('size');
  const [history, setHistory] = useState<{path: string, results: FolderData[]}[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const startScan = async () => {
    if (!path) return;
    setIsScanning(true);
    setProgress(0);
    setError(null);

    try {
      // Simulate progress bar while waiting for server
      const progressInterval = setInterval(() => {
        setProgress(prev => Math.min(prev + 5, 95));
      }, 100);

      if (viewMode === 'info') {
        const response = await fetch(`/api/scan?path=${encodeURIComponent(path)}`);
        if (!response.ok) throw new Error('Failed to scan directory. Check path permissions.');
        const data = await response.json();
        
        clearInterval(progressInterval);
        setProgress(100);
        
        setScanResults(data);
        const newEntry = { path, results: data };
        setHistory(prev => [...prev.slice(0, historyIndex + 1), newEntry]);
        setHistoryIndex(prev => prev + 1);
      } else {
        const response = await fetch(`/api/scan-special?path=${encodeURIComponent(path)}`);
        if (!response.ok) throw new Error('Failed to scan for special characters.');
        const data = await response.json();
        
        clearInterval(progressInterval);
        setProgress(100);
        
        setScResults(data.results);
        setTotalScanned(data.totalScanned);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsScanning(false);
    }
  };

  const [error, setError] = useState<string | null>(null);

  const handleDrillDown = (folder: FolderData) => {
    setPath(folder.path);
    startScan();
  };

  const handleBack = () => {
    if (historyIndex > 0) {
      const entry = history[historyIndex - 1];
      setHistoryIndex(prev => prev - 1);
      setPath(entry.path);
      setScanResults(entry.results);
    }
  };

  const handleForward = () => {
    if (historyIndex < history.length - 1) {
      const entry = history[historyIndex + 1];
      setHistoryIndex(prev => prev + 1);
      setPath(entry.path);
      setScanResults(entry.results);
    }
  };

  const sortedResults = [...scanResults].sort((a, b) => {
    if (sortKey === 'size') return b.size - a.size;
    if (sortKey === 'files') return b.totalFiles - a.totalFiles;
    if (sortKey === 'date') return new Date(b.modified).getTime() - new Date(a.modified).getTime();
    return a.name.localeCompare(b.name);
  });

  const filteredScResults = scFilter === 'all' 
    ? scResults 
    : scResults.filter(r => r.chars.some(c => c.cat === scFilter));

  const totalSize = scanResults.reduce((acc, curr) => acc + curr.size, 0);
  const totalDisk = scanResults.reduce((acc, curr) => acc + curr.onDisk, 0);
  const totalFiles = scanResults.reduce((acc, curr) => acc + curr.totalFiles, 0);

  return (
    <div className="flex flex-col h-screen bg-[#0C0C10] text-[#E8E8F2] font-sans selection:bg-[#7b8ff7]/30">
      {/* Top Bar */}
      <div className="flex items-center gap-4 px-6 py-4 bg-[#13131A] border-b border-[#26263A] shrink-0">
        <div className="flex items-center gap-2 group cursor-default">
          <div className="w-6 h-6 bg-[#7b8ff7] rounded flex items-center justify-center text-white font-black text-xs">F</div>
          <h1 className="text-sm font-bold tracking-tight text-[#7b8ff7]">finfo <span className="text-[#6A6A82] font-normal italic ml-1">/ folder inspector</span></h1>
        </div>
        
        <div className="flex-1 max-w-3xl relative">
          <input 
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && startScan()}
            placeholder="Paste or type a folder path..."
            className="w-full bg-[#1B1B24] border border-[#26263A] rounded-lg py-2 px-4 text-xs font-mono text-[#E8E8F2] placeholder-[#6A6A82] outline-none focus:border-[#7b8ff7] focus:ring-4 focus:ring-[#7b8ff7]/10 transition-all"
          />
        </div>

        <button 
          onClick={startScan}
          disabled={isScanning || !path}
          className="bg-[#7b8ff7] hover:bg-[#8A9CFF] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold px-6 py-2 rounded-lg transition-all shadow-lg shadow-[#7b8ff7]/20 flex items-center gap-2"
        >
          {isScanning ? 'Scanning...' : 'Scan Path'}
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex px-6 bg-[#13131A] border-b border-[#26263A] shrink-0">
        {[
          { id: 'info', label: 'Folder Info', icon: Layers },
          { id: 'spchar', label: 'Special Chars', icon: Search }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setViewMode(tab.id as ViewMode)}
            className={`flex items-center gap-2 px-6 py-3 text-xs font-bold transition-all relative ${
              viewMode === tab.id ? 'text-[#7b8ff7]' : 'text-[#6A6A82] hover:text-[#E8E8F2]'
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
            {viewMode === tab.id && (
              <motion.div layoutId="tabActive" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#7b8ff7]" />
            )}
          </button>
        ))}
      </div>

      {/* Progress & Filters */}
      <AnimatePresence>
        {isScanning && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-[#13131A] px-6 py-3 border-b border-[#26263A] overflow-hidden"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-[#6A6A82] font-mono tracking-wider uppercase">Indexing directory structure...</span>
              <span className="text-[10px] text-[#7b8ff7] font-mono">{progress}%</span>
            </div>
            <div className="h-1 bg-[#1B1B24] rounded-full overflow-hidden">
              <motion.div 
                className="h-full bg-[#7b8ff7]"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* View Logic */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {viewMode === 'info' ? (
          <>
            {/* Controls */}
            <div className="flex items-center justify-between px-6 py-3 border-b border-[#26263A] shrink-0">
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleBack}
                  disabled={historyIndex <= 0}
                  className="p-1 text-[#6A6A82] hover:text-[#E8E8F2] disabled:opacity-20 transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
                <button 
                  onClick={handleForward}
                  disabled={historyIndex >= history.length - 1}
                  className="p-1 text-[#6A6A82] hover:text-[#E8E8F2] disabled:opacity-20 transition-colors"
                >
                  <ChevronRight size={18} />
                </button>
                <div className="w-[1px] h-4 bg-[#26263A] mx-1" />
                <span className="text-[10px] text-[#6A6A82] font-mono truncate max-w-md">{path || 'Root'}</span>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-[#6A6A82] font-bold mr-2 uppercase tracking-tight">Sort</span>
                  {(['size', 'name', 'files', 'date'] as SortKey[]).map(key => (
                    <button
                      key={key}
                      onClick={() => setSortKey(key)}
                      className={`text-[10px] px-3 py-1 rounded capitalize transition-all ${
                        sortKey === key ? 'bg-[#7b8ff7]/10 text-[#7b8ff7] border border-[#7b8ff7]/30' : 'text-[#6A6A82] hover:text-[#E8E8F2]'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <div className="w-[1px] h-4 bg-[#26263A]" />
                <span className="text-[10px] text-[#6A6A82]">{scanResults.length} Folders</span>
              </div>
            </div>

            {/* Results Grid */}
            <div className="flex-1 overflow-y-auto p-6 scrollbar-elegant">
              {error && (
                <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-3 text-rose-200 text-sm">
                  <AlertTriangle className="text-rose-400 shrink-0" size={18} />
                  {error}
                </div>
              )}
              {scanResults.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-30">
                  <Folder size={64} strokeWidth={1} />
                  <p className="mt-4 text-sm font-medium">Ready for next inspection</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sortedResults.map((folder, i) => (
                    <motion.div
                      key={folder.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                      className="bg-[#13131A] border border-[#26263A] p-4 rounded-xl hover:border-[#7b8ff7]/40 cursor-pointer transition-all group hover:bg-[#1B1B24]"
                      onClick={() => handleDrillDown(folder)}
                    >
                      <div className="flex items-start gap-3 mb-4">
                        <Folder className="text-[#6A6A82] group-hover:text-[#7b8ff7] transition-colors shrink-0" size={20} />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold truncate tracking-tight">{folder.name}</h3>
                          <p className="text-[9px] text-[#6A6A82] font-mono truncate">{folder.path}</p>
                        </div>
                      </div>

                      <div className="mb-4">
                        <div className="flex items-baseline justify-between mb-1.5">
                          <span className="text-xl font-bold tracking-tighter">{formatSize(folder.size)}</span>
                          <span className="text-[10px] text-[#6A6A82]">disk: {formatSize(folder.onDisk)}</span>
                        </div>
                        <div className="h-0.5 bg-[#1B1B24] rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-[#7b8ff7] opacity-60" 
                            style={{ width: `${Math.min((folder.size / (scanResults[0]?.size || 1)) * 100, 100)}%` }} 
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-[#1B1B24] p-2 rounded-lg group-hover:bg-[#13131A] transition-colors">
                          <span className="block text-[8px] uppercase text-[#6A6A82] tracking-widest mb-1">Total Files</span>
                          <span className="text-xs font-bold">{folder.totalFiles.toLocaleString()}</span>
                        </div>
                        <div className="bg-[#1B1B24] p-2 rounded-lg group-hover:bg-[#13131A] transition-colors">
                          <span className="block text-[8px] uppercase text-[#6A6A82] tracking-widest mb-1">Direct Folders</span>
                          <span className="text-xs font-bold">{folder.directFolders}</span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* SC Filters */}
            <div className="flex items-center gap-2 px-6 py-3 border-b border-[#26263A] shrink-0 bg-[#0C0C10]">
              <button 
                onClick={() => setScFilter('all')}
                className={`text-[10px] px-3 py-1 rounded transition-all ${
                  scFilter === 'all' ? 'bg-[#7b8ff7]/10 text-[#7b8ff7] border border-[#7b8ff7]/30' : 'text-[#6A6A82] hover:text-[#E8E8F2]'
                }`}
              >
                All Results
              </button>
              <div className="w-[1px] h-3 bg-[#26263A] mx-1" />
              {Object.entries(CATEGORIES).filter(([k]) => k !== 'all').map(([key, config]) => (
                <button
                  key={key}
                  onClick={() => setScFilter(key)}
                  className={`text-[10px] px-3 py-1 rounded transition-all border ${
                    scFilter === key 
                      ? `${config.bg} ${config.color} ${config.border}` 
                      : 'border-transparent text-[#6A6A82] hover:text-[#E8E8F2]'
                  }`}
                >
                  {config.label}
                </button>
              ))}
              <div className="ml-auto text-[10px] text-[#6A6A82]">
                Found {scResults.length} flags in {totalScanned.toLocaleString()} items
              </div>
            </div>

            {/* SC Results List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-2 scrollbar-elegant">
              {error && (
                <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-3 text-rose-200 text-sm">
                  <AlertTriangle className="text-rose-400 shrink-0" size={18} />
                  {error}
                </div>
              )}
              {scResults.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-30">
                  <Search size={64} strokeWidth={1} />
                  <p className="mt-4 text-sm font-medium">Scan a folder to diagnose names</p>
                </div>
              ) : (
                filteredScResults.map((res, i) => (
                  <motion.div
                    key={res.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="bg-[#13131A] border border-[#26263A] p-3 rounded-lg hover:border-[#7b8ff7]/40 transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {res.kind === 'directory' ? <Folder size={14} className="text-[#7b8ff7]" /> : <File size={14} className="text-[#6A6A82]" />}
                        <span className="text-sm font-bold tracking-tight">{res.name}</span>
                      </div>
                      <span className="text-[8px] uppercase tracking-widest text-[#6A6A82] px-2 py-0.5 bg-[#1B1B24] rounded-sm">{res.kind}</span>
                    </div>
                    <p className="text-[10px] text-[#6A6A82] font-mono break-all leading-relaxed">{res.fullPath}</p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {res.chars.map((c, idx) => (
                        <span key={idx} className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${CATEGORIES[c.cat as keyof typeof CATEGORIES]?.bg} ${CATEGORIES[c.cat as keyof typeof CATEGORIES]?.color} ${CATEGORIES[c.cat as keyof typeof CATEGORIES]?.border}`}>
                          {c.char === ' ' ? '·SPACE·' : c.char}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Summary Footer */}
      <footer className="px-6 py-3 bg-[#13131A] border-t border-[#26263A] flex items-center justify-between shrink-0">
        <div className="flex items-center">
          <div className="pr-6 border-r border-[#26263A]">
            <span className="block text-[9px] uppercase tracking-wider text-[#6A6A82] mb-0.5">Total Folders</span>
            <span className="text-base font-black text-[#E8E8F2] leading-none tracking-tighter">{scanResults.length || '—'}</span>
          </div>
          <div className="px-6 border-r border-[#26263A]">
            <span className="block text-[9px] uppercase tracking-wider text-[#6A6A82] mb-0.5">Total Size</span>
            <span className="text-base font-black text-[#E8E8F2] leading-none tracking-tighter">{scanResults.length ? formatSize(totalSize) : '—'}</span>
          </div>
          <div className="px-6 border-r border-[#26263A]">
            <span className="block text-[9px] uppercase tracking-wider text-[#6A6A82] mb-0.5">On Disk</span>
            <span className="text-base font-black text-[#E8E8F2] leading-none tracking-tighter">{scanResults.length ? formatSize(totalDisk) : '—'}</span>
          </div>
          <div className="px-6">
            <span className="block text-[9px] uppercase tracking-wider text-[#6A6A82] mb-0.5">Total Files</span>
            <span className="text-base font-black text-[#E8E8F2] leading-none tracking-tighter">{scanResults.length ? totalFiles.toLocaleString() : '—'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-emerald-400">
            <CheckCircle2 size={14} />
            <span className="text-[10px] font-bold">System Optimized</span>
          </div>
          <div className="w-[1px] h-4 bg-[#26263A]" />
          <div className="flex items-center gap-2 text-[#6A6A82]">
            <Clock size={14} />
            <span className="text-[10px] font-bold">0.4s Scan</span>
          </div>
        </div>
      </footer>

      <style>{`
        .scrollbar-elegant::-webkit-scrollbar {
          width: 6px;
        }
        .scrollbar-elegant::-webkit-scrollbar-track {
          background: transparent;
        }
        .scrollbar-elegant::-webkit-scrollbar-thumb {
          background: #26263A;
          border-radius: 10px;
        }
        .scrollbar-elegant::-webkit-scrollbar-thumb:hover {
          background: #3A3A52;
        }
      `}</style>
    </div>
  );
}
