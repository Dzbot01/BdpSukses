/* global Oo, Ca, A2 */
/** Jembatan ke React Router yang sudah ada di dalam bundle produksi host. */
export const Link = Oo;
export const useLocation = Ca;
export const useNavigate = typeof A2 === 'function' ? A2 : () => (to) => { window.location.assign(to); };
