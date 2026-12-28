import { useEffect, useState } from "react";
import { q } from "./db";

/** Run one or more SQL queries; re-runs when the SQL text changes. */
export function useQueries<T extends Record<string, string>>(sqls: T): { [K in keyof T]: any[] } | null {
  const key = JSON.stringify(sqls);
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: any = {};
      for (const [k, s] of Object.entries(sqls)) out[k] = await q(s);
      if (alive) setData(out);
    })().catch((e) => console.error(e));
    return () => { alive = false; };
  }, [key]);
  return data;
}
