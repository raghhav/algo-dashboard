# algo-dashboard

Six pages that show trading results stored in separate private repos: cash, F&O, basket and HFT for India, and intraday
and buzz swing for the US. This repo holds no data: each page asks for a read-only GitHub token and reads the private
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

Never put trades, strategy names or strategy rules here. Sample data must stay made up.
