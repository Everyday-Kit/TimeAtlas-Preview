import workerUrl from "../worker/annual-worker.ts?worker&url";
import { annual, type YearData } from "../domain/annual";
import { model, type Location } from "../domain/astronomy";
import { requests } from "./requests";
const get = requests<YearData>(10);
export function yearData(
  { lat, lon, zone }: Location,
  year: number,
  receive: (data: YearData | Error, done: boolean) => void,
) {
  const key = [lat, lon, zone, year, model, -0.833, -6, "civil-v1"].join("/");
  return get(
    key,
    (id, emit) => {
      const job = { site: { lat, lon, zone }, year, id };
      const rows: YearData = [];
      let worker: Worker | undefined,
        timer = 0,
        stopped = false;
      const stop = () => {
        stopped = true;
        worker?.terminate();
        clearTimeout(timer);
      };
      function fallback() {
        worker?.terminate();
        worker = undefined;
        if (stopped) return;
        rows.length = 0;
        const it = annual(job, 3);
        function next() {
          if (stopped) return;
          try {
            const batch = it.next();
            if (!batch.done) rows.push(...batch.value);
            if (batch.done || rows.length % 21 === 0)
              emit(id, rows, !!batch.done);
            if (!batch.done) timer = window.setTimeout(next, 0);
          } catch (e) {
            emit(id, new Error(String(e)), true);
          }
        }
        next();
      }
      try {
        worker = new Worker(workerUrl + "?v=" + import.meta.env.VITE_VERSION);
        worker.onmessage = ({ data }) => {
          if (stopped || !worker || data.id !== id) return;
          if (data.error) {
            stop();
            emit(id, new Error(data.error), true);
            return;
          }
          if (data.done) stop();
          else rows.push(...data.batch);
          emit(id, rows, !!data.done);
        };
        worker.onerror = (e) => {
          e.preventDefault();
          fallback();
        };
        worker.postMessage(job);
      } catch {
        fallback();
      }
      return stop;
    },
    receive,
  );
}
