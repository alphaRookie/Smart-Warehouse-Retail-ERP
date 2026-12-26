import { Toaster, ToastIcon, resolveValue, toast } from 'react-hot-toast';

export default function CustomToastMsg() {
  return (
    <Toaster position="bottom-right" toastOptions={{ duration: 3000 }}>
      {(t) => {
        const isError = t.type === 'error';

        return (
          // erp-panel handles light/dark surface automatically
          <div
            onClick={() => toast.dismiss(t.id)}
            className={`erp-panel !rounded-[12px] flex items-center gap-2.5 px-3.5 py-2.5 shadow-lg text-[13px] cursor-pointer ${
              isError ? '!border-[#BB3544]' : '!border-[#1e905e]'
            }`}
          >
            <ToastIcon toast={t} />
            <span className="font-medium text-[var(--text-primary)]">
              {resolveValue(t.message, t)}
            </span>

            {/* stopPropagation prevents the dismiss click on the outer wrapper from firing twice */}
            <button
              type="button"
              aria-label="Close notification"
              onClick={(e) => {
                e.stopPropagation();
                toast.remove(t.id);
              }}
              className="ml-1.5 p-0.5 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] cursor-pointer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.65}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        );
      }}
    </Toaster>
  );
}
