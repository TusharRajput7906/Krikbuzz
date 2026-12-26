export const formatOvers = (legalBalls) =>
  `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

export const calcRunRate = (runs, legalBalls) =>
  legalBalls === 0 ? 0 : Number(((runs / legalBalls) * 6).toFixed(2));
