// DuckDB-WASM in the browser: the clean marts are loaded once (gzip CSV, no extension needed), then every chart is a SQL query.
import * as duckdb from "@duckdb/duckdb-wasm";
import ehWasm from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url";
import ehWorker from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url";

const TABLES = ["fct_sales", "dim_customer", "dim_product", "dim_date", "fct_plan"];
let conn: duckdb.AsyncDuckDBConnection | null = null;

export async function initDB(onStep?: (s: string) => void) {
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(ehWorker));
  await db.instantiate(ehWasm);
  const base = new URL(`${import.meta.env.BASE_URL}data/`, location.href).href;
  const files: Record<string, string> = {};
  for (const t of TABLES) {
    onStep?.(`Loading ${t}`);
    const buf = new Uint8Array(await (await fetch(`${base}${t}.csv.gz`)).arrayBuffer());
    // some servers unzip .gz on the fly (Content-Encoding: gzip), others send the raw file: check the gzip magic bytes
    const gz = buf[0] === 0x1f && buf[1] === 0x8b;
    files[t] = gz ? `${t}.csv.gz` : `${t}.csv`;
    await db.registerFileBuffer(files[t], buf);
  }
  conn = await db.connect();
  await conn.query("set autoinstall_known_extensions = false; set autoload_known_extensions = false");
  for (const t of TABLES) await conn.query(`create table ${t} as select * from read_csv('${files[t]}', header = true, auto_detect = true)`);
  // one wide in-memory table for fast filtering: fact + the dimension columns the filters use
  await conn.query(`
    create table sales as
    select f.sales_line_id, f.invoice_date, f.invoice_number, f.document_type, f.customer_key, f.product_key, f.source_system,
           f.order_match_method, f.quantity_cartons::double as cartons, f.quantity_pieces::double as pieces,
           f.net_revenue::double as revenue, f.cost_of_goods::double as cost, f.gross_profit::double as profit,
           c.customer_name, c.segment, c.city, p.product_code, p.product_name, p.brand, p.category
    from fct_sales f join dim_customer c using (customer_key) join dim_product p using (product_key)`);
  const meta = await (await fetch(`${base}meta.json`)).json();
  return meta as { data_start: string; data_end: string; generated_at: string; tables: Record<string, { rows: number }> };
}

const norm = (v: unknown) => (typeof v === "bigint" ? Number(v) : v);
export async function q<T = any>(sql: string): Promise<T[]> {
  if (!conn) throw new Error("DB not ready");
  const res = await conn.query(sql);
  return res.toArray().map((r: any) => {
    const o = r.toJSON();
    for (const k in o) o[k] = norm(o[k]);
    return o as T;
  });
}
