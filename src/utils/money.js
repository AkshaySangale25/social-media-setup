// Money helpers.
// We store every amount as an integer number of paise (₹1 = 100 paise).
// Floating point numbers cannot store values like 0.1 exactly, so 0.1 + 0.2 !== 0.3.
// Integers never have that problem, which is why payment systems use the smallest unit.
const AppError = require('./AppError');

function rupeesToPaise(rupees) {
  const value = Number(rupees);
  if (!Number.isFinite(value) || value <= 0) throw new AppError('Amount must be a positive number', 400);
  const paise = Math.round(value * 100);
  if (Math.abs(value * 100 - paise) > 1e-6) throw new AppError('Amount can have at most 2 decimal places', 400);
  return paise;
}

const paiseToRupees = (paise) => paise / 100;

module.exports = { rupeesToPaise, paiseToRupees };
