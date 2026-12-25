export default function WebViewOverlay(props: {
  url: string;
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-base">
      <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-3">
        <button
          onClick={props.onClose}
          className="rounded-lg border border-line bg-panel2 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent hover:text-accent"
        >
          Tutup
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-300">
          {props.title}
        </span>
        <span className="hidden shrink-0 text-xs text-slate-500 sm:block">{props.url}</span>
      </div>
      <iframe
        src={props.url}
        title={props.title}
        className="h-full w-full flex-1 border-0 bg-white"
        allow="clipboard-write"
      />
    </div>
  );
}
