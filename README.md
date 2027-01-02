# algo-dashboard

Nine pages that show trading results stored in separate private repos: cash, F&O, basket, HFT, expiry, high risk and overnight for India,
and intraday and buzz swing for the US. This repo holds no data: each page asks for a read-only GitHub token and reads the private
repo from your browser. Add `?demo` to any address to see sample data.

## Changing the pages

The pages are put together from `src/`, so edit there and not in the `index.html` files:

- `page.html`, `kit.css`, `fonts.css`: the frame, the look and both themes
- `common.js`, `india.js`, `us.js`: shared helpers, and each market's money, hours and dates
- `charts.js`, `analysis.js`: the charts and the tabs every page has (Overview, Detailed, Risk, Compare and so on)
- `pages/`: what only one page has, such as the option chain or the basket's luck check
- `shell.js`: the header, filters, sign-in and live refresh

Then run `python3 build.py`. To refresh the copies kept in the private repos as well:

    python3 build.py --india ../intraday-algo/dashboard --us ../usalgo/dashboard

The `old.html` next to each page is the layout from before 28 December 2026. The Layout switch (New / Old) moves between
the two and remembers the choice in that browser. Those files are not built: edit them directly, and check that they still
read the data if its format changes. The copies in the private repos hold only the new pages.
The expiry, high risk and overnight pages are newer than that layout, so they have no `old.html` and no switch.

The Today and Tonight charts draw closed trades and the live P&L. The live line comes from what the servers record
(`pnl_curve.json` for the India books, `curves` in the US `live.json`); a day without a record shows closed trades only.

Never put trades, strategy names or strategy rules here. Sample data must stay made up.
