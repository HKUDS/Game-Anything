// Normal-play Nim. The UI bounds heap sizes to 9.
const Nim = (() => {
  const sum = heaps => heaps.reduce((x, n) => x ^ n, 0);
  const over = heaps => heaps.every(n => n === 0);

  function take(heaps, row, count) {
    if (!Number.isInteger(row) || row < 0 || row >= heaps.length ||
        !Number.isInteger(count) || count < 1 || count > heaps[row]) {
      throw new RangeError('非法取石');
    }
    return heaps.map((n, i) => i === row ? n - count : n);
  }

  function winningMoves(heaps) {
    const x = sum(heaps);
    const moves = [];
    // To make the new XOR zero, replace exactly one n with n XOR x.
    heaps.forEach((n, row) => {
      const keep = n ^ x;
      if (keep < n) moves.push({row, count:n - keep});
    });
    return moves;
  }

  function best(heaps) {
    if (over(heaps)) return null;
    const wins = winningMoves(heaps);
    if (wins.length) return wins.sort((a,b) => b.count - a.count)[0];
    // No winning move exists. Leave as few winning replies as possible,
    // then keep more stones in play to allow further decisions.
    let move, fewest = Infinity;
    heaps.forEach((n, row) => {
      for (let count = 1; count <= n; count++) {
        const replies = winningMoves(take(heaps,row,count)).length;
        if (replies < fewest || (replies === fewest && count < move.count)) {
          move = {row,count};
          fewest = replies;
        }
      }
    });
    return move;
  }
  return {sum,over,take,winningMoves,best};
})();
if (typeof module !== 'undefined') module.exports = Nim;
