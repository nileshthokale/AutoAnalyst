# AutoAnalyst — Drop a file. Get answers your manager will love.

**A free data-analysis tool that turns a raw CSV / Excel / JSON / XML file into a clean, manager-ready dashboard — automatically.** No formulas. No coding. No uploading your file to a server: everything is analysed **on your own device**, and every number is *computed*, never guessed.

### 🔗 Try it live: **[autooanalyst.vercel.app](https://autooanalyst.vercel.app/)**
### ⬇️ Or run it locally from this repo — same app, **no login at all** (see [Run it locally](#-run-it-locally) below)

![AutoAnalyst home — local version opens straight into the tool, no login](screenshots/01-home-local-no-login.jpg)

---

## Why people use it

Every analyst, manager, student and shop owner has the same moment: a messy spreadsheet lands on your desk and someone asks *"so what does this data say?"* — and the next two hours go into cleaning duplicates, fixing ₹ amounts typed as text, untangling mixed date formats, and building charts by hand.

AutoAnalyst does that whole job in **one automatic run**:

1. **Drop the file** — CSV, Excel, JSON or XML, even ugly real-world files
2. **It cleans itself** — duplicates removed, text money (`₹1,165/-`, `Rs. 2053`) parsed, dates unified, totals rows excluded
3. **It understands every column** — numbers, categories, ordered grades, dates, IDs, yes/no — classified automatically
4. **You get a dashboard** — headline finding, KPIs, insights in plain words, charts, alerts, and answers to the questions a manager actually asks
5. **Download everything** — cleaned data, an HTML/PDF report, or a file ready for Power BI

---

## The working flow, in screenshots

**1 · Upload a file — or start with a built-in sample** (E-Commerce, Food Delivery, Banking included)

![Upload panel and sample datasets](screenshots/02-upload-and-samples.jpg)

**2 · Watch it work** — converting, reading columns, cleaning, calculating, finding patterns

![Automatic analysis in progress](screenshots/03-processing.jpg)

**3 · Land on your dashboard** — the answer first, details after

![Executive dashboard: headline finding, KPIs, Data Health Score](screenshots/04-dashboard-executive.jpg)

---

## Not one dashboard — five. You choose.

Different people need different views of the same analysis, so the dashboard comes in **5 switchable styles** (your choice is remembered):

| Style | Best for |
|---|---|
| **Executive** (default) | Managers — KPIs, headline finding, top 3 insights, the 2 charts that matter |
| **Analyst** | The full workspace — every insight, chart, correlation, cleaning log and the Column Explorer |
| **Visual** | Charts-first — every chart at full scale with a one-line takeaway |
| **Present** | Meetings — a full-screen slide deck (11 slides, keyboard navigation) |
| **Compact** | Excel lovers — dense, data-first tables on one screen |

![Analyst style — the full detailed dashboard](screenshots/05-dashboard-analyst.jpg)

![Visual style — every chart at full scale](screenshots/06-dashboard-visual.jpg)

![Compact style — dense spreadsheet view](screenshots/07-dashboard-compact.jpg)

![Present style — full-screen slide deck for meetings](screenshots/09-dashboard-present.jpg)

**Customise it:** hide or show any section (Insights, Manager Questions, Alerts, Charts, Correlations, Health & Cleaning, Column Explorer, Data Preview). Your settings also apply to the exported HTML/PDF report.

![Customise panel — choose your sections](screenshots/08-customise-panel.jpg)

---

## What the analysis gives you

- **Headline finding** — the single most important thing in your data, in one sentence
- **Data Health Score (0–100)** — how clean your file is, and exactly what dragged it down (duplicates, blanks, formatting, extreme values)
- **Key Insights in plain words** — each with its basis (*"Based on 256 orders, Jan–Jun 2026"*) so anyone can trust and verify it
- **Manager Questions** — the questions bosses ask ("Which category earns most?", "What changed vs last period?") answered directly
- **Anomaly alerts** — spikes, drops and extreme values flagged before they embarrass you in a meeting
- **Period comparison** — this month vs last month, done honestly (partial months compared per-day, never fake "−100%")
- **Column Explorer** — every column's detected type and confidence; tap to correct it and the dashboard recalculates
- **Exports** — cleaned CSV, HTML report, print-ready PDF, a Power BI-ready Excel file, or everything in one ZIP

### Real proof, not a mockup
The screenshots above are from the built-in E-Commerce sample (260 raw orders → 256 clean). AutoAnalyst found: **Electronics = 46.1% of all orders**, **total ₹35.4 L**, **Data Health 77/100** — it lost points for 4 duplicates, 698 text-formatted values and 31 extreme prices it spotted and handled automatically. It has also been tested end-to-end on a **real 72,398-bill pharmacy database** — totals matched to the rupee (₹1.59 Cr purchases, exact).

---

## How it works

![How It Works page](screenshots/10-how-it-works.jpg)

The app follows the same workflow professional data teams use — understand the business question, profile the data, clean it, analyse at four levels (what happened → why → what next), and present it so a decision can be made. The in-app **How It Works** page explains the full method, the departments and industries it fits, and where human judgement still matters.

## Privacy — your data stays yours

![Privacy page](screenshots/11-privacy.jpg)

- **No AI reads your files.** Analysis uses fixed, verifiable rules — nothing is sent to ChatGPT, Gemini or any AI service
- **Files are processed in your browser** and are gone when you close the tab — never stored on a server, never sold, never shared
- The live site collects only your sign-in name and email (stored in your own browser)
- **For bank statements or highly sensitive data, use the local version below** — it runs entirely on your machine, works offline, and needs no login

Full details are on the in-app Privacy page.

---

## Live vs Local — which should you use?

| | **Live** — [autooanalyst.vercel.app](https://autooanalyst.vercel.app/) | **Local** — this repo |
|---|---|---|
| Cost | Free | Free |
| Login | Quick sign-in (name + email) | **None — opens straight into the tool** |
| Your files | Processed in your browser, never stored | Processed on your machine, never leave it |
| Internet needed | Yes | Only for the one-time install |
| Best for | Trying it instantly, sharing the link | Sensitive data, daily use, offline work |

## ⬇️ Run it locally

You need [Node.js](https://nodejs.org) 20+ installed. Then:

```bash
git clone https://github.com/nileshthokale/AutoAnalyst.git
cd AutoAnalyst
npm install --legacy-peer-deps
npm run dev
```

Open **http://localhost:3000** — that's it. No account, no sign-in screen, no setup. The app detects it is running on your machine and opens straight into the tool.

> The `--legacy-peer-deps` flag is needed once because of a version conflict in the current dependency tree; with [Bun](https://bun.sh) you can simply run `bun install && bun run dev` instead.

## Built-in samples

| Sample | Rows | Shows off |
|---|---|---|
| E-Commerce Orders (Amazon/Flipkart style) | 260 | ₹ pricing, duplicates, mixed dates, sale spikes |
| Food Delivery Orders (Zomato/Swiggy style) | 253 | Delivery time vs rating patterns, peak days |
| Banking Transactions | 220 | Lakh/crore balances, credit tiers, branches |

## Tech

React + TypeScript + Vite, a hand-built analysis engine (classification, cleaning, statistics, insights — no AI at runtime), Tailwind styling, dark & light themes. Deployed on Vercel; every push to `main` auto-deploys.

---

**Try the live site → [autooanalyst.vercel.app](https://autooanalyst.vercel.app/)** · Found a bug or have an idea? Open an issue on this repo.
