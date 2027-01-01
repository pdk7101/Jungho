#!/usr/bin/env bash
set -euo pipefail
dest="${1:?destination required}"
mkdir -p "$dest/research/allocation-screen"
cp research/allocation-integrated.mjs research/allocation.mjs research/backtest-allocation-plans.mjs research/backtest-compare.mjs research/backtest-cycle.mjs research/backtest-fill.mjs research/backtest-full.mjs research/backtest-ledger.mjs research/backtest-order-simulation.mjs research/backtest-performance.mjs research/backtest-period.mjs research/backtest-spending.mjs research/backtest-valuation.mjs research/opportunity.mjs "$dest/research/"
cp research/allocation-screen/{index.html,screen.mjs,backtest-view.mjs,backtest-fixture.mjs} "$dest/research/allocation-screen/"
