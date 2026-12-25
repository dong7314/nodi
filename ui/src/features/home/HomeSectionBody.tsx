import { useRef, type ReactNode } from "react";
import { SidebarScrollOverlay } from "../workspace/SidebarScrollOverlay";

export function HomeSectionBody({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  return (
    <div className="home-section-scroll sidebar-scroll-shell">
      <div ref={viewport} className="home-section-body sidebar-native-scroll">
        {children}
      </div>
      <SidebarScrollOverlay targetRef={viewport} compact edgeFades />
    </div>
  );
}
