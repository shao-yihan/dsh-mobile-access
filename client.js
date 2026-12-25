window.__ModuleLoader__.load({
  id: 'dsh-mobile-access',
  factory() {
    const css = `
/* dsh-mobile-access — phone/tablet layout polish for DeepSeek Harness.
   Only core DSH layout classes are targeted. No third-party plugin classes, DOM or data are read or
   modified by this stylesheet. Works on a vanilla DSH 0.3 install; desktop (>1200px) is untouched. */

@media (max-width: 1200px) {
  /* Let the app shell own scrolling; don't let a drag move the whole rounded frame up/down. */
  html, body { overflow: hidden !important; overscroll-behavior: none !important; }

  header[data-window-drag] { height: 64px !important; min-height: 0 !important; padding-top: 4px !important; }
  .an3WzG_tabs { margin-top: 4px !important; }
  .an3WzG_headerUtilities { margin-left: 8px !important; }
  .V4vHZW_scroll { padding: 12px 24px !important; }
  .GRgSLq_card { margin-bottom: 8px !important; padding-top: 6px !important; gap: 8px !important; }
}

@media (max-width: 600px) {
  /* iOS 26 standalone height fix (phones only): 100dvh can be short by the top safe-area inset. */
  html[data-dsh-mobile-access-standalone],
  html[data-dsh-mobile-access-standalone] body,
  html[data-dsh-mobile-access-standalone] #root,
  html[data-dsh-mobile-access-standalone] .mP3x-q_frame { height: 100vh !important; min-height: 100vh !important; }

  /* Core DSH composer dock: its stats are truncated at phone widths, so hide it there. */
  .GRgSLq_dock { display: none !important; }

  header[data-window-drag] { margin-top: env(safe-area-inset-top, 0px) !important; }
  .mP3x-q_leadingSeat { top: calc(11px + env(safe-area-inset-top, 0px)) !important; }
  .mP3x-q_frame:not([data-sidebar-collapsed="true"]) .mP3x-q_leadingSeat,
  .mP3x-q_frame[data-rightbar-fullscreen="true"] .mP3x-q_leadingSeat { display: none !important; }

  .V4vHZW_scroll { padding: 12px 16px !important; }
  .GRgSLq_root { padding-bottom: max(calc(env(safe-area-inset-bottom, 0px) - 8px), 0px) !important; }
  .GRgSLq_card { margin-bottom: 0 !important; }

  .mP3x-q_sidebarCol .wtg9ga_root {
    padding-top: calc(6px + env(safe-area-inset-top, 0px)) !important;
    padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px)) !important;
    box-sizing: border-box !important;
    height: 100% !important;
  }
  .AnXs9G_panel {
    padding-top: env(safe-area-inset-top, 0px) !important;
    padding-bottom: env(safe-area-inset-bottom, 0px) !important;
    box-sizing: border-box !important;
  }
  .acoR2W_panel {
    padding-top: env(safe-area-inset-top, 0px) !important;
    padding-bottom: env(safe-area-inset-bottom, 0px) !important;
    box-sizing: border-box !important;
  }
}

/* iPad home-screen web app only (attribute set by the early <head> script). No 100vh override on iPad:
   iPadOS 26 windowed mode can make 100vh taller than the visible window. */
@media (min-width: 601px) {
  html[data-dsh-mobile-access-standalone] header[data-window-drag] { margin-top: env(safe-area-inset-top, 0px) !important; }
  html[data-dsh-mobile-access-standalone] .mP3x-q_leadingSeat { top: calc(11px + env(safe-area-inset-top, 0px)) !important; }
  html[data-dsh-mobile-access-standalone] .mP3x-q_frame:not([data-sidebar-collapsed="true"]) .mP3x-q_leadingSeat,
  html[data-dsh-mobile-access-standalone] .mP3x-q_frame[data-rightbar-fullscreen="true"] .mP3x-q_leadingSeat { display: none !important; }
  html[data-dsh-mobile-access-standalone] .mP3x-q_sidebarCol .wtg9ga_root {
    padding-top: calc(6px + env(safe-area-inset-top, 0px)) !important;
    padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px)) !important;
    box-sizing: border-box !important;
    height: 100% !important;
  }
  html[data-dsh-mobile-access-standalone] .AnXs9G_panel,
  html[data-dsh-mobile-access-standalone] .acoR2W_panel {
    padding-top: env(safe-area-inset-top, 0px) !important;
    padding-bottom: env(safe-area-inset-bottom, 0px) !important;
    box-sizing: border-box !important;
  }
  html[data-dsh-mobile-access-standalone] .GRgSLq_root {
    padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px)) !important;
  }
}
`;
    return {
      inject: [],
      apply(ctx) {
        ctx.effect(() => {
          const style = document.createElement('style');
          style.id = 'dsh-mobile-access-styles';
          style.textContent = css;
          (document.head || document.documentElement).appendChild(style);
          document.documentElement.setAttribute('data-dsh-mobile-access', '');
          return () => {
            style.remove();
            document.documentElement.removeAttribute('data-dsh-mobile-access');
          };
        }, 'dsh-mobile-access: phone/tablet layout');
      },
    };
  },
});
