/**
 * Early <head> script injected into DSH's index. It only runs the "edge-to-edge" part on:
 *   - iPhone / iPod, always (as before in dsh-mobile-compact)
 *   - iPad, only when already running as a home-screen standalone web app
 * Other browsers / desktops are untouched.
 *
 * The attribute values are namespaced to this plugin so a user can also run dsh-mobile-compact
 * or another layout plugin without sharing state.
 */
export const MOBILE_META_MARKER = 'data-dsh-mobile-access-meta';
export const STANDALONE_ATTR = 'data-dsh-mobile-access-standalone';

export const MOBILE_META_SCRIPT = `<script ${MOBILE_META_MARKER}="1">(function(){try{
var u=navigator.userAgent||"";
var isPhone=/iPhone|iPod/i.test(u);
var isPad=/iPad/i.test(u)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
var standalone=navigator.standalone===true||(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches);
if(!(isPhone||(isPad&&standalone)))return;
var v=document.querySelector('meta[name="viewport"]');
if(v&&v.getAttribute("content").indexOf("viewport-fit")<0){v.setAttribute("content","width=device-width, initial-scale=1, viewport-fit=cover");}
function ensureMeta(name,content){if(document.querySelector('meta[name="'+name+'"]'))return;var m=document.createElement("meta");m.name=name;m.content=content;document.head.appendChild(m);}
ensureMeta("apple-mobile-web-app-capable","yes");
ensureMeta("apple-mobile-web-app-status-bar-style","black-translucent");
if(standalone){document.documentElement.setAttribute("${STANDALONE_ATTR}","");}
}catch(e){}})();</script>`;

export function injectMobileMeta(html) {
  if (typeof html !== 'string' || html.includes(MOBILE_META_MARKER)) return html;
  return html.replace('</head>', `${MOBILE_META_SCRIPT}</head>`);
}
