import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './Topbar';
import SessionWatcher from './SessionWatcher';

export default function AppLayout() {
  // controls slide-over nav drawer on mobile screens
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    // outer canvas uses --page-ground so light/dark theme + :root updates sidebar & frame globally
    <div className="min-h-screen bg-[var(--page-ground)] text-[var(--text-primary)] flex">
      <SessionWatcher />

      {/* Left sidebar sits directly on --page-ground */}
      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* .erp-panel pulls --workspace-bg, 1.5px --border-clear, and radius from index.css */}
      <div className="erp-panel flex-1 flex flex-col min-w-0 m-[8px] lg:my-[10px] lg:mr-[10px] lg:ml-0 !rounded-[14px] overflow-hidden">
        <TopBar onOpenMobile={() => setMobileNavOpen(true)} />

        <main className="flex-1 p-[14px] sm:p-[20px] xl:p-[24px] 2xl:p-[30px] max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
