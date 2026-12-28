# Dashboard guide

**Open it:** https://jamel-eddine-bakouch.github.io/sales-analytics-sap-lexware/

Nothing to install and no login. The first visit loads the data and an in-browser database (about 10 seconds on a good connection);
after that every click is answered instantly, because the SQL runs in your browser. It works on a computer, a tablet and a phone.

> Medina Foods GmbH and every figure are fictional and simulated. Warda and Randa are real brands, used only as product names.

## Find your way

| | Where | What it does |
|---|---|---|
| Menu | left edge (bottom bar on a phone) | the 8 pages; hover an icon to see its name |
| Search | top | type a product name to jump to it in the 3D spotlight |
| Period | top row | 2026 YTD, last 12 months, 2025, Ramadan 2026, all time, or any two dates |
| Filters | top row | segment, city, brand, category (choose one or several) |
| Filter chips | under the filters | what is filtered right now; click a chip to remove it, or **Clear all** |

### Click to filter

Almost everything is clickable, like in Power BI. Clicking a bar, slice, bubble, table row or customer filters **every page** to it;
click it again to remove the filter. The chart you clicked keeps all its items and highlights yours, so you never lose the comparison.
Several clicks combine: Harissa, then Frankfurt, then March.

On time charts, clicking a month (or a week or year) narrows the whole dashboard to that period and switches to a finer view: year → month → day.

## The pages, and the questions they answer

| Page | Questions it answers | Click |
|---|---|---|
| ⌂ **Sales overview** | How much did we sell, with what margin, against last year and the plan? Which categories grow? | a category bar; a month on any time chart |
| ◈ **Product spotlight** | How is one product doing? How strong is its Ramadan peak, which cities and customers buy it? | product chips at the bottom; − / + to zoom the pack; **Add photo** for products without one |
| ▦ **Products & ABC** | Which products make 80 % of revenue? Did revenue change because of volume, price or mix? | a table row or an ABC bar; a brand slice; **3D** opens the pack |
| ⌖ **Customers & regions** | Where are our customers, which segments grow, how many did we win and lose? | a city bubble, a segment, a customer row; a month |
| ◎ **Regions & targets** | Which region is on target, in which months did it fall behind, what should each region push? | a region card; a heatmap cell (region + month); a product |
| ! **Customers at risk** | Which customers have stopped ordering at their usual rhythm, and what do we lose if they leave? | a customer opens the profile; **Filter dashboard to this customer** |
| ☾ **Forecast & Ramadan plan** | What will Q1 bring, when does Ramadan buying start, how many cartons do we order and by when? | a product in the stock plan |
| ⇄ **Cross-sell** | Which products are bought together, and which customers should we offer the missing one? | a pair, a heatmap cell or a call-list row |

### How to read the numbers

- **vs last year** always compares with the same dates one year earlier.
- **Target** = same period last year × the growth the 2026 plan sets. A region at 100 % grows exactly as planned.
- **Overdue** = no order for more than twice the customer's usual gap between orders. "3.8×" means 3.8 times their usual gap.
- **Lift 1.5×** = two products land on the same invoice 50 % more often than chance.
- **Forecast** = recent daily level × weekday pattern × the measured pre-Ramadan and Ramadan uplift, moved to the 2027 Ramadan dates. The band shows ±8 %.

All definitions: [DATA_PIPELINE.md → Definitions](DATA_PIPELINE.md#definitions-one-meaning-per-word).

## Tips

- Share a page directly: the address keeps the page, for example `…/?page=risk`.
- `?theme=orange` shows the first, orange design; `?theme=lavender` switches back. The choice is remembered.
- **Add photo** in the spotlight shows your own pack picture for the current visit only; to add it for everyone see the README.

---

## Use it with your own data

The dashboard is a static website that reads five files. Replace them with yours and it works without changing a line of chart code.

1. **Fork** the repository on GitHub and enable **Settings → Pages → Source: GitHub Actions**.
2. Put your data in `dashboard/public/data/` as gzip CSV with a header row:

   | File | Required columns |
   |---|---|
   | `fct_sales.csv.gz` | `sales_line_id, invoice_date, invoice_number, document_type (invoice / creditnote), customer_key, product_key, source_system, order_match_method, quantity_cartons, quantity_pieces, net_revenue, cost_of_goods, gross_profit` |
   | `dim_customer.csv.gz` | `customer_key, customer_name, segment, city, lat, lon, first_invoice, last_invoice, status (active / lost)` |
   | `dim_product.csv.gz` | `product_key, product_code, product_name, brand, category, photo_file` (`photo_file` may be empty) |
   | `dim_date.csv.gz` | `date_day, is_ramadan, is_pre_ramadan` (set both to `false` if seasonality doesn't apply) |
   | `fct_plan.csv.gz` | `plan_month, category, plan_net_eur` |

   and update `meta.json` (`data_start`, `data_end`, row counts). If your data sits in a warehouse, the simplest route is to point the dbt
   project (`transform/profiles.yml`) at it and run `make transform export`.
3. Regions: the city → region mapping is at the top of `dashboard/src/pages/Ideas.tsx` (`REGION`, `REGION_CITIES`).
4. In `.github/workflows/pipeline.yml`, remove the steps **Extract -> clean -> dbt tests -> export**, **Data tests** and **Browser tests**:
   they rebuild and check the demo data and would overwrite yours.
5. Push. GitHub Actions builds and publishes your dashboard.

To try it on your computer: `cd dashboard && npm ci && npm run dev`, then open http://localhost:5173.
