// ONE logo file for the whole app: replace src/renderer/brand/logo.svg and run `npm run logo`
// (rebuilds build/icon.png and build/icon.ico for the window and installer). Every place that
// shows a logo (launcher, headers, monitors, T-bar badge, Studio) imports from here.
import logoUrl from './logo.svg';
export { logoUrl };
export const Logo = ({ className = '', size }: { className?: string; size?: number }) => <img src={logoUrl} alt="" draggable={false} className={className} style={size ? { width: size, height: size } : undefined} />;
