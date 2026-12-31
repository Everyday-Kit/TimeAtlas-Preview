// Load same-origin styles alongside the JS. Never relax the page CSP.
const loading = new Map<string, Promise<void>>();
export function toolStyle(url: string) {
  if (!loading.has(url)) {
    const task = new Promise<void>((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url + "?v=" + import.meta.env.VITE_VERSION;
      link.onload = () => resolve();
      link.onerror = () => {
        link.remove();
        loading.delete(url);
        reject(Error(url));
      };
      document.head.append(link);
    });
    loading.set(url, task);
  }
  return loading.get(url)!;
}
