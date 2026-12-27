function solveKepler(M, e) {
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    return E;
  }
export { solveKepler };
