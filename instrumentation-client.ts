// Start visitor metrics after initialization so loading analytics does not block hydration.
window.setTimeout(() => {
  void import("./app/lib/operations/metrics")
    .then(({ startVisitorMetrics }) => startVisitorMetrics())
    .catch(() => {});
}, 0);
