type Placement = "bottom-right" | "bottom-center";

export type ToastOptions = {
  durationMs?: number;
  placement?: Placement;
};

export type ToastPayload = {
  message: string;
  placement: Placement;
};

type Subscriber = (payload: ToastPayload | null) => void;

class ToastStore {
  private current: ToastPayload | null = null;
  private subs = new Set<Subscriber>();
  private timer: number | null = null;

  private notify() {
    for (const cb of this.subs) cb(this.current);
  }

  subscribe(cb: Subscriber) {
    this.subs.add(cb);
    // push current state
    cb(this.current);
    return () => {
      this.subs.delete(cb);
    };
  }

  clear() {
    this.current = null;
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.notify();
  }

  show(message: string, opts?: ToastOptions) {
    // default placement responsive
    let placement: Placement = "bottom-right";
    try {
      if (!opts?.placement) {
        const w = window.innerWidth || 0;
        placement = w > 640 ? "bottom-right" : "bottom-center";
      } else {
        placement = opts.placement;
      }
    } catch {
      placement = opts?.placement || "bottom-right";
    }
    const duration = opts?.durationMs ?? 1200;

    this.current = { message, placement };
    this.notify();

    if (this.timer) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.current = null;
      this.timer = null;
      this.notify();
    }, duration);
  }
}

export const toast = new ToastStore();
