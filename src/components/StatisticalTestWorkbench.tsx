import { useMemo, useRef, useState } from 'react';
import {
  extractNumericColumnsFromDataset,
  formatStatNumber,
  type MiniToolDataset,
} from '../engine/miniTools';
import {
  STAT_TEST_DEFINITIONS,
  STAT_TEST_EXAMPLES,
  STAT_TEST_ORDER,
  formatStatTestAsText,
  parseChiSquareGrid,
  parseScalarNumber,
  parseStatNumberList,
  runChiSquareIndependenceTest,
  runOneSampleTTest,
  runPairedTTest,
  runPearsonCorrelationTest,
  runWelchTwoSampleTTest,
  type StatTestId,
  type StatTestResult,
} from '../engine/statTests';
import { FriendlyFileError } from '../engine/uploadLimits';

export function StatisticalTestWorkbench() {
  const [selectedTest, setSelectedTest] = useState<StatTestId>('one-sample-t');
  const [inputMode, setInputMode] = useState<'paste' | 'upload'>('paste');

  // Worked-example preloaded paste inputs (each of the 5 tests keeps its own state)
  const [oneSampleList, setOneSampleList] = useState<string>(STAT_TEST_EXAMPLES.oneSampleList);
  const [oneSampleComparison, setOneSampleComparison] = useState<string>(
    STAT_TEST_EXAMPLES.oneSampleComparison
  );
  const [welchGroupA, setWelchGroupA] = useState<string>(STAT_TEST_EXAMPLES.welchGroupA);
  const [welchGroupB, setWelchGroupB] = useState<string>(STAT_TEST_EXAMPLES.welchGroupB);
  const [pairedBefore, setPairedBefore] = useState<string>(STAT_TEST_EXAMPLES.pairedBefore);
  const [pairedAfter, setPairedAfter] = useState<string>(STAT_TEST_EXAMPLES.pairedAfter);
  const [chiSquareGrid, setChiSquareGrid] = useState<string>(STAT_TEST_EXAMPLES.chiSquareGrid);
  const [pearsonX, setPearsonX] = useState<string>(STAT_TEST_EXAMPLES.pearsonX);
  const [pearsonY, setPearsonY] = useState<string>(STAT_TEST_EXAMPLES.pearsonY);

  // Upload tab state
  const [uploadedDataset, setUploadedDataset] = useState<MiniToolDataset | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadColA, setUploadColA] = useState<string>('');
  const [uploadColB, setUploadColB] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [copiedState, setCopiedState] = useState<'idle' | 'copied'>('idle');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDef = STAT_TEST_DEFINITIONS[selectedTest];

  const handleLoadExample = () => {
    setInputMode('paste');
    switch (selectedTest) {
      case 'one-sample-t':
        setOneSampleList(STAT_TEST_EXAMPLES.oneSampleList);
        setOneSampleComparison(STAT_TEST_EXAMPLES.oneSampleComparison);
        break;
      case 'welch-t':
        setWelchGroupA(STAT_TEST_EXAMPLES.welchGroupA);
        setWelchGroupB(STAT_TEST_EXAMPLES.welchGroupB);
        break;
      case 'paired-t':
        setPairedBefore(STAT_TEST_EXAMPLES.pairedBefore);
        setPairedAfter(STAT_TEST_EXAMPLES.pairedAfter);
        break;
      case 'chi-square':
        setChiSquareGrid(STAT_TEST_EXAMPLES.chiSquareGrid);
        break;
      case 'pearson':
        setPearsonX(STAT_TEST_EXAMPLES.pearsonX);
        setPearsonY(STAT_TEST_EXAMPLES.pearsonY);
        break;
    }
  };

  const handleClearCurrent = () => {
    switch (selectedTest) {
      case 'one-sample-t':
        setOneSampleList('');
        break;
      case 'welch-t':
        setWelchGroupA('');
        setWelchGroupB('');
        break;
      case 'paired-t':
        setPairedBefore('');
        setPairedAfter('');
        break;
      case 'chi-square':
        setChiSquareGrid('');
        break;
      case 'pearson':
        setPearsonX('');
        setPearsonY('');
        break;
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    try {
      const { parseUploadedFile } = await import('../engine/parsers');
      const parsed = await parseUploadedFile(file);
      const miniDs = extractNumericColumnsFromDataset(parsed);
      setUploadedDataset(miniDs);
      setUploadColA(miniDs.numericColumns[0]?.name ?? '');
      setUploadColB(miniDs.numericColumns[1]?.name ?? miniDs.numericColumns[0]?.name ?? '');
    } catch (err) {
      setUploadedDataset(null);
      if (err instanceof FriendlyFileError) {
        setUploadError(err.message);
      } else {
        setUploadError(
          'Could not read this file. Upload a valid CSV, Excel (.xlsx), JSON, or XML file containing numeric values.'
        );
      }
    }
  };

  const evaluation = useMemo<{ result: StatTestResult | null; error: string | null }>(() => {
    try {
      if (inputMode === 'upload') {
        if (uploadError) return { result: null, error: uploadError };
        if (!uploadedDataset) return { result: null, error: null };

        const cols = uploadedDataset.numericColumns;
        const colA = cols.find((c) => c.name === uploadColA) ?? cols[0];
        const colB = cols.find((c) => c.name === uploadColB) ?? cols[1] ?? cols[0];

        if (selectedTest === 'one-sample-t') {
          if (!colA) throw new FriendlyFileError('Select a numeric column from your uploaded file.');
          const mu0 = parseScalarNumber(oneSampleComparison, 'comparison value');
          return { result: runOneSampleTTest(colA.values, mu0, colA.label), error: null };
        }

        if (selectedTest === 'chi-square') {
          if (cols.length < 2) {
            throw new FriendlyFileError(
              'Chi-square requires a file with at least 2 numeric count columns and 2 rows.'
            );
          }
          const rowCount = cols[0].values.length;
          if (rowCount < 2 || cols.some((c) => c.values.length !== rowCount)) {
            throw new FriendlyFileError(
              'Uploaded count columns must all have the same number of rows (at least 2 rows and 2 columns).'
            );
          }
          const grid = Array.from({ length: rowCount }, (_, rIdx) =>
            cols.map((c) => c.values[rIdx])
          );
          return { result: runChiSquareIndependenceTest(grid), error: null };
        }

        if (cols.length < 2) {
          throw new FriendlyFileError(
            'This test needs 2 numeric columns. Upload a table with at least 2 numeric columns or switch to Paste data.'
          );
        }
        if (!colA || !colB) {
          throw new FriendlyFileError('Select both columns to run this test.');
        }

        if (selectedTest === 'welch-t') {
          return {
            result: runWelchTwoSampleTTest(colA.values, colB.values, {
              a: colA.label,
              b: colB.label,
            }),
            error: null,
          };
        }
        if (selectedTest === 'paired-t') {
          return {
            result: runPairedTTest(colA.values, colB.values, {
              before: colA.label,
              after: colB.label,
            }),
            error: null,
          };
        }
        return {
          result: runPearsonCorrelationTest(colA.values, colB.values, {
            x: colA.label,
            y: colB.label,
          }),
          error: null,
        };
      }

      // Paste mode
      switch (selectedTest) {
        case 'one-sample-t': {
          const vals = parseStatNumberList(oneSampleList, 'the sample list');
          const mu0 = parseScalarNumber(oneSampleComparison, 'comparison value');
          return { result: runOneSampleTTest(vals, mu0, 'Sample'), error: null };
        }
        case 'welch-t': {
          const a = parseStatNumberList(welchGroupA, 'Group A');
          const b = parseStatNumberList(welchGroupB, 'Group B');
          return { result: runWelchTwoSampleTTest(a, b, { a: 'Group A', b: 'Group B' }), error: null };
        }
        case 'paired-t': {
          const before = parseStatNumberList(pairedBefore, 'Before');
          const after = parseStatNumberList(pairedAfter, 'After');
          return {
            result: runPairedTTest(before, after, { before: 'Before', after: 'After' }),
            error: null,
          };
        }
        case 'chi-square': {
          const grid = parseChiSquareGrid(chiSquareGrid);
          return { result: runChiSquareIndependenceTest(grid), error: null };
        }
        case 'pearson': {
          const x = parseStatNumberList(pearsonX, 'List X');
          const y = parseStatNumberList(pearsonY, 'List Y');
          return {
            result: runPearsonCorrelationTest(x, y, { x: 'List X', y: 'List Y' }),
            error: null,
          };
        }
      }
    } catch (err) {
      if (err instanceof FriendlyFileError) {
        return { result: null, error: err.message };
      }
      return {
        result: null,
        error: 'Could not run the statistical test on these inputs. Check that all values are valid numbers.',
      };
    }
  }, [
    selectedTest,
    inputMode,
    uploadError,
    uploadedDataset,
    uploadColA,
    uploadColB,
    oneSampleList,
    oneSampleComparison,
    welchGroupA,
    welchGroupB,
    pairedBefore,
    pairedAfter,
    chiSquareGrid,
    pearsonX,
    pearsonY,
  ]);

  const handleCopyResult = async () => {
    if (!evaluation.result) return;
    const text = formatStatTestAsText(evaluation.result);
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    };

    try {
      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          copied = fallbackCopy();
        }
      } else {
        copied = fallbackCopy();
      }
      if (copied) {
        setCopiedState('copied');
        window.setTimeout(() => setCopiedState('idle'), 2200);
      }
    } catch {
      setCopiedState('idle');
    }
  };

  const res = evaluation.result;

  return (
    <div className="space-y-8">
      {/* Interactive Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Test Selector + Inputs */}
        <div className="lg:col-span-5 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7 space-y-5 min-w-0">
          {/* 5-Test Selector */}
          <div>
            <p className="meta-key mb-2.5">1. Choose statistical test</p>
            <div
              role="radiogroup"
              aria-label="Statistical test type"
              className="flex flex-wrap gap-2"
            >
              {STAT_TEST_ORDER.map((id) => {
                const active = selectedTest === id;
                const def = STAT_TEST_DEFINITIONS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`stat-test-btn-${id}`}
                    onClick={() => {
                      setSelectedTest(id);
                      setCopiedState('idle');
                    }}
                    className={`min-h-[38px] px-3.5 py-2 rounded-[12px] text-left text-xs font-medium transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] border-transparent'
                        : 'bg-[var(--band-bg)] text-[var(--band-fg)] border-[var(--line-hairline)] hover:border-[var(--band-secondary)]'
                    }`}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>

            {/* Per-test "When to use this" line */}
            <p
              data-testid="stat-when-to-use"
              className="mt-3 text-xs leading-relaxed text-[var(--band-secondary)] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 py-2.5"
            >
              <strong className="font-medium text-[var(--band-display)]">When to use this: </strong>
              {activeDef.whenToUse}
            </p>
          </div>

          {/* Input Mode Switch + Try an example / Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line-hairline)]">
            <div
              role="tablist"
              aria-label="Choose data input method"
              className="inline-flex items-center p-1 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'paste'}
                onClick={() => setInputMode('paste')}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                    : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                }`}
              >
                Paste data
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'upload'}
                onClick={() => setInputMode('upload')}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                    : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                }`}
              >
                Upload file
              </button>
            </div>

            {inputMode === 'paste' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="stat-try-example"
                  onClick={handleLoadExample}
                  className="text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] underline underline-offset-4 cursor-pointer"
                >
                  Try an example
                </button>
                <span aria-hidden="true" className="text-[var(--band-muted)]">
                  ·
                </span>
                <button
                  type="button"
                  onClick={handleClearCurrent}
                  className="text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] underline underline-offset-4 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Paste Inputs */}
          {inputMode === 'paste' ? (
            <div className="space-y-4">
              {selectedTest === 'one-sample-t' && (
                <>
                  <div>
                    <label
                      htmlFor="stat-one-sample-list"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      Sample numbers (comma, space, tab, or one per line)
                    </label>
                    <textarea
                      id="stat-one-sample-list"
                      value={oneSampleList}
                      onChange={(e) => setOneSampleList(e.target.value)}
                      rows={5}
                      spellCheck={false}
                      placeholder="e.g. 31, 34, 29, 35, 32, 33"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stat-comparison-value"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      Comparison value (target / benchmark)
                    </label>
                    <input
                      id="stat-comparison-value"
                      type="text"
                      inputMode="decimal"
                      value={oneSampleComparison}
                      onChange={(e) => setOneSampleComparison(e.target.value)}
                      placeholder="e.g. 30"
                      className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] font-mono focus:outline-none focus:border-[var(--band-fg)]"
                    />
                  </div>
                </>
              )}

              {selectedTest === 'welch-t' && (
                <>
                  <div>
                    <label
                      htmlFor="stat-welch-a"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      Group A values
                    </label>
                    <textarea
                      id="stat-welch-a"
                      value={welchGroupA}
                      onChange={(e) => setWelchGroupA(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 18, 21, 19, 22, 20"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stat-welch-b"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      Group B values
                    </label>
                    <textarea
                      id="stat-welch-b"
                      value={welchGroupB}
                      onChange={(e) => setWelchGroupB(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 24, 26, 23, 28, 25"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                </>
              )}

              {selectedTest === 'paired-t' && (
                <>
                  <div>
                    <label
                      htmlFor="stat-paired-before"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      Before values (matched in order with After)
                    </label>
                    <textarea
                      id="stat-paired-before"
                      value={pairedBefore}
                      onChange={(e) => setPairedBefore(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 72, 68, 75, 71"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stat-paired-after"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      After values (same length as Before)
                    </label>
                    <textarea
                      id="stat-paired-after"
                      value={pairedAfter}
                      onChange={(e) => setPairedAfter(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 76, 71, 76, 75"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                </>
              )}

              {selectedTest === 'chi-square' && (
                <div>
                  <label
                    htmlFor="stat-chi-square-grid"
                    className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                  >
                    Grid of counts (rows = groups, columns = categories; comma, space, or tab separated)
                  </label>
                  <textarea
                    id="stat-chi-square-grid"
                    value={chiSquareGrid}
                    onChange={(e) => setChiSquareGrid(e.target.value)}
                    rows={5}
                    spellCheck={false}
                    placeholder={'45, 35, 20\n28, 42, 30'}
                    className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                  />
                  <p className="mt-2 text-xs text-[var(--band-muted)]">
                    Enter counts only (at least 2 rows and 2 columns, one group per line). Uses Pearson’s χ² test.
                  </p>
                </div>
              )}

              {selectedTest === 'pearson' && (
                <>
                  <div>
                    <label
                      htmlFor="stat-pearson-x"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      List X values
                    </label>
                    <textarea
                      id="stat-pearson-x"
                      value={pearsonX}
                      onChange={(e) => setPearsonX(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 10, 15, 20, 25, 30"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stat-pearson-y"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      List Y values (same length as X)
                    </label>
                    <textarea
                      id="stat-pearson-y"
                      value={pearsonY}
                      onChange={(e) => setPearsonY(e.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="e.g. 28, 36, 31, 48, 42"
                      className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            /* Upload File Tab */
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.xlsx,.xls,.json,.xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f);
                  e.target.value = '';
                }}
              />
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleFileUpload(f);
                }}
                className={`rounded-[16px] border border-dashed p-7 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-[var(--band-fg)] bg-[var(--band-hover)]'
                    : 'border-[var(--line-hairline)] bg-[var(--band-bg)] hover:border-[var(--band-secondary)]'
                }`}
              >
                <p className="text-sm font-medium text-[var(--band-fg)]">
                  Drop a CSV, Excel (.xlsx), JSON, or XML file here
                </p>
                <p className="mt-1.5 text-xs text-[var(--band-muted)]">
                  Or click to browse from your device · Your data never leaves your browser
                </p>
                {uploadedDataset && (
                  <p className="mt-3 text-xs font-medium text-[var(--band-fg)]">
                    Loaded: {uploadedDataset.sourceLabel} ({uploadedDataset.totalRows} rows)
                  </p>
                )}
              </div>

              {selectedTest === 'one-sample-t' && (
                <div>
                  <label
                    htmlFor="stat-upload-comparison"
                    className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                  >
                    Comparison value (target / benchmark)
                  </label>
                  <input
                    id="stat-upload-comparison"
                    type="text"
                    inputMode="decimal"
                    value={oneSampleComparison}
                    onChange={(e) => setOneSampleComparison(e.target.value)}
                    className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] font-mono focus:outline-none focus:border-[var(--band-fg)]"
                  />
                </div>
              )}

              {uploadedDataset &&
                uploadedDataset.numericColumns.length > 0 &&
                selectedTest !== 'chi-square' && (
                  <div className="space-y-3 pt-2 border-t border-[var(--line-hairline)]">
                    <div>
                      <label
                        htmlFor="stat-upload-col-a"
                        className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                      >
                        {selectedTest === 'one-sample-t'
                          ? 'Sample column'
                          : selectedTest === 'paired-t'
                          ? 'Before column'
                          : selectedTest === 'pearson'
                          ? 'Series X column'
                          : 'Group A column'}
                      </label>
                      <select
                        id="stat-upload-col-a"
                        value={uploadColA}
                        onChange={(e) => setUploadColA(e.target.value)}
                        className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] cursor-pointer"
                      >
                        {uploadedDataset.numericColumns.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.label} ({c.values.length} values)
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedTest !== 'one-sample-t' && (
                      <div>
                        <label
                          htmlFor="stat-upload-col-b"
                          className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                        >
                          {selectedTest === 'paired-t'
                            ? 'After column'
                            : selectedTest === 'pearson'
                            ? 'Series Y column'
                            : 'Group B column'}
                        </label>
                        <select
                          id="stat-upload-col-b"
                          value={uploadColB}
                          onChange={(e) => setUploadColB(e.target.value)}
                          className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] cursor-pointer"
                        >
                          {uploadedDataset.numericColumns.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.label} ({c.values.length} values)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
            </div>
          )}

          {/* Significance standard note */}
          <p className="text-xs text-[var(--band-muted)] pt-2 border-t border-[var(--line-hairline)]">
            All tests use a 0.05 significance level (two-tailed). Your data stays in this browser tab.
          </p>

          {evaluation.error && (
            <div
              role="alert"
              data-testid="stat-test-error"
              className="rounded-[14px] border border-[#C26C95]/45 bg-[#C26C95]/10 px-4 py-3 text-xs sm:text-sm text-[var(--band-fg)]"
            >
              {evaluation.error}
            </div>
          )}
        </div>

        {/* Right Column: Live Output (Verdict First -> Numbers Behind It -> What It Does Not Prove) */}
        <div className="lg:col-span-7 min-w-0 space-y-5">
          {!res ? (
            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-8 sm:p-12 text-center">
              <p className="font-serif-display text-2xl text-[var(--band-display)]">
                Waiting for valid inputs
              </p>
              <p className="mt-2 text-sm text-[var(--band-secondary)] max-w-[28rem] mx-auto">
                Enter your numbers on the left or click “Try an example” to see the plain-language
                verdict, exact test statistic, and p-value immediately.
              </p>
            </div>
          ) : (
            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7 space-y-6">
              {/* 1. PLAIN-WORDS VERDICT FIRST */}
              <div
                data-testid="stat-verdict-section"
                className="pb-5 border-b border-[var(--line-hairline)] space-y-3"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      data-testid="stat-significance-badge"
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                        res.significant
                          ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                          : 'bg-[var(--band-bg)] text-[var(--band-secondary)] border border-[var(--line-hairline)]'
                      }`}
                    >
                      {res.significant
                        ? 'Statistically significant (p < 0.05)'
                        : 'Not statistically significant (p ≥ 0.05)'}
                    </span>
                    <span className="meta-key text-[10px]">
                      {res.testName} · α = 0.05, two-tailed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyResult}
                    className="shrink-0 min-h-[38px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                  </button>
                </div>

                <h2
                  data-testid="stat-verdict-headline"
                  className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-snug"
                >
                  {res.verdictHeadline}
                </h2>
                <p className="text-sm text-[var(--band-secondary)] leading-relaxed">
                  {res.verdictBody}
                </p>
              </div>

              {/* 2. THE NUMBERS BEHIND IT */}
              <div data-testid="stat-numbers-section" className="space-y-4">
                <p className="meta-key">The numbers behind it</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-4">
                    <div className="meta-key text-[10px]">
                      {res.statisticLabel === 'r'
                        ? 'Correlation (r)'
                        : res.statisticLabel === 'χ²'
                        ? 'Chi-square (χ²)'
                        : 'Test statistic (t)'}
                    </div>
                    <div
                      data-testid="stat-primary-value"
                      className="mt-1 text-2xl font-light text-[var(--band-display)] tabular-nums"
                    >
                      {res.statistic.toFixed(4)}
                    </div>
                    {res.testId === 'pearson' && res.tStatistic !== undefined && (
                      <div
                        data-testid="stat-pearson-t"
                        className="mt-1 text-xs text-[var(--band-muted)] tabular-nums"
                      >
                        t = {Number.isFinite(res.tStatistic) ? res.tStatistic.toFixed(4) : '∞'}
                      </div>
                    )}
                  </div>

                  <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-4">
                    <div className="meta-key text-[10px]">Degrees of freedom</div>
                    <div
                      data-testid="stat-df-value"
                      className="mt-1 text-2xl font-light text-[var(--band-display)] tabular-nums"
                    >
                      {res.df === null
                        ? '—'
                        : Number.isInteger(res.df)
                        ? res.df
                        : res.df.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-4">
                    <div className="meta-key text-[10px]">Exact p-value (two-tailed)</div>
                    <div
                      data-testid="stat-p-value"
                      className="mt-1 text-2xl font-light text-[var(--band-display)] tabular-nums"
                    >
                      {res.formattedPValue}
                    </div>
                  </div>
                </div>

                {/* Group / Input Summaries */}
                <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] divide-y divide-[var(--line-hairline)]">
                  {res.summaries.map((item) => (
                    <div
                      key={item.label}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                    >
                      <span className="font-medium text-[var(--band-display)]">{item.label}</span>
                      <span className="text-[var(--band-secondary)] tabular-nums">
                        {item.mean !== undefined
                          ? `n = ${formatStatNumber(item.n)} · Mean = ${formatStatNumber(item.mean, { maxDecimals: 4 })} · SD = ${
                              item.sd !== undefined ? formatStatNumber(item.sd, { maxDecimals: 4 }) : '—'
                            }${item.extra ? ` · ${item.extra}` : ''}`
                          : item.extra ?? `n = ${formatStatNumber(item.n)}`}
                      </span>
                    </div>
                  ))}
                </div>

                {res.warningNote && (
                  <p className="text-xs text-[var(--band-secondary)] px-1">{res.warningNote}</p>
                )}
              </div>

              {/* 3. WHAT THIS RESULT DOES NOT PROVE */}
              <div
                data-testid="stat-does-not-prove"
                className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-4 py-3.5 text-xs sm:text-sm text-[var(--band-secondary)] leading-relaxed"
              >
                {res.whatItDoesNotProve}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* "Which test should I use?" — 5 One-Line Plain-Words Rules */}
      <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
        <p className="meta-key mb-2">Quick Guide</p>
        <h2 className="font-serif-display text-2xl text-[var(--band-display)]">
          Which test should I use?
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {STAT_TEST_ORDER.map((id, idx) => {
            const def = STAT_TEST_DEFINITIONS[id];
            const active = selectedTest === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedTest(id)}
                className={`text-left rounded-[14px] p-4 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--band-bg)] border-[var(--band-fg)]'
                    : 'bg-[var(--band-bg)] border-[var(--line-hairline)] hover:border-[var(--band-secondary)]'
                }`}
              >
                <div className="meta-key text-[10px]">0{idx + 1} · {def.shortLabel}</div>
                <p className="mt-2 text-xs sm:text-sm text-[var(--band-secondary)] leading-relaxed">
                  {def.whichTestRule}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
