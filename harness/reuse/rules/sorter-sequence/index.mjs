function insertion(a, tr) {
    let c = 0;
    for (let j = 1; j < a.length; j++) {
      let i = j;
      while (i > 0) {
        c++; if (tr) tr.push(['c', i - 1, i]);
        if (a[i - 1] > a[i]) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; if (tr) tr.push(['s', i - 1, i]); i--; }
        else break;
      }
    }
    return c;
  }
function bubble(a, tr) {
    let c = 0;
    for (let p = 0; p < a.length - 1; p++) {
      let swapped = false;
      for (let i = 0; i < a.length - 1 - p; i++) {
        c++; if (tr) tr.push(['c', i, i + 1]);
        if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; swapped = true; if (tr) tr.push(['s', i, i + 1]); }
      }
      if (!swapped) break;
    }
    return c;
  }
function selection(a, tr) {
    let c = 0;
    for (let i = 0; i < a.length - 1; i++) {
      let m = i;
      for (let j = i + 1; j < a.length; j++) { c++; if (tr) tr.push(['c', m, j]); if (a[j] < a[m]) m = j; }
      if (m !== i) { [a[i], a[m]] = [a[m], a[i]]; if (tr) tr.push(['s', i, m]); }
    }
    return c;
  }
function mergeRange(a, lo, mid, hi, tr) {
    const L = a.slice(lo, mid), R = a.slice(mid, hi);
    let i = 0, j = 0, k = lo, c = 0;
    while (i < L.length && j < R.length) {
      c++; if (tr) tr.push(['c', lo + i, mid + j]);
      a[k] = L[i] <= R[j] ? L[i++] : R[j++]; if (tr) tr.push(['w', k, a[k]]); k++;
    }
    while (i < L.length) { a[k] = L[i++]; if (tr) tr.push(['w', k, a[k]]); k++; }
    while (j < R.length) { a[k] = R[j++]; if (tr) tr.push(['w', k, a[k]]); k++; }
    return c;
  }
function mergeSort(a, tr, lo = 0, hi = a.length) {
    if (hi - lo < 2) return 0;
    const mid = (lo + hi) >> 1;
    return mergeSort(a, tr, lo, mid) + mergeSort(a, tr, mid, hi) + mergeRange(a, lo, mid, hi, tr);
  }
function naturalMerge(a, tr) {
    let c = 0;
    const starts = [0];
    for (let i = 1; i < a.length; i++) { c++; if (tr) tr.push(['c', i - 1, i]); if (a[i - 1] > a[i]) starts.push(i); }
    let runs = starts.map((s, k) => [s, k + 1 < starts.length ? starts[k + 1] : a.length]);
    while (runs.length > 1) {
      const next = [];
      for (let k = 0; k < runs.length; k += 2) {
        if (k + 1 === runs.length) { next.push(runs[k]); continue; }
        c += mergeRange(a, runs[k][0], runs[k][1], runs[k + 1][1], tr);
        next.push([runs[k][0], runs[k + 1][1]]);
      }
      runs = next;
    }
    return c;
  }
function quickSort(a, tr, pick) {
    let c = 0;
    const stack = [[0, a.length - 1]];
    while (stack.length) {
      const [lo, hi] = stack.pop();
      if (lo >= hi) continue;
      if (pick) {
        const p = lo + pick(hi - lo + 1);
        if (p !== hi) { [a[p], a[hi]] = [a[hi], a[p]]; if (tr) tr.push(['s', p, hi]); }
      }
      const x = a[hi];
      let i = lo - 1;
      for (let j = lo; j < hi; j++) {
        c++; if (tr) tr.push(['c', j, hi]);
        if (a[j] <= x) { i++; if (i !== j) { [a[i], a[j]] = [a[j], a[i]]; if (tr) tr.push(['s', i, j]); } }
      }
      if (i + 1 !== hi) { [a[i + 1], a[hi]] = [a[hi], a[i + 1]]; if (tr) tr.push(['s', i + 1, hi]); }
      stack.push([i + 2, hi], [lo, i]);
    }
    return c;
  }
function heapSort(a, tr) {
    let c = 0;
    const heapify = (i, size) => {
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < size) { c++; if (tr) tr.push(['c', l, m]); if (a[l] > a[m]) m = l; }
        if (r < size) { c++; if (tr) tr.push(['c', r, m]); if (a[r] > a[m]) m = r; }
        if (m === i) return;
        [a[i], a[m]] = [a[m], a[i]]; if (tr) tr.push(['s', i, m]);
        i = m;
      }
    };
    for (let i = (a.length >> 1) - 1; i >= 0; i--) heapify(i, a.length);
    for (let end = a.length - 1; end > 0; end--) {
      [a[0], a[end]] = [a[end], a[0]]; if (tr) tr.push(['s', 0, end]);
      heapify(0, end);
    }
    return c;
  }
function countingSort(a, tr) {
    const cnt = {};
    for (const k of a) cnt[k] = (cnt[k] || 0) + 1;
    let i = 0;
    for (const k of Object.keys(cnt).map(Number).sort((x, y) => x - y)) {
      for (let r = 0; r < cnt[k]; r++) { a[i] = k; if (tr) tr.push(['w', i, k]); i++; }
    }
    return 0;
  }
function run(card, keys, opts = {}) {
    const a = keys.slice();
    const tr = opts.trace ? [] : null;
    let cmp;
    switch (card) {
      case 'insert': cmp = insertion(a, tr); break;
      case 'bubble': cmp = bubble(a, tr); break;
      case 'select': cmp = selection(a, tr); break;
      case 'merge': cmp = mergeSort(a, tr); break;
      case 'runs': cmp = naturalMerge(a, tr); break;
      case 'quick': cmp = quickSort(a, tr); break;
      case 'rquick': cmp = quickSort(a, tr, opts.pick); break;
      case 'heap': cmp = heapSort(a, tr); break;
      case 'count': cmp = countingSort(a, tr); break;
      default: throw new Error('unknown card ' + card);
    }
    return { cmp, out: a, trace: tr };
  }
function inversions(keys) {
    let inv = 0;
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) if (keys[i] > keys[j]) inv++;
    return inv;
  }
export function create(){return {inversions,run,dispose(){}}}
