"""
Source-system simulator: writes realistic, deliberately messy exports of the two systems the pipeline reads.

    python source_simulator/generate.py            # -> data/raw/sap/*.csv, data/raw/lexware/**/*.json

The company (Medina Foods GmbH) and every figure are fictional. Warda and Randa are real brands used only
as product names; the numbers do not describe them.

SAP S/4HANA (sales orders & deliveries), exported with SE16N as ';'-separated cp1252 text:
    KNA1  customers            MARA / MAKT / MARM  materials, texts, units of measure
    VBAK  sales order headers  VBAP  sales order items (one file per month)
  SAP habits reproduced: dd.mm.yyyy dates, decimal comma + thousand dots, trailing minus for negatives,
  zero-padded keys, upper-case names.

Lexware Office (invoicing) as API JSON pages (the format GET /v1/voucherlist + /v1/invoices returns):
    contacts/  articles/  invoices/  credit-notes/

Issues planted on purpose (the cleaning layer must handle each one; see docs/data_issues.md):
  1  overlapping monthly VBAP exports -> duplicate order lines
  2  rejected order lines (ABGRU) that are never invoiced
  3  SAP order number written 4 different ways in the invoice remark, sometimes missing
  4  customer numbers differ between systems; names spelled differently; some VAT IDs missing
  5  city spelled several ways ("Frankfurt a.M.", "FRANKFURT AM MAIN", ...)
  6  Lexware articles without GTIN; units in Karton vs Stück
  7  voided invoices, credit notes for SAP returns (order type RE)
  8  test customer and test orders in SAP
  9  online-shop invoices that exist only in Lexware (no SAP order)
 10  invoice prices that differ from the order price (agreed discounts)
"""

import json
import uuid
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
rng = np.random.default_rng(42)
START, END = date(2024, 1, 1), date(2026, 12, 27)
DAYS = pd.date_range(START, END, freq="D")
N = len(DAYS)
tyear = np.arange(N) / 365.25
uid = lambda: str(uuid.UUID(int=int(rng.integers(0, 2**63)) << 64 | int(rng.integers(0, 2**63))))  # noqa: E731

# ------------------------------------------------------------------ calendar
RAMADAN = {2024: date(2024, 3, 11), 2025: date(2025, 3, 1), 2026: date(2026, 2, 18), 2027: date(2027, 2, 8)}
EID_FITR = {2024: date(2024, 4, 10), 2025: date(2025, 3, 30), 2026: date(2026, 3, 20), 2027: date(2027, 3, 10)}
EID_ADHA = {2024: date(2024, 6, 16), 2025: date(2025, 6, 6), 2026: date(2026, 5, 27)}
EASTER = {2024: date(2024, 3, 31), 2025: date(2025, 4, 20), 2026: date(2026, 4, 5)}
HOL = set()
for y, e in EASTER.items():
    HOL |= {date(y, 1, 1), e - timedelta(2), e + timedelta(1), date(y, 5, 1), e + timedelta(39), e + timedelta(50), date(y, 10, 3), date(y, 12, 25), date(y, 12, 26)}


def season(d):
    f, ram = 1.0, 0.0
    for yy in (d.year, d.year + 1):
        if yy not in RAMADAN:
            continue
        k = (d - RAMADAN[yy]).days
        if -21 <= k < 0:
            f *= 1 + 0.5 * (k + 22) / 21; ram = 0.8
        elif 0 <= k < (EID_FITR[yy] - RAMADAN[yy]).days:
            f *= 1.3 if k < 15 else 1.1; ram = 1.0
        if yy in EID_ADHA and -14 <= (d - EID_ADHA[yy]).days < 0:
            f *= 1.2
    if d.month in (7, 8):
        f *= 0.85
    if date(d.year, 12, 24) <= d <= date(d.year, 12, 31) or d <= date(d.year, 1, 2):
        f *= 0.45
    return f, ram


SEAS = np.array([season(d.date()) for d in DAYS])
WD = np.array([0.0 if (d.date() in HOL or d.weekday() == 6) else 0.25 if d.weekday() == 5 else 1.1 if d.weekday() == 0 else 1.0 for d in DAYS])

# ------------------------------------------------------------------ products (SAP MARA / Lexware articles)
CATS = ["Pasta", "Couscous", "Harissa", "Olive oil", "Tuna", "Sardines", "Dates", "Pantry"]
P = [  # code, name EN, name DE (MAKT), brand, cat, € per carton 2024, pieces per carton, carton kg, popularity
    ("W-SP3", "Warda Spaghetti n°3 500g", "Warda Spaghetti Nr.3 500g", "Warda", "Pasta", 15.6, 20, 10.4, 1.0),
    ("W-CD2", "Warda Coude 2 500g", "Warda Hörnchen Coude 2 500g", "Warda", "Pasta", 15.6, 20, 10.4, 0.62),
    ("W-FL2", "Warda Fell 2 500g", "Warda Ditalini Fell 2 500g", "Warda", "Pasta", 15.6, 20, 10.4, 0.66),
    ("W-FA2", "Warda Farfalle 2 500g", "Warda Farfalle Tonde 2 500g", "Warda", "Pasta", 16.8, 20, 10.4, 0.46),
    ("W-HLE", "Warda Hlelem 500g", "Warda Hlelem Suppennudeln 500g", "Warda", "Pasta", 21.6, 20, 10.4, 0.38),
    ("W-NOU", "Warda Nouasser 500g", "Warda Nouasser 500g", "Warda", "Pasta", 14.2, 12, 6.3, 0.34),
    ("W-CFI", "Warda Couscous fin 1kg", "Warda Couscous fein 1kg", "Warda", "Couscous", 16.9, 10, 10.3, 0.9),
    ("W-CMO", "Warda Couscous moyen 1kg", "Warda Couscous mittel 1kg", "Warda", "Couscous", 16.9, 10, 10.3, 0.75),
    ("R-SPA", "Randa Spaghetti 500g", "Randa Spaghetti 500g", "Randa", "Pasta", 15.0, 20, 10.4, 0.95),
    ("R-COQ", "Randa Coquillettes 500g", "Randa Coquillettes 500g", "Randa", "Pasta", 15.0, 20, 10.4, 0.55),
    ("R-TLI", "Randa Tlitli 500g", "Randa Tlitli 500g", "Randa", "Pasta", 19.0, 20, 10.4, 0.42),
    ("R-CFI", "Randa Couscous fin 1kg", "Randa Couscous fein 1kg", "Randa", "Couscous", 15.9, 10, 10.3, 0.85),
    ("R-MHA", "Randa Mhamsa 1kg", "Randa Mhamsa 1kg", "Randa", "Couscous", 21.9, 10, 10.3, 0.5),
    ("M-HT70", "Harissa tube 70g", "Harissa Tube 70g", "Medina Select", "Harissa", 21.4, 24, 2.1, 0.7),
    ("M-HT135", "Harissa tin 135g", "Harissa Dose 135g", "Medina Select", "Harissa", 28.6, 24, 3.6, 0.85),
    ("M-HJ380", "Harissa jar 380g", "Harissa Glas 380g", "Medina Select", "Harissa", 29.9, 12, 5.8, 0.45),
    ("M-HC760", "Harissa catering tin 760g", "Harissa Gastro-Dose 760g", "Medina Select", "Harissa", 47.9, 12, 9.8, 0.4),
    ("M-OO1", "Extra virgin olive oil 1L", "Natives Olivenöl extra 1L", "Medina Select", "Olive oil", 71.4, 6, 6.6, 0.9),
    ("M-OO5", "Extra virgin olive oil 5L tin", "Natives Olivenöl extra 5L Kanister", "Medina Select", "Olive oil", 104.0, 2, 9.4, 0.75),
    ("M-TO160", "Tuna in olive oil 160g", "Thunfisch in Olivenöl 160g", "Medina Select", "Tuna", 56.4, 24, 4.4, 0.9),
    ("M-TC800", "Tuna catering tin 800g", "Thunfisch Gastro-Dose 800g", "Medina Select", "Tuna", 56.4, 6, 5.2, 0.45),
    ("M-SO125", "Sardines in oil 125g", "Sardinen in Öl 125g", "Medina Select", "Sardines", 27.6, 24, 3.6, 0.75),
    ("M-SH125", "Sardines with harissa 125g", "Sardinen mit Harissa 125g", "Medina Select", "Sardines", 31.0, 24, 3.6, 0.5),
    ("D-DN1", "Deglet Nour dates on the branch 1kg", "Deglet-Nour-Datteln am Zweig 1kg", "Medina Select", "Dates", 41.4, 6, 6.4, 0.6),
    ("D-DN500", "Deglet Nour dates box 500g", "Deglet-Nour-Datteln Schachtel 500g", "Medina Select", "Dates", 46.8, 12, 6.4, 0.75),
    ("P-TP400", "Tomato paste 400g", "Tomatenmark 400g", "Medina Select", "Pantry", 15.0, 12, 5.2, 0.7),
    ("P-FRK", "Frik (green wheat) 500g", "Frik grüner Weizen 500g", "Medina Select", "Pantry", 28.8, 12, 6.2, 0.4),
    ("P-CHK", "Chickpeas 1kg", "Kichererbsen 1kg", "Medina Select", "Pantry", 19.5, 10, 10.2, 0.55),
]
prod = pd.DataFrame(P, columns=["code", "name", "name_de", "brand", "category", "carton_price", "per_carton", "carton_kg", "popularity"])
prod["matnr"] = [f"{100100 + i * 7:018d}" for i in range(len(prod))]


def ean13(body12):
    s = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(body12))
    return body12 + str((10 - s % 10) % 10)


prod["ean"] = [ean13(f"6191234{50000 + i * 13:05d}") for i in range(len(prod))]  # 619 = Tunisia GS1 prefix
prod["lex_article_no"] = [f"{c}-{'K' if i % 3 else 'KRT'}" for i, c in enumerate(prod.code)]  # inconsistent suffixes
RAM_TILT = {"Pasta": 1.08, "Couscous": 1.15, "Harissa": 1.3, "Olive oil": 1.0, "Tuna": 1.05, "Sardines": 1.05, "Dates": 3.2, "Pantry": 1.45}
SKU_RAM = {"W-HLE": 2.6, "W-NOU": 2.1, "P-FRK": 1.6}


def price_index(i, code, cat):
    p = 1 + 0.028 * tyear[i]
    if cat == "Olive oil":
        p *= np.interp(tyear[i], [0, 0.4, 1.0, 1.6, 2.2, 3.0], [1.0, 1.03, 0.90, 0.78, 0.72, 0.71])
    return p


def sku_weight(i, row):
    w = row.popularity
    if row.brand == "Randa":
        w *= 1 + 0.16 * tyear[i]
    if row.brand == "Warda":
        w *= 1 - 0.04 * tyear[i]
    m = DAYS[i].month
    if row.code == "W-FA2" and m in (6, 7, 8):
        w *= 1.25
    if row.code in ("W-FL2", "W-HLE") and m in (11, 12, 1, 2):
        w *= 1.3
    ram = SEAS[i, 1]
    if ram > 0:
        w *= RAM_TILT[row.category] ** ram * SKU_RAM.get(row.code, 1.0) ** ram
    return w


# ------------------------------------------------------------------ customers (SAP KNA1 / Lexware contacts)
CITIES = [("Berlin", "10", .17, ["Berlin", "BERLIN", "Berlin-Neukölln"]), ("Frankfurt am Main", "60", .14, ["Frankfurt am Main", "Frankfurt a.M.", "FRANKFURT", "Frankfurt/Main"]),
          ("Hamburg", "20", .10, ["Hamburg", "HAMBURG"]), ("München", "80", .09, ["München", "Muenchen", "MÜNCHEN"]), ("Köln", "50", .09, ["Köln", "Koeln", "KÖLN"]),
          ("Düsseldorf", "40", .08, ["Düsseldorf", "Duesseldorf", "DÜSSELDORF"]), ("Stuttgart", "70", .07, ["Stuttgart", "STUTTGART"]), ("Nürnberg", "90", .05, ["Nürnberg", "Nuernberg"]),
          ("Mannheim", "68", .06, ["Mannheim", "MANNHEIM"]), ("Dortmund", "44", .05, ["Dortmund"]), ("Bonn", "53", .05, ["Bonn", "BONN"]), ("Hannover", "30", .05, ["Hannover", "HANNOVER"])]
SEGS = {"Maghreb grocer": (0.48, 0.95, 1.0, 6, [.22, .15, .10, .16, .13, .07, .08, .09]), "Oriental supermarket": (0.21, 1.2, 2.6, 10, [.21, .13, .08, .21, .14, .06, .08, .09]),
        "Restaurant & catering": (0.25, 1.1, 0.7, 4, [.18, .19, .14, .20, .17, .03, .02, .07]), "Wholesaler": (0.06, 0.6, 7.0, 14, [.25, .15, .08, .17, .13, .07, .07, .08])}
KTOKD = {"Maghreb grocer": "Z001", "Oriental supermarket": "Z002", "Restaurant & catering": "Z003", "Wholesaler": "Z004"}
STEM = {"Maghreb grocer": ["Épicerie", "Marché", "Lebensmittel", "Alimentation"], "Oriental supermarket": ["Orient Markt", "Mediterran Markt", "Basar Supermarkt"],
        "Restaurant & catering": ["Restaurant", "Couscous House", "Catering", "Grill"], "Wholesaler": ["Großhandel", "Import & Handel"]}
TUN = ["Carthage", "Sidi Bou", "Djerba", "Sousse", "Hammamet", "Kairouan", "Monastir", "Tozeur", "Bizerte", "Nabeul", "Sfax", "Médina", "Jasmin", "Atlas", "Oasis", "Zitouna", "Kasbah", "Yasmina"]
LEGAL = ["GmbH", "UG (haftungsbeschränkt)", "e.K.", "", "OHG"]
STREETS = ["Hauptstraße", "Bahnhofstraße", "Sonnenallee", "Kaiserstraße", "Münchener Straße", "Lindenstraße", "Marktplatz", "Industriestraße", "Hafenstraße"]

cust = []
for i in range(190):
    seg = rng.choice(list(SEGS), p=[v[0] for v in SEGS.values()])
    ci = rng.choice(len(CITIES), p=np.array([c[2] for c in CITIES]) / sum(c[2] for c in CITIES))
    city = CITIES[ci]
    base = f"{rng.choice(STEM[seg])} {rng.choice(TUN)}" if seg != "Wholesaler" else f"{rng.choice(TUN)} {rng.choice(STEM[seg])}"
    legal = rng.choice(LEGAL)
    start = 0 if i < 130 else int(rng.integers(30, N - 40))
    end = N if rng.random() > 0.15 else int(min(N, rng.integers(max(start + 90, 120), N + 300)))
    cust.append(dict(kunnr=f"{100001 + i:010d}", lex_no=str(10001 + int(rng.permutation(400)[0]) * 0 + i * 3 + 7), seg=seg, city=city[0], city_variants=city[3],
                     plz=f"{city[1]}{int(rng.integers(100, 999)):03d}", street=f"{rng.choice(STREETS)} {int(rng.integers(1, 180))}", name=f"{base} {legal}".strip(),
                     vat=f"DE{int(rng.integers(100000000, 999999999))}", start=start, end=end,
                     size=float(np.exp(rng.normal(0, 0.45))), rate=SEGS[seg][1] * float(np.exp(rng.normal(0, 0.25)))))
TEST = dict(kunnr="0000199999", lex_no=None, seg="Maghreb grocer", city="Frankfurt am Main", city_variants=["Frankfurt"], plz="60311", street="Musterweg 1",
            name="TEST KUNDE - NICHT VERWENDEN", vat="", start=0, end=N, size=0.3, rate=0.05)

# ------------------------------------------------------------------ simulate orders
orders, items, invoices, credits = [], [], [], []
vbeln = 100000
inv_no = {2024: 0, 2025: 0, 2026: 0}
gs_no = {2024: 0, 2025: 0, 2026: 0}
weights_cache = {}


def weights(i, seg):
    key = (i // 7, seg)  # weekly cache
    if key not in weights_cache:
        mix = np.array(SEGS[seg][4])
        w = np.array([sku_weight(i, r) for r in prod.itertuples()])
        cat_w = np.array([mix[CATS.index(c)] for c in prod.category])
        tot = pd.Series(w).groupby(prod.category.values).transform("sum").values
        weights_cache[key] = cat_w * w / tot
    return weights_cache[key]


def fmt_remark(v):
    r = rng.random()
    n = int(v)
    if r < 0.40:
        return f"Ihre Bestellung SAP {v}"
    if r < 0.65:
        return f"Auftrag {n}"
    if r < 0.85:
        return f"AB-Nr. {n} / Lieferung"
    if r < 0.97:
        return f"Bestellnr.: SO-{n}"
    return ""                                     # issue 3: reference missing


for i in range(N):
    d = DAYS[i].date()
    s, wd = SEAS[i, 0], WD[i]
    if wd == 0:
        continue
    for c in cust + [TEST]:
        if not (c["start"] <= i < c["end"]):
            continue
        p = min(0.9, c["rate"] / 5.3 * wd * np.sqrt(s))
        if rng.random() >= p:
            continue
        vbeln += 1
        is_test = c is TEST
        auart = "TA"
        nlines = max(1, int(rng.poisson(SEGS[c["seg"]][3] * np.sqrt(s))))
        w = weights(i, c["seg"])
        skus = rng.choice(len(prod), size=min(nlines, len(prod)), replace=False, p=w / w.sum())
        order_lines = []
        for pos, k in enumerate(sorted(skus)):
            r = prod.iloc[k]
            qty = max(1, int(round(SEGS[c["seg"]][2] * c["size"] * np.sqrt(s) * np.exp(rng.normal(0.4, 0.5)) * 2.2 / max(1.0, r.carton_price / 25))))
            price = round(r.carton_price * price_index(i, r.code, r.category), 2)
            abgru = "02" if rng.random() < 0.012 else ""  # issue 2: rejected line
            order_lines.append(dict(VBELN=f"{vbeln:010d}", POSNR=f"{(pos + 1) * 10:06d}", MATNR=r.matnr, ARKTX=r.name_de, KWMENG=qty, VRKME="KAR", NETPR=price,
                                    NETWR=round(qty * price, 2), ABGRU=abgru, ERDAT=d))
        items += order_lines
        netwr = round(sum(l["NETWR"] for l in order_lines if not l["ABGRU"]), 2)
        ship = d + timedelta(days=int(rng.choice([1, 1, 2, 2, 3])))
        orders.append(dict(VBELN=f"{vbeln:010d}", AUART=auart, ERDAT=d, VDATU=ship, KUNNR=c["kunnr"], VKORG="1000", VTWEG="10", NETWR=netwr, WAERK="EUR"))
        if is_test:
            continue                                   # issue 8: test orders are never invoiced
        # Lexware invoice for the delivered lines
        y = ship.year if ship.year in inv_no else d.year
        inv_no[y] += 1
        disc = 1 - (0.03 if c["seg"] == "Wholesaler" else 0.0) - (0.02 if rng.random() < 0.08 else 0.0)  # issue 10
        lines = []
        for l in order_lines:
            if l["ABGRU"]:
                continue
            r = prod[prod.matnr == l["MATNR"]].iloc[0]
            pieces = rng.random() < 0.04                # issue 6: some lines invoiced in pieces
            qty = l["KWMENG"] * (r.per_carton if pieces else 1)
            unit = round(l["NETPR"] * disc / (r.per_carton if pieces else 1), 4)
            lines.append(dict(type="material", name=r["name"] if rng.random() > 0.1 else r.name_de, articleNumber=r.lex_article_no, quantity=int(qty),
                              unitName="Stück" if pieces else rng.choice(["Karton", "Karton", "Krt."]),
                              unitPrice=dict(currency="EUR", netAmount=unit, taxRatePercentage=7), lineItemAmount=round(qty * unit, 2)))
        net = round(sum(l["lineItemAmount"] for l in lines), 2)
        status = "voided" if rng.random() < 0.006 else ("open" if ship > END - timedelta(days=25) and rng.random() < 0.5 else "paid")  # issue 7
        invoices.append(dict(id=uid(), voucherNumber=f"RE{y}-{inv_no[y]:06d}", voucherDate=f"{ship.isoformat()}T00:00:00.000+01:00", voucherStatus=status,
                             contact_kunnr=c["kunnr"], remark=fmt_remark(f"{vbeln:010d}"), lineItems=lines,
                             totalPrice=dict(currency="EUR", totalNetAmount=net, totalTaxAmount=round(net * 0.07, 2), totalGrossAmount=round(net * 1.07, 2))))
        if status == "voided":                         # a voided invoice is re-issued with a new number
            inv_no[y] += 1
            invoices.append({**invoices[-1], "id": uid(), "voucherNumber": f"RE{y}-{inv_no[y]:06d}", "voucherStatus": "paid"})
        # issue 7: SAP return (order type RE) + Lexware credit note, ~1.5 % of orders
        if rng.random() < 0.015 and lines:
            vbeln += 1
            ret_d = ship + timedelta(days=int(rng.integers(3, 20)))
            if ret_d > END:
                continue
            l0 = order_lines[0]
            rq = max(1, l0["KWMENG"] // 3)
            orders.append(dict(VBELN=f"{vbeln:010d}", AUART="RE", ERDAT=ret_d, VDATU=ret_d, KUNNR=c["kunnr"], VKORG="1000", VTWEG="10", NETWR=-round(rq * l0["NETPR"], 2), WAERK="EUR"))
            items.append(dict(VBELN=f"{vbeln:010d}", POSNR="000010", MATNR=l0["MATNR"], ARKTX=l0["ARKTX"], KWMENG=-rq, VRKME="KAR", NETPR=l0["NETPR"], NETWR=-round(rq * l0["NETPR"], 2), ABGRU="", ERDAT=ret_d))
            yy = ret_d.year
            gs_no[yy] += 1
            r = prod[prod.matnr == l0["MATNR"]].iloc[0]
            amt = round(rq * l0["NETPR"] * disc, 2)
            credits.append(dict(id=uid(), voucherNumber=f"GS{yy}-{gs_no[yy]:05d}", voucherDate=f"{ret_d.isoformat()}T00:00:00.000+01:00", voucherStatus="paid",
                                contact_kunnr=c["kunnr"], remark=f"Retoure zu {invoices[-1]['voucherNumber']} / SAP {vbeln:010d}",
                                lineItems=[dict(type="material", name=r["name"], articleNumber=r.lex_article_no, quantity=int(rq), unitName="Karton",
                                                unitPrice=dict(currency="EUR", netAmount=round(l0["NETPR"] * disc, 4), taxRatePercentage=7), lineItemAmount=amt)],
                                totalPrice=dict(currency="EUR", totalNetAmount=amt, totalTaxAmount=round(amt * 0.07, 2), totalGrossAmount=round(amt * 1.07, 2))))
    # issue 9: online shop, invoiced in Lexware only, one B2C contact, prices per piece
    n_on = rng.poisson(5 * (1 + 0.5 * tyear[i]) * s * (0.7 if wd < 0.5 else 1))
    for _ in range(n_on):
        y = d.year
        inv_no[y] += 1
        w = weights(i, "Maghreb grocer")
        ks = rng.choice(len(prod), size=int(rng.integers(1, 4)), replace=False, p=w / w.sum())
        lines = []
        for k in ks:
            r = prod.iloc[k]
            q = int(rng.integers(1, 6))
            unit = round(r.carton_price * price_index(i, r.code, r.category) / r.per_carton * 1.45, 2)
            lines.append(dict(type="material", name=r["name"], articleNumber=r.lex_article_no, quantity=q, unitName="Stück",
                              unitPrice=dict(currency="EUR", netAmount=unit, taxRatePercentage=7), lineItemAmount=round(q * unit, 2)))
        net = round(sum(l["lineItemAmount"] for l in lines), 2)
        invoices.append(dict(id=uid(), voucherNumber=f"RE{y}-{inv_no[y]:06d}", voucherDate=f"{d.isoformat()}T00:00:00.000+01:00", voucherStatus="paid",
                             contact_kunnr="ONLINE", remark=f"Shop-Bestellung #{int(rng.integers(10000, 99999))}", lineItems=lines,
                             totalPrice=dict(currency="EUR", totalNetAmount=net, totalTaxAmount=round(net * 0.07, 2), totalGrossAmount=round(net * 1.07, 2))))

# ------------------------------------------------------------------ write SAP exports (SE16N style)
SAP = RAW / "sap"
SAP.mkdir(parents=True, exist_ok=True)


def de_num(v, dec=2):
    s = f"{abs(v):,.{dec}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return s + "-" if v < 0 else s                     # SAP writes the minus sign after the number


def de_date(d):
    return d.strftime("%d.%m.%Y")


def write_sap(df, name):
    df.to_csv(SAP / name, sep=";", index=False, encoding="cp1252")


kna1 = pd.DataFrame([dict(KUNNR=c["kunnr"], NAME1=c["name"].upper(), STRAS=c["street"], PSTLZ=c["plz"], ORT01=rng.choice(c["city_variants"]),
                          LAND1="DE", STCEG=c["vat"] if rng.random() > 0.06 else "", KTOKD=KTOKD[c["seg"]], ERDAT=de_date(DAYS[c["start"]].date() - timedelta(days=int(rng.integers(30, 900)))))
                     for c in cust + [TEST]])
write_sap(kna1, "KNA1.csv")
write_sap(pd.DataFrame(dict(MATNR=prod.matnr, MTART="HAWA", MATKL=prod.category.str.upper().str.replace(" ", "_"), MEINS="ST", BRGEW=[de_num(x, 3) for x in prod.carton_kg],
                            GEWEI="KG", EAN11=prod.ean, MFRNR=prod.brand.str.upper())), "MARA.csv")
makt = pd.concat([pd.DataFrame(dict(MATNR=prod.matnr, SPRAS="D", MAKTX=prod.name_de)), pd.DataFrame(dict(MATNR=prod.matnr, SPRAS="E", MAKTX=prod["name"]))])
write_sap(makt, "MAKT.csv")
write_sap(pd.DataFrame(dict(MATNR=prod.matnr, MEINH="KAR", UMREZ=prod.per_carton, UMREN=1)), "MARM.csv")
# MBEW: standard cost per carton for each fiscal year (moving with purchase prices; olive oil margin recovers)
MARGIN = {"Pasta": 0.24, "Couscous": 0.22, "Harissa": 0.34, "Olive oil": None, "Tuna": 0.26, "Sardines": 0.30, "Dates": 0.28, "Pantry": 0.27}
mbew = []
for fy in (2024, 2025, 2026):
    i0 = int(np.where(DAYS == pd.Timestamp(f"{fy}-06-30"))[0][0])
    for r in prod.itertuples():
        m = MARGIN[r.category] if r.category != "Olive oil" else {2024: 0.13, 2025: 0.18, 2026: 0.22}[fy]
        m += float(rng.normal(0, 0.015))
        mbew.append(dict(MATNR=r.matnr, BWKEY="1000", LFGJA=fy, VPRSV="S", STPRS=de_num(r.carton_price * price_index(i0, r.code, r.category) * (1 - m)), PEINH=1, MEINS="KAR"))
write_sap(pd.DataFrame(mbew), "MBEW.csv")
vbak = pd.DataFrame(orders)
vbak["ERDAT"] = vbak.ERDAT.map(de_date); vbak["VDATU"] = vbak.VDATU.map(de_date); vbak["NETWR"] = vbak.NETWR.map(de_num)
write_sap(vbak, "VBAK.csv")
vbap = pd.DataFrame(items)
vbap["month"] = vbap.ERDAT.map(lambda d: d.strftime("%Y_%m"))
months = sorted(vbap.month.unique())
for j, mth in enumerate(months):                       # issue 1: each monthly file repeats the first 2 days of the next month
    part = vbap[vbap.month == mth]
    if j + 1 < len(months):
        nxt = vbap[(vbap.month == months[j + 1]) & (vbap.ERDAT.map(lambda d: d.day) <= 2)]
        part = pd.concat([part, nxt])
    out = part.drop(columns=["month", "ERDAT"]).copy()
    out["KWMENG"] = out.KWMENG.map(lambda v: de_num(v, 3)); out["NETPR"] = out.NETPR.map(de_num); out["NETWR"] = out.NETWR.map(de_num)
    write_sap(out, f"VBAP_{mth}.csv")

# ------------------------------------------------------------------ write Lexware Office API JSON
LEX = RAW / "lexware"
contact_id = {}
contacts = []
for c in cust:
    cid = uid(); contact_id[c["kunnr"]] = cid
    nm = c["name"]
    r = rng.random()
    if r < 0.3:
        nm = nm.replace("ß", "ss")                     # issue 4: spelling differs from SAP
    elif r < 0.45:
        nm = nm.replace(" GmbH", "").replace(" e.K.", "")
    elif r < 0.55:
        nm = nm.lower().title()
    contacts.append(dict(id=cid, version=int(rng.integers(1, 6)), roles=dict(customer=dict(number=int(c["lex_no"]))),
                         company=dict(name=nm, vatRegistrationId=c["vat"] if rng.random() > 0.08 else None),
                         addresses=dict(billing=[dict(street=c["street"], zip=c["plz"], city=rng.choice(c["city_variants"]), countryCode="DE")])))
oid = uid(); contact_id["ONLINE"] = oid
contacts.append(dict(id=oid, version=1, roles=dict(customer=dict(number=19999)), company=dict(name="Online-Shop Endkunden (Sammelkonto)", vatRegistrationId=None),
                     addresses=dict(billing=[dict(street="", zip="", city="", countryCode="DE")])))
art_id = {}
articles = []
for r in prod.itertuples():
    aid = uid(); art_id[r.lex_article_no] = aid
    articles.append(dict(id=aid, title=r.name, articleNumber=r.lex_article_no, gtin=r.ean if rng.random() > 0.15 else None,  # issue 6: missing GTIN
                         unitName="Karton", type="PRODUCT", price=dict(netPrice=r.carton_price, leadingPrice="NET", taxRate=7)))


def write_pages(folder, records, size=500):
    (LEX / folder).mkdir(parents=True, exist_ok=True)
    pages = max(1, int(np.ceil(len(records) / size)))
    for k in range(pages):
        chunk = records[k * size:(k + 1) * size]
        (LEX / folder / f"page_{k:04d}.json").write_text(json.dumps(dict(content=chunk, totalPages=pages, totalElements=len(records), number=k, size=size), ensure_ascii=False))


def finish(v):
    v = dict(v)
    v["address"] = dict(contactId=contact_id[v.pop("contact_kunnr")])
    v["lineItems"] = [dict(li) for li in v["lineItems"]]   # re-issued invoices share line objects
    for li in v["lineItems"]:
        li["id"] = art_id[li["articleNumber"]]
        del li["articleNumber"]
    return v


write_pages("contacts", contacts, 250)
write_pages("articles", articles, 250)
write_pages("invoices", [finish(v) for v in invoices])
write_pages("credit-notes", [finish(v) for v in credits])

# Controlling plan 2026 (an Excel sheet in real life): 2025 actual per month and category, +27 % growth target (new customers signed)
art_cat = dict(zip(prod.lex_article_no, prod.category))
rows = []
for v in invoices:
    if v["voucherStatus"] == "voided":
        continue
    m = v["voucherDate"][:7]
    if not m.startswith("2025"):
        continue
    for li in v["lineItems"]:
        rows.append((int(m[5:7]), art_cat[li["articleNumber"]], li["lineItemAmount"]))
plan = pd.DataFrame(rows, columns=["month", "category", "net"]).groupby(["month", "category"]).net.sum().reset_index()
plan["plan_net_eur"] = (plan.net * 1.27 * np.exp(rng.normal(0, 0.03, len(plan))) / 100).round() * 100
plan["plan_month"] = plan.month.map(lambda m: f"2026-{m:02d}-01")
SEEDS = ROOT / "transform" / "seeds"
SEEDS.mkdir(parents=True, exist_ok=True)
plan[["plan_month", "category", "plan_net_eur"]].to_csv(SEEDS / "sales_plan_2026.csv", index=False)

summary = dict(customers=len(cust), products=len(prod), sap_orders=len(orders), sap_items=len(items), sap_item_rows_exported=int(sum(len(pd.read_csv(f, sep=";", encoding="cp1252")) for f in SAP.glob("VBAP_*.csv"))),
               lexware_invoices=len(invoices), lexware_credit_notes=len(credits), net_invoiced=round(sum(v["totalPrice"]["totalNetAmount"] for v in invoices if v["voucherStatus"] != "voided")))
(RAW / "_generation_summary.json").write_text(json.dumps(summary, indent=2))
print(json.dumps(summary, indent=2))
