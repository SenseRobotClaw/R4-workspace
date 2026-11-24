declare const R4AppShell: {
  connect: typeof AppLifecycle.connect;
  page: typeof AppLifecycle.page;
  setSafeArea(display: unknown, style: CSSStyleDeclaration): void;
  setStatus(element: HTMLElement, message: string, state?: string): void;
  showError(element: HTMLElement, error: unknown, outcomeUnknown?: boolean): void;
};
