import { formatEther } from "ethers";

export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** ETH cu cel mult `digits` zecimale. */
export function formatEth(wei, digits = 6) {
  const value = Number(formatEther(wei));
  const smallest = 10 ** -digits;
  if (value > 0 && value < smallest) return `< ${smallest.toFixed(digits)} ETH`;
  return `${Number(value.toFixed(digits))} ETH`;
}

export function formatDuration(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} ${days === 1 ? "zi" : "zile"} și ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${Math.max(minutes, 1)} min`;
}
