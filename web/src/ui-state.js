/* Shared UI state rules; no wallet keys, RPC calls or local-clock authorization. */
(function (root) {
  'use strict';
  const api = {
    recordState(record, timestamp) {
      if (BigInt(record.registeredAt) === 0n) return 'unregistered';
      if (record.used) return 'used';
      if (timestamp < Number(record.validFrom)) return 'waiting';
      if (timestamp > Number(record.validUntil)) return 'expired';
      return 'ready';
    },
    sameAddress(a, b) { return Boolean(a && b && a.toLowerCase() === b.toLowerCase()); },
    gateSelection(site, override) {
      return {address: override || site || null, custom: Boolean(override && !api.sameAddress(site, override))};
    },
    validateTicket(t, ethers) {
      if (!t || t.schema_version !== 'signal-gate-ticket-v1' || t.chain_id !== 11155111 ||
          !ethers.isAddress(t.provider) || !ethers.isAddress(t.gate_address) ||
          !ethers.isHexString(t.nonce, 32) || !ethers.isHexString(t.asset, 32) ||
          !Number.isInteger(t.action) || t.action < 0 || t.action > 2 ||
          !Number.isSafeInteger(t.valid_from) || !Number.isSafeInteger(t.valid_until) ||
          t.valid_from < 0 || t.valid_until <= t.valid_from) {
        throw new Error('Invalid ticket. Import the original ticket JSON with its provider, contract, signal fields and use window. Your input has been kept.');
      }
      return t;
    },
    // Invalidate in-flight work when its input changes (including a file selection).
    revision() {
      let value = 0;
      return {next: () => ++value, current: token => token === value};
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SignalUI = api;
})(typeof window === 'undefined' ? globalThis : window);
