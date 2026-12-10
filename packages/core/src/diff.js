/**
 * Zero-dependency Deterministic Unified Diff Generator (@googlize/core/diff)
 * Node.js / Browser 共通で動作する標準 Unified Diff 生成モジュール
 */

/**
 * 2 つのテキスト間の行単位 LCS（最長共通部分列）を計算する
 * @param {string[]} a
 * @param {string[]} b
 * @returns {Array<{ type: 'equal'|'del'|'add', line: string, oldIdx?: number, newIdx?: number }>}
 */
function computeLineEdits(a, b) {
  const n = a.length;
  const m = b.length;

  // 非常に大きなファイルでのメモリ膨張を避けるフォールバック
  if (n * m > 2_000_000) {
    const edits = [];
    for (let i = 0; i < n; i++) edits.push({ type: 'del', line: a[i], oldIdx: i });
    for (let j = 0; j < m; j++) edits.push({ type: 'add', line: b[j], newIdx: j });
    return edits;
  }

  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const edits = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      edits.push({ type: 'equal', line: a[i], oldIdx: i, newIdx: j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      edits.push({ type: 'del', line: a[i], oldIdx: i });
      i++;
    } else {
      edits.push({ type: 'add', line: b[j], newIdx: j });
      j++;
    }
  }
  while (i < n) {
    edits.push({ type: 'del', line: a[i], oldIdx: i });
    i++;
  }
  while (j < m) {
    edits.push({ type: 'add', line: b[j], newIdx: j });
    j++;
  }
  return edits;
}

/**
 * 単一ファイルの Unified Diff 文字列を生成する
 *
 * @param {string} filePath
 * @param {string} beforeText
 * @param {string} afterText
 * @param {{ contextLines?: number }} [options]
 * @returns {string} 変更がない場合は空文字
 */
export function createUnifiedDiff(filePath, beforeText, afterText, options = {}) {
  const { contextLines = 3 } = options;
  if (beforeText === afterText) return '';

  const oldLines = beforeText === '' ? [] : beforeText.replace(/\r\n/g, '\n').split('\n');
  const newLines = afterText === '' ? [] : afterText.replace(/\r\n/g, '\n').split('\n');
  const edits = computeLineEdits(oldLines, newLines);

  // 変更箇所のインデックスを収集し、前後 contextLines 分のハンクにまとめる
  const changeIndices = [];
  for (let idx = 0; idx < edits.length; idx++) {
    if (edits[idx].type !== 'equal') changeIndices.push(idx);
  }
  if (changeIndices.length === 0) return '';

  const hunks = [];
  let hunkStart = Math.max(0, changeIndices[0] - contextLines);
  let hunkEnd = Math.min(edits.length - 1, changeIndices[0] + contextLines);

  for (let k = 1; k < changeIndices.length; k++) {
    const start = Math.max(0, changeIndices[k] - contextLines);
    const end = Math.min(edits.length - 1, changeIndices[k] + contextLines);
    if (start <= hunkEnd + 1) {
      hunkEnd = Math.max(hunkEnd, end);
    } else {
      hunks.push([hunkStart, hunkEnd]);
      hunkStart = start;
      hunkEnd = end;
    }
  }
  hunks.push([hunkStart, hunkEnd]);

  const out = [`--- a/${filePath}`, `+++ b/${filePath}`];

  for (const [start, end] of hunks) {
    const slice = edits.slice(start, end + 1);
    let oldCount = 0;
    let newCount = 0;
    let oldStart = 1;
    let newStart = 1;

    // 開始行番号を計算
    let seenOld = 0;
    let seenNew = 0;
    for (let idx = 0; idx < start; idx++) {
      if (edits[idx].type !== 'add') seenOld++;
      if (edits[idx].type !== 'del') seenNew++;
    }
    oldStart = seenOld + 1;
    newStart = seenNew + 1;

    const body = [];
    for (const e of slice) {
      if (e.type === 'equal') {
        oldCount++;
        newCount++;
        body.push(` ${e.line}`);
      } else if (e.type === 'del') {
        oldCount++;
        body.push(`-${e.line}`);
      } else {
        newCount++;
        body.push(`+${e.line}`);
      }
    }

    if (oldCount === 0) oldStart = Math.max(0, oldStart - 1);
    if (newCount === 0) newStart = Math.max(0, newStart - 1);

    out.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    out.push(...body);
  }

  return out.join('\n') + '\n';
}

/**
 * 複数ファイル分の Unified Diff を連結して返す
 *
 * @param {Array<{ path: string, before: string, after: string }>} changes
 * @returns {string}
 */
export function createMultiFileUnifiedDiff(changes) {
  return changes
    .map((c) => createUnifiedDiff(c.path, c.before, c.after))
    .filter(Boolean)
    .join('\n');
}
