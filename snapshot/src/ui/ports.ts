import { type Clock, type Metadata, type Wall } from "../domain/types";
import type { createSession } from "../state/session";
import type { mountDialogs } from "./dialogs";
export type Selection = {
  start: number;
  duration: number;
  home: string;
  ids: string[];
  meta: Metadata;
};
export type Ports = ReturnType<typeof createSession> &
  ReturnType<typeof mountDialogs> & {
    name: (c: Clock) => string;
    update: (force?: boolean) => void;
    openDate: (c: Clock) => void;
    localLabel: (ms: number, id: string) => string;
    clockLabel: (p: Wall) => string;
    dateText: (p: Wall, short?: boolean) => string;
    dayDelta: (a: Wall, b: Wall) => number;
    locale: () => string;
    pad: (n: number) => string;
    selectTime: (ms: number, save?: boolean) => void;
    finishMotion: () => void;
    choose: (selection: Selection) => void;
    openShare: (
      ms: number,
      ids: readonly string[],
      kind?: string,
      duration?: number | null,
      meta?: Metadata,
    ) => void;
    downloadCalendar: (
      a: number,
      b: number,
      ids: readonly string[],
      meta: Metadata,
    ) => void;
  };

// A controller can depend only on the commands it uses.
export type Commands<K extends keyof Ports["actions"]> = {
  actions: Pick<Ports["actions"], K>;
};
