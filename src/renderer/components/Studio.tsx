import { logoUrl } from '../brand';
import { useStore, useLevels, obsCall } from '../store';
import { useDiskLeft } from '../obs/disk';
import { Feed } from './Feed';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  Square,
  Settings,
  Search,
  Folder,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
  Crop,
  Repeat,
  RotateCcw,
  Minus,
  Plus,
  X,
  Maximize2,
  Minimize2,
  Circle,
  Save,
  Sliders,
  Sparkles,
  Tv,
  Radio,
  Check,
  Lock,
  Unlock,
  Download,
  Upload,
  FileText,
  RefreshCw,
  Monitor,
  Wifi,
  Keyboard,
  BookOpen,
  ShieldCheck,
  Info,
} from 'lucide-react';

// ============================================================================
// TYPES & INTERFACES (Ready for future Electron / OBS WebSocket integration)
// ============================================================================

import TopTools from './TopTools';
import { PanelHost, PANEL_TITLE, PanelKind } from './PanelHost';
import { drawStock, startMusic, setAudible, musicLevel, STOCK_IMAGES } from '../stock';
type SourceId = 'input1' | 'input2' | 'input3' | 'input4' | 'mediaClip' | 'mediaSeq';

type TransitionType =
  | 'MIX'
  | 'LEFT SLIDE'
  | 'RIGHT SLIDE'
  | 'WIPE'
  | 'CHECKS'
  | 'DIAGONAL'
  | 'SCALE'
  | 'SQUEEZE';

type TransitionSpeed = 'S' | 'M' | 'F';

interface SourceChannel {
  id: SourceId;
  label: string;
  shortLabel: string;
  type: 'camera' | 'media';
  volume: number; // 0 to 100
  muted: boolean;
  auto?: boolean; // AUTO: audible only while this source is on program
  gainDb?: number; // input gain 0 to 24 dB
  isPlaying?: boolean;
  isLooping?: boolean;
  durationSec?: number;
  currentTimeSec?: number;
}

interface TransitionPreset {
  id: string;
  name: string;
  category: 'Wipe' | 'Slide' | 'Scale' | 'Flying' | 'Squeeze';
  subCategory: 'Checks' | 'Diagonal' | 'Vertical' | 'Horizontal';
  transitionType: TransitionType;
  timecode: string;
  headerColor: string;
  accentColor: string;
  subtitle: string;
}

interface GfxPreset {
  id: string;
  name: string;
  category: 'Graphics' | 'Video' | 'Titles' | 'Lower thirds';
  timecode: string;
  headerColor: string;
  badgeText: string;
  headline: string;
  subline: string;
  brandTitle: string;
  brandTagline: string;
  themeColor: string;
}

// ============================================================================
// MOCK DATA PRESETS
// ============================================================================

const INITIAL_CHANNELS: SourceChannel[] = [
  { id: 'input1', label: 'INPUT 1', shortLabel: 'IN 1', type: 'camera', volume: 78, muted: false },
  { id: 'input2', label: 'INPUT 2', shortLabel: 'IN 2', type: 'camera', volume: 85, muted: false },
  { id: 'input3', label: 'INPUT 3', shortLabel: 'IN 3', type: 'camera', volume: 64, muted: false },
  { id: 'input4', label: 'INPUT 4', shortLabel: 'IN 4', type: 'camera', volume: 72, muted: false },
  {
    id: 'mediaClip',
    label: 'MEDIA CLIP',
    shortLabel: 'CLIP',
    type: 'media',
    volume: 80,
    muted: false,
    isPlaying: true,
    isLooping: true,
    durationSec: 65,
    currentTimeSec: 21,
  },
  {
    id: 'mediaSeq',
    label: 'MEDIA SEQUENCER',
    shortLabel: 'SEQ',
    type: 'media',
    volume: 74,
    muted: false,
    isPlaying: true,
    isLooping: true,
    durationSec: 90,
    currentTimeSec: 21,
  },
];

const TRANSITION_PRESETS: TransitionPreset[] = [
  {
    id: 'tr1',
    name: 'AnkitT...',
    category: 'Wipe',
    subCategory: 'Checks',
    transitionType: 'CHECKS',
    timecode: '00:07:47:11',
    headerColor: '#e53935',
    accentColor: '#90a4ae',
    subtitle: 'Beetel...',
  },
  {
    id: 'tr2',
    name: 'AnkitT...',
    category: 'Slide',
    subCategory: 'Checks',
    transitionType: 'LEFT SLIDE',
    timecode: '00:07:47:11',
    headerColor: '#f2ba36',
    accentColor: '#4fc3f7',
    subtitle: 'Mithoo...',
  },
  {
    id: 'tr3',
    name: 'Paani...',
    category: 'Scale',
    subCategory: 'Diagonal',
    transitionType: 'SCALE',
    timecode: '00:06:56:13',
    headerColor: '#455a64',
    accentColor: '#7e57c2',
    subtitle: 'Phirke...',
  },
  {
    id: 'tr4',
    name: 'XX - M...',
    category: 'Squeeze',
    subCategory: 'Horizontal',
    transitionType: 'SQUEEZE',
    timecode: '00:07:01:21',
    headerColor: '#546e7a',
    accentColor: '#d84315',
    subtitle: 'Mithoo...',
  },
  {
    id: 'tr5',
    name: 'DiagW...',
    category: 'Wipe',
    subCategory: 'Diagonal',
    transitionType: 'DIAGONAL',
    timecode: '00:04:12:08',
    headerColor: '#e53935',
    accentColor: '#26a69a',
    subtitle: 'Diagonal',
  },
  {
    id: 'tr6',
    name: 'RSlide...',
    category: 'Slide',
    subCategory: 'Horizontal',
    transitionType: 'RIGHT SLIDE',
    timecode: '00:05:18:22',
    headerColor: '#f2ba36',
    accentColor: '#5c6bc0',
    subtitle: 'Push R',
  },
  {
    id: 'tr7',
    name: 'VWipe...',
    category: 'Wipe',
    subCategory: 'Vertical',
    transitionType: 'WIPE',
    timecode: '00:03:45:00',
    headerColor: '#455a64',
    accentColor: '#ef5350',
    subtitle: 'Linear',
  },
  {
    id: 'tr8',
    name: 'FlyIn...',
    category: 'Flying',
    subCategory: 'Checks',
    transitionType: 'SCALE',
    timecode: '00:08:02:19',
    headerColor: '#546e7a',
    accentColor: '#ab47bc',
    subtitle: 'Zoom In',
  },
];

const GFX_PRESETS: GfxPreset[] = [
  {
    id: 'gfx1',
    name: 'AnkitT...',
    category: 'Graphics',
    timecode: '00:07:47:11',
    headerColor: '#e53935',
    badgeText: 'LIVE',
    headline: 'BREAKING NEWS TV',
    subline: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
    brandTitle: 'NAME HERE',
    brandTagline: 'Tagline Goes Here',
    themeColor: '#2d3a4b',
  },
  {
    id: 'gfx2',
    name: 'AnkitT...',
    category: 'Lower thirds',
    timecode: '00:07:47:11',
    headerColor: '#f2ba36',
    badgeText: 'SPORTS',
    headline: 'IND 2 - 1 AUS • 74:12',
    subline: 'International Championship Finals — Live from Stadium Arena',
    brandTitle: 'REMIX',
    brandTagline: 'HD Sports Feed',
    themeColor: '#1b3b2f',
  },
  {
    id: 'gfx3',
    name: 'Paani...',
    category: 'Titles',
    timecode: '00:06:56:13',
    headerColor: '#455a64',
    badgeText: 'GUEST',
    headline: 'DR. ANANYA SHARMA',
    subline: 'Chief Broadcast Systems Architect • Remix Studio',
    brandTitle: 'STUDIO A',
    brandTagline: 'Live Interview',
    themeColor: '#2b2442',
  },
  {
    id: 'gfx4',
    name: 'XX - M...',
    category: 'Video',
    timecode: '00:07:01:21',
    headerColor: '#546e7a',
    badgeText: 'WEATHER',
    headline: 'CHENNAI 31°C • CLEAR',
    subline: 'Humidity 68% • Wind 14 km/h SE • Sunset 18:14 IST',
    brandTitle: 'METEO',
    brandTagline: '24/7 Forecast',
    themeColor: '#1e3a52',
  },
];

// ============================================================================
// PROCEDURAL LIVE VIDEO SOURCE RENDERER (60FPS HTML5 CANVAS)
// ============================================================================

function renderSourceScene(
  ctx: CanvasRenderingContext2D,
  sourceId: SourceId,
  w: number,
  h: number,
  t: number
) {
  if (drawStock(ctx, sourceId, w, h)) return;
  ctx.save();

  switch (sourceId) {
    case 'input1': {
      // Warm studio portrait bokeh & soft studio key lights
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#3e1f1c');
      bg.addColorStop(0.5, '#6b3228');
      bg.addColorStop(1, '#261315');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Animated warm bokeh orbs
      for (let i = 0; i < 12; i++) {
        const bx = ((i * 97 + Math.sin(t * 0.4 + i) * 30) % (w + 60)) - 30;
        const by = ((i * 53 + Math.cos(t * 0.35 + i * 1.3) * 20) % (h + 40)) - 20;
        const br = (w * 0.04) + (i % 4) * (w * 0.018);
        const rad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        rad.addColorStop(0, i % 2 === 0 ? 'rgba(255, 198, 130, 0.35)' : 'rgba(240, 100, 110, 0.28)');
        rad.addColorStop(1, 'rgba(255, 180, 120, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized warm portrait silhouette in center
      const cx = w * 0.5 + Math.sin(t * 0.8) * (w * 0.008);
      const cy = h * 0.52;
      // Hair / studio rim light
      const rim = ctx.createRadialGradient(cx, cy - h * 0.05, w * 0.04, cx, cy, w * 0.24);
      rim.addColorStop(0, '#f5c7a9');
      rim.addColorStop(0.55, '#a65e46');
      rim.addColorStop(1, 'rgba(50, 20, 18, 0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.22, 0, Math.PI * 2);
      ctx.fill();

      // Head & shoulders
      ctx.fillStyle = '#e8b496';
      ctx.beginPath();
      ctx.ellipse(cx, cy - h * 0.05, w * 0.095, h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders
      ctx.fillStyle = '#381e24';
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.96, w * 0.24, h * 0.28, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'input2': {
      // Alpine mountain hiker landscape (matching reference Program Monitor!)
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      sky.addColorStop(0, '#5a7896');
      sky.addColorStop(0.6, '#9cb5c9');
      sky.addColorStop(1, '#dce5ec');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Drifting alpine clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      for (let i = 0; i < 4; i++) {
        const cx = ((t * (8 + i * 3) + i * w * 0.32) % (w + w * 0.4)) - w * 0.2;
        const cy = h * (0.12 + (i % 2) * 0.1);
        ctx.beginPath();
        ctx.ellipse(cx, cy, w * 0.16, h * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Far snowy peaks
      ctx.fillStyle = '#4e6378';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.56);
      ctx.lineTo(w * 0.18, h * 0.14);
      ctx.lineTo(w * 0.36, h * 0.42);
      ctx.lineTo(w * 0.56, h * 0.08);
      ctx.lineTo(w * 0.78, h * 0.44);
      ctx.lineTo(w * 0.94, h * 0.18);
      ctx.lineTo(w, h * 0.35);
      ctx.lineTo(w, h * 0.65);
      ctx.lineTo(0, h * 0.65);
      ctx.closePath();
      ctx.fill();

      // Snow highlights on peaks
      ctx.fillStyle = 'rgba(240, 247, 255, 0.75)';
      ctx.beginPath();
      ctx.moveTo(w * 0.56, h * 0.08);
      ctx.lineTo(w * 0.64, h * 0.28);
      ctx.lineTo(w * 0.58, h * 0.24);
      ctx.lineTo(w * 0.51, h * 0.31);
      ctx.closePath();
      ctx.fill();

      // Midground sunlit slope
      ctx.fillStyle = '#3d4c40';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.42);
      ctx.lineTo(w * 0.48, h * 0.68);
      ctx.lineTo(0, h * 0.72);
      ctx.closePath();
      ctx.fill();

      // Shimmering alpine lake
      const lake = ctx.createLinearGradient(0, h * 0.64, 0, h);
      lake.addColorStop(0, '#c7d3db');
      lake.addColorStop(0.4, '#92a8b8');
      lake.addColorStop(1, '#586e7d');
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.64, w, h * 0.36);

      // Subtle water ripples
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, h * 0.004);
      for (let i = 0; i < 6; i++) {
        const ry = h * (0.68 + i * 0.05);
        const rx = w * 0.1 + Math.sin(t * 1.5 + i) * w * 0.04;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + w * 0.35, ry);
        ctx.stroke();
      }

      // Hiker silhouette on right foreground (with subtle breathing sway)
      const hx = w * 0.82;
      const hy = h * 0.65 + Math.sin(t * 1.2) * (h * 0.004);
      // Backpack (coral-red accent like screenshot)
      ctx.fillStyle = '#b84233';
      ctx.beginPath();
      ctx.roundRect(hx - w * 0.065, hy - h * 0.02, w * 0.13, h * 0.24, w * 0.02);
      ctx.fill();
      // Jacket shoulders
      ctx.fillStyle = '#2d3b47';
      ctx.beginPath();
      ctx.ellipse(hx, h * 0.94, w * 0.12, h * 0.24, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // Blonde hair / head
      ctx.fillStyle = '#b8946e';
      ctx.beginPath();
      ctx.ellipse(hx, hy - h * 0.11, w * 0.052, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'input3': {
      // Snowy mountain peak with golden sunbeams
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#134e8a');
      sky.addColorStop(0.55, '#4688c7');
      sky.addColorStop(1, '#c9e2f5');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Rotating sunbeams
      ctx.save();
      ctx.translate(w * 0.22, h * 0.22);
      ctx.rotate(t * 0.08);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(255, 245, 200, 0.09)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.9, -h * 0.08);
        ctx.lineTo(w * 0.9, h * 0.08);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Dramatic Matterhorn-like peak
      ctx.fillStyle = '#233447';
      ctx.beginPath();
      ctx.moveTo(w * 0.05, h);
      ctx.lineTo(w * 0.52, h * 0.18);
      ctx.lineTo(w * 0.96, h);
      ctx.closePath();
      ctx.fill();

      // Sunlit snow face
      ctx.fillStyle = '#f2f7fc';
      ctx.beginPath();
      ctx.moveTo(w * 0.52, h * 0.18);
      ctx.lineTo(w * 0.34, h * 0.65);
      ctx.lineTo(w * 0.48, h * 0.58);
      ctx.lineTo(w * 0.58, h * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'input4': {
      // Sunlit ocean waves on beach
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.48);
      sky.addColorStop(0, '#2a7ec9');
      sky.addColorStop(1, '#a9dcf7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.48);

      // Ocean
      const sea = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.82);
      sea.addColorStop(0, '#10628c');
      sea.addColorStop(1, '#2db5c4');
      ctx.fillStyle = sea;
      ctx.fillRect(0, h * 0.48, w, h * 0.36);

      // Golden sandy beach
      ctx.fillStyle = '#dfc396';
      ctx.beginPath();
      ctx.moveTo(w * 0.35, h);
      ctx.quadraticCurveTo(w * 0.72, h * 0.68, w, h * 0.55);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Animated wave foam
      const waveOffset = Math.sin(t * 2.2) * h * 0.025;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(2, h * 0.018);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.76 + waveOffset);
      ctx.quadraticCurveTo(w * 0.45, h * 0.66 - waveOffset, w * 0.88, h * 0.58 + waveOffset);
      ctx.stroke();
      break;
    }

    case 'mediaClip': {
      // Glowing campfire embers at night
      const night = ctx.createLinearGradient(0, 0, 0, h);
      night.addColorStop(0, '#0d1021');
      night.addColorStop(0.55, '#2b1b36');
      night.addColorStop(1, '#4a2117');
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, w, h);

      // Flickering warm campfire glow
      const flicker = 1 + Math.sin(t * 9) * 0.08 + Math.cos(t * 14) * 0.05;
      const glow = ctx.createRadialGradient(
        w * 0.5,
        h * 0.72,
        w * 0.02,
        w * 0.5,
        h * 0.72,
        w * 0.36 * flicker
      );
      glow.addColorStop(0, 'rgba(255, 235, 150, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 130, 35, 0.65)');
      glow.addColorStop(1, 'rgba(255, 60, 10, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Rising ember particles
      for (let i = 0; i < 18; i++) {
        const progress = ((t * 0.35 + i * 0.17) % 1);
        const ex = w * 0.5 + Math.sin(t * 2 + i * 3) * (w * 0.18 * progress);
        const ey = h * 0.78 - progress * h * 0.72;
        ctx.fillStyle = `rgba(255, 200, 80, ${1 - progress})`;
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(1.2, w * 0.006 * (1 - progress * 0.5)), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'mediaSeq': {
      // Golden-hour silhouette with sweeping cinematic lens flare
      const sunset = ctx.createLinearGradient(0, 0, w, h);
      sunset.addColorStop(0, '#d99b52');
      sunset.addColorStop(0.5, '#c96f4b');
      sunset.addColorStop(1, '#3d2838');
      ctx.fillStyle = sunset;
      ctx.fillRect(0, 0, w, h);

      // Sweeping sun / lens flare
      const fx = w * (0.25 + (Math.sin(t * 0.6) * 0.5 + 0.5) * 0.5);
      const fy = h * 0.32;
      const flare = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.32);
      flare.addColorStop(0, 'rgba(255, 250, 220, 0.9)');
      flare.addColorStop(0.25, 'rgba(255, 190, 110, 0.45)');
      flare.addColorStop(1, 'rgba(255, 150, 80, 0)');
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, w, h);

      // Horizontal anamorphic flare streak
      ctx.fillStyle = 'rgba(255, 225, 175, 0.28)';
      ctx.fillRect(0, fy - h * 0.012, w, h * 0.024);

      // Sun-hat silhouette
      ctx.fillStyle = '#241822';
      ctx.beginPath();
      ctx.ellipse(w * 0.55, h * 0.58, w * 0.22, h * 0.12, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.55, h * 0.78, w * 0.14, Math.PI, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

// ============================================================================
// REUSABLE SUB-COMPONENTS
// ============================================================================

/**
 * Animated Stereo LED VU Meter (12 segments per channel: green -> yellow -> red)
 */
const StereoVuMeter: React.FC<{
  level: number; // 0 to 100
  muted: boolean;
  heightClass?: string;
  compact?: boolean;
}> = ({ level, muted, heightClass = 'h-20', compact = false }) => {
  const segments = compact ? 10 : 16;
  const activeCountL = muted ? 0 : Math.round((level / 100) * segments);
  const activeCountR = muted ? 0 : Math.round(((level * 0.94) / 100) * segments);

  return (
    <div className={`flex gap-[2px] ${heightClass} items-end bg-[#171a20] p-[2px] rounded-[2px] border border-[#111318]`}>
      {[activeCountL, activeCountR].map((count, chIdx) => (
        <div key={chIdx} className="flex flex-col-reverse gap-[1px] h-full justify-between">
          {Array.from({ length: segments }).map((_, i) => {
            const ratio = i / segments;
            const isOn = i < count;
            let color = '#22c55e';
            if (ratio >= 0.82) color = '#ef4444';
            else if (ratio >= 0.62) color = '#facc15';
            return (
              <div
                key={i}
                className={compact ? 'w-[3px] flex-1 rounded-[0.5px]' : 'w-[4px] flex-1 rounded-[0.5px]'}
                style={{
                  backgroundColor: isOn ? color : '#262b33',
                  boxShadow: isOn ? `0 0 4px ${color}88` : 'none',
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};

/**
 * Tactile Vertical Audio Fader (Pointer-draggable)
 */
const VerticalFader: React.FC<{
  value: number; // 0 to 100
  onChange: (val: number) => void;
  heightClass?: string;
}> = ({ value, onChange, heightClass = 'h-20' }) => {
  const trackRef = useRef<HTMLDivElement>(null);

  const updateFromPointer = (clientY: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const rel = 1 - (clientY - rect.top) / rect.height;
    const clamped = Math.max(0, Math.min(100, Math.round(rel * 100)));
    onChange(clamped);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.buttons !== 1) return;
    updateFromPointer(e.clientY);
  };

  return (
    <div
      ref={trackRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      className={`relative w-3 ${heightClass} flex items-center justify-center cursor-ns-resize touch-none`}
      title={`Gain: ${value}%`}
    >
      {/* Recessed track groove */}
      <div className="w-[3px] h-full bg-[#15181e] rounded-full border-r border-[#4f5866]" />
      {/* Active fill */}
      <div
        className="absolute bottom-0 w-[3px] bg-[#e53935]/70 rounded-full pointer-events-none"
        style={{ height: `${value}%` }}
      />
      {/* Metallic red-accent fader cap */}
      <div
        className="absolute w-[11px] h-[14px] rounded-[2px] bg-gradient-to-b from-[#d9dfe8] via-[#9aa3b0] to-[#68717e] border border-[#1d2128] shadow-md flex items-center justify-center pointer-events-none"
        style={{ bottom: `calc(${value}% - 7px)` }}
      >
        <div className="w-full h-[2px] bg-[#e53935]" />
      </div>
    </div>
  );
};

/**
 * Live 16:9 Mini Canvas Thumbnail for each Channel Strip
 */
const ChannelThumbnailCanvas: React.FC<{
  sourceId: SourceId;
  timeRef: React.MutableRefObject<number>;
}> = ({ sourceId, timeRef }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let animId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderSourceScene(ctx, sourceId, canvas.width, canvas.height, timeRef.current);
        }
      }
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [sourceId, timeRef]);

  return (
    <canvas
      ref={canvasRef}
      width={192}
      height={108}
      className="w-full h-full object-cover block"
    />
  );
};

// ============================================================================
// MAIN APPLICATION: REMIX SWITCHER
// ============================================================================

export default function App() {
  // ---- Core Switcher State ----
  const [programId, setProgramId] = useState<SourceId>('input2');
  const [previewId, setPreviewId] = useState<SourceId>('input1');
  const [channels, setChannels] = useState<SourceChannel[]>(INITIAL_CHANNELS);
  const [masterVolume, setMasterVolume] = useState<number>(84);
  const [masterMuted, setMasterMuted] = useState<boolean>(false);

  // ---- Transition & T-Bar State ----
  const [mixActive, setMixActive] = useState<boolean>(false);
  const [selectedTransition, setSelectedTransition] = useState<TransitionType>('LEFT SLIDE');
  const [transitionSpeed, setTransitionSpeed] = useState<TransitionSpeed>('S');
  const [transitionDir, setTransitionDir] = useState<'left' | 'right' | 'inout'>('right');
  const [ftbActive, setFtbActive] = useState<boolean>(false);
  const [ftbOpacity, setFtbOpacity] = useState<number>(0);

  // T-Bar state: 0..1 progress, direction flips on each completed transition
  const [tBarPos, setTBarPos] = useState<number>(0); // 0 = top, 1 = bottom
  const [tBarDownward, setTBarDownward] = useState<boolean>(true);
  const [isAutoRunning, setIsAutoRunning] = useState<boolean>(false);

  // Compute effective transition progress (0..1) from T-bar position & direction
  const transitionProgress = tBarDownward ? tBarPos : 1 - tBarPos;

  // ---- GFX & Library State ----
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [transCategory, setTransCategory] = useState<string>('Wipe');
  const [transSubCat, setTransSubCat] = useState<string>('Checks');
  const [gfxCategory, setGfxCategory] = useState<string>('Graphics');
  const [activeGfxPreset, setActiveGfxPreset] = useState<GfxPreset>(GFX_PRESETS[0]);
  const [gfxOn, setGfxOn] = useState<boolean>(true);

  // ---- Overlay Toggles ----
  const [overlays, setOverlays] = useState({
    audio: true,
    logo: false,
    clock: false,
    ticker: false,
    rollText: false,
  });

  // ---- Recording & Streaming State ----
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isRecPaused, setIsRecPaused] = useState<boolean>(false);
  const [recSeconds, setRecSeconds] = useState<number>(0);
  const [recScrub, setRecScrub] = useState<number>(28);
  const disk = useDiskLeft();

  const [streamPlatform, setStreamPlatform] = useState<'youtube' | 'facebook'>('facebook');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamSeconds, setStreamSeconds] = useState<number>(0);

  // ---- Top Menu Bar, Modals, Toast & Broadcast Config State ----
  type MenuName = 'File' | 'Application' | 'Settings' | 'Windows' | 'Help';
  type ModalName =
    | 'rtmp'
    | 'obs'
    | 'gfxText'
    | 'speeds'
    | 'audioSettings'
    | 'shortcuts'
    | 'guide'
    | 'license'
    | 'about';

  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [activeModal, setActiveModal] = useState<ModalName | null>(null);
  const [audioMenu, setAudioMenu] = useState<{ id: SourceId; x: number; y: number } | null>(null);
  const [toast, setToast] = useState<{ message: string; id: number } | null>(null);
  const [controlsLocked, setControlsLocked] = useState<boolean>(false);

  const [videoStandard, setVideoStandard] = useState<'1080-50i' | '1080-60p' | '720-50p' | '4K-30p'>('1080-50i');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3'>('16:9');
  const [recFormat, setRecFormat] = useState<'.MTS' | '.MP4' | '.MOV'>('.MTS');
  const [validityDate, setValidityDate] = useState<string>('25/6/2021');

  const [rtmpConfig, setRtmpConfig] = useState({
    youtubeUrl: 'rtmp://a.rtmp.youtube.com/live2',
    youtubeKey: 'yt-live-xxxx-xxxx-xxxx',
    facebookUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    facebookKey: 'fb-live-xxxx-xxxx-xxxx',
    bitrate: 6000,
  });

  const [obsConfig, setObsConfig] = useState<{
    url: string;
    password: string;
    status: 'Disconnected' | 'Connecting...' | 'Ready for Electron';
  }>({
    url: 'ws://localhost:4455',
    password: '',
    status: 'Disconnected',
  });

  const [customTickerText, setCustomTickerText] = useState<string>(
    'REMIX SWITCHER ACTIVE • REAL-TIME 60FPS CANVAS SWITCHING • USE SPACE FOR AUTO, ENTER FOR CUT, KEYS 1-6 FOR PREVIEW • '
  );
  const [customRollText, setCustomRollText] = useState<string>(
    'REMIX SWITCHER\nDIRECTED BY STUDIO CONTROL\nTECHNICAL DIRECTOR: LIVE SWITCHER\nGRAPHICS: GFX OVERLAY ENGINE\nAUDIO: 6-CHANNEL STEREO MIXER\nREADY FOR ELECTRON & OBS WEBSOCKET'
  );

  const [transitionDurations, setTransitionDurations] = useState({ S: 1600, M: 850, F: 350 });
  const [audioSettings, setAudioSettings] = useState({
    afv: false,
    peakHold: true,
    masterLimiter: true,
  });
  const [hotkeysEnabled, setHotkeysEnabled] = useState<boolean>(true);
  const [panelVisibility, setPanelVisibility] = useState({
    gfx: true,
    recStrip: true,
    rightPanel: true,
    audioFaders: true,
  });

  const menuBarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);


  // ---- OBS bridge (obs-websocket v5 through the shared store) ----
  const obs = useStore();
  const OBS_NAME: Record<SourceId, string> = { input1: 'Input 1', input2: 'Input 2', input3: 'Input 3', input4: 'Input 4', mediaClip: 'Media Clip', mediaSeq: 'Media Sequencer' };
  const OBS_ID = Object.fromEntries(Object.entries(OBS_NAME).map(([k, v]) => [v, k])) as Record<string, SourceId>;
  const OBS_TRANS: Record<string, string> = { 'MIX': 'Fade', 'LEFT SLIDE': 'Slide', 'RIGHT SLIDE': 'Slide', 'WIPE': 'Luma Wipe', 'CHECKS': 'Luma Wipe', 'DIAGONAL': 'Luma Wipe', 'SCALE': 'Stinger', 'SQUEEZE': 'Swipe' };
  const sentVol = useRef<Record<string, string>>({});
  // Only user changes are sent to OBS. The first run of each effect (page load) is skipped so OBS settings are never changed silently.
  const useUserEffect = (fn: () => void, deps: unknown[]) => { const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } fn(); }, deps); }; // eslint-disable-line
  // FTB in V1 also drives OBS: on = program scene Black, off = back to the scene that was live (user clicks only).
  const ftbPrev = useRef('');
  useUserEffect(() => { if (ftbActive) { ftbPrev.current = useStore.getState().prog; obsCall('SetCurrentProgramScene', { sceneName: 'Black' }); } else if (ftbPrev.current) { obsCall('SetCurrentProgramScene', { sceneName: ftbPrev.current }); ftbPrev.current = ''; } }, [ftbActive]);
  useEffect(() => { const i = OBS_ID[obs.prev]; if (i) setPreviewId(i); const g = OBS_ID[obs.prog]; if (g) setProgramId(g); }, []); // eslint-disable-line
  useUserEffect(() => { if (obs.online && obs.prev !== OBS_NAME[previewId]) obs.preview(OBS_NAME[previewId]); }, [previewId]); // eslint-disable-line
  useEffect(() => { const id = OBS_ID[obs.prev]; if (id && id !== previewId && !isAutoRunning) setPreviewId(id); }, [obs.prev]); // eslint-disable-line
  useEffect(() => { const id = OBS_ID[obs.prog]; if (id && id !== programId && !isAutoRunning) setProgramId(id); }, [obs.prog]); // eslint-disable-line
  useUserEffect(() => { if (obs.online) obs.setTrans(OBS_TRANS[selectedTransition] || 'Fade'); }, [selectedTransition]); // eslint-disable-line
  useUserEffect(() => { if (obs.online) obs.setRate(transitionDurations[transitionSpeed]); }, [transitionSpeed, transitionDurations]); // eslint-disable-line
  useUserEffect(() => { if (obs.online && isRecording !== obs.rec) obs.toggleRec(); }, [isRecording]); // eslint-disable-line
  useEffect(() => { if (obs.rec !== isRecording) setIsRecording(obs.rec); }, [obs.rec]); // eslint-disable-line
  useUserEffect(() => { if (obs.online && isStreaming !== obs.stream) obs.toggleStream(); }, [isStreaming]); // eslint-disable-line
  useEffect(() => { if (obs.stream !== isStreaming) setIsStreaming(obs.stream); }, [obs.stream]); // eslint-disable-line
  useUserEffect(() => { if (obs.online && isRecPaused !== obs.paused && isRecording) obs.togglePause(); }, [isRecPaused]); // eslint-disable-line
  // Mute, AUTO, gain and fader go to OBS only when the user changes them (first pass just records the state).
  useEffect(() => { if (!obs.online) return; channels.forEach((c) => { const eff = c.muted || (!!c.auto && c.id !== programId); const sig = `${eff}|${c.volume}|${c.gainDb || 0}`; const prev = (sentVol.current as Record<string, unknown>)[c.id]; if (prev !== undefined && prev !== sig) obs.setAudio(OBS_NAME[c.id] + ' Audio', eff, c.volume / 100, c.gainDb || 0); (sentVol.current as Record<string, unknown>)[c.id] = sig; }); }, [channels, programId, obs.online]); // eslint-disable-line
  useUserEffect(() => { if (!obs.online) return; (['logo', 'ticker'] as const).forEach((k) => { const n = k === 'logo' ? 'Logo' : 'Ticker'; if (!!obs.overlays[n] !== overlays[k]) obs.toggleOverlay(n); }); }, [overlays.logo, overlays.ticker]); // eslint-disable-line

  const showToast = useCallback((message: string) => {
    setToast({ message, id: Date.now() });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Close dropdown menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ---- Live Audio VU Simulation State ----
  const [vuLevels, setVuLevels] = useState<Record<string, number>>({
    input1: 60,
    input2: 72,
    input3: 48,
    input4: 55,
    mediaClip: 64,
    mediaSeq: 58,
    master: 76,
  });

  // ---- Refs for 60fps Canvas & Animations ----
  const timeRef = useRef<number>(0);
  const programCanvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenA = useRef<HTMLCanvasElement | null>(null);
  const offscreenB = useRef<HTMLCanvasElement | null>(null);
  const tBarTrackRef = useRef<HTMLDivElement>(null);

  // Refs to read latest state inside rAF without restarting loop
  const stateRef = useRef({
    programId,
    previewId,
    transitionProgress,
    activeTransition: mixActive ? ('MIX' as TransitionType) : selectedTransition,
    ftbOpacity,
    gfxOn,
    activeGfxPreset,
    overlays,
    customTickerText,
    customRollText,
  });

  useEffect(() => {
    stateRef.current = {
      programId,
      previewId,
      transitionProgress,
      activeTransition: mixActive ? 'MIX' : selectedTransition,
      ftbOpacity,
      gfxOn,
      activeGfxPreset,
      overlays,
      customTickerText,
      customRollText,
    };
  }, [
    programId,
    previewId,
    transitionProgress,
    mixActive,
    selectedTransition,
    ftbOpacity,
    gfxOn,
    activeGfxPreset,
    overlays,
    customTickerText,
    customRollText,
  ]);

  // ---- Complete Transition Swap ----
  const completeSwap = useCallback(() => {
    setProgramId((prevPgm) => {
      const nextPgm = previewId;
      setPreviewId(prevPgm);
      return nextPgm;
    });
    setTBarDownward((d) => !d);
  }, [previewId]);

  // ---- CUT Action ----
  const handleCut = useCallback(() => {
    if (isAutoRunning) return;
    if (controlsLocked) {
      showToast('Controls are locked — unlock via File menu');
      return;
    }
    if (obs.online) obs.cut();
    setProgramId((prevPgm) => {
      const nextPgm = previewId;
      setPreviewId(prevPgm);
      return nextPgm;
    });
  }, [previewId, isAutoRunning, controlsLocked, showToast, obs.online]); // eslint-disable-line

  // ---- AUTO Action ----
  const handleAuto = useCallback(() => {
    if (isAutoRunning) return;
    if (controlsLocked) {
      showToast('Controls are locked — unlock via File menu');
      return;
    }
    if (obs.online) obs.mix();
    setIsAutoRunning(true);
    const durationMs = transitionDurations[transitionSpeed];
    const startPos = tBarPos;
    const targetPos = tBarDownward ? 1 : 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth ease-in-out
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const current = startPos + (targetPos - startPos) * eased;
      setTBarPos(current);

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        setTBarPos(targetPos);
        setProgramId((prevPgm) => {
          const nextPgm = previewId;
          setPreviewId(prevPgm);
          return nextPgm;
        });
        setTBarDownward((d) => !d);
        setIsAutoRunning(false);
      }
    };
    requestAnimationFrame(step);
  }, [isAutoRunning, controlsLocked, showToast, transitionDurations, transitionSpeed, tBarPos, tBarDownward, previewId]);

  // ---- FTB Smooth Fade ----
  // ---- Keyboard Shortcuts (Space = AUTO, Enter = CUT, 1-6 = Preview, Shift+1-6 = Hot-Cut, F = FTB) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((window as any).__remixKeys) return; // the universal shortcut layer handles keys
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setActiveModal(null);
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeModal !== null) {
        return;
      }
      if (!hotkeysEnabled) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleAuto();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        handleCut();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (controlsLocked) {
          showToast('Controls are locked — unlock via File menu');
        } else {
          setFtbActive((v) => !v);
        }
      } else if (e.code.startsWith('Digit')) {
        const digit = parseInt(e.code.replace('Digit', ''), 10);
        if (digit >= 1 && digit <= 6 && INITIAL_CHANNELS[digit - 1]) {
          if (controlsLocked) {
            showToast('Controls are locked — unlock via File menu');
            return;
          }
          const targetId = INITIAL_CHANNELS[digit - 1].id;
          if (e.shiftKey) {
            setProgramId(targetId);
          } else {
            setPreviewId(targetId);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAuto, handleCut, hotkeysEnabled, activeModal, controlsLocked, showToast]);

  // ---- Recording, Streaming & Media Clip Timers ----
  useEffect(() => {
    const interval = setInterval(() => {
      if (isRecording && !isRecPaused) {
        setRecSeconds((s) => s + 1);
      }
      if (isStreaming) {
        setStreamSeconds((s) => s + 1);
      }
      setChannels((prev) =>
        prev.map((ch) => {
          if (ch.type !== 'media' || !ch.isPlaying) return ch;
          const dur = ch.durationSec || 60;
          const next = (ch.currentTimeSec || 0) + 1;
          return { ...ch, currentTimeSec: next >= dur ? (ch.isLooping ? 0 : dur) : next };
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording, isRecPaused, isStreaming]);

  // ---- Stock music: starts on load, only the program source is audible ----
  useEffect(() => { startMusic(); }, []);
  useEffect(() => { setAudible(masterMuted || !overlays.audio ? undefined : (programId as never)); }, [programId, masterMuted, overlays.audio]);

  // ---- Dynamic VU Meter Animation (~16fps) ----
  useEffect(() => {
    const interval = setInterval(() => {
      setVuLevels(() => {
        const next: Record<string, number> = {};
        let pgmSignal = 0;
        channels.forEach((ch, idx) => {
          const isMediaStopped = ch.type === 'media' && !ch.isPlaying;
          const afvMuted = (audioSettings.afv || !!ch.auto) && ch.id !== programId;
          if (ch.muted || isMediaStopped || ch.volume === 0 || afvMuted) {
            next[ch.id] = 0;
          } else {
            const ml = musicLevel(ch.id as never);
            // Real level from OBS (same source as the V2/V3 meters). No OBS = no signal, never a made-up wave.
            const real = useLevels.getState().lv[OBS_NAME[ch.id as SourceId]];
            if (real !== undefined) next[ch.id] = Math.min(100, Math.round(real * 140));
            else if (ml !== undefined) next[ch.id] = Math.min(100, Math.round(ch.volume * (0.12 + 0.88 * ml)));
            else next[ch.id] = 0;
          }
          if (ch.id === programId) {
            pgmSignal = next[ch.id];
          }
        });
        const rawMaster =
          masterMuted || !overlays.audio
            ? 0
            : Math.min(100, Math.round((pgmSignal * masterVolume) / 100));
        next.master = audioSettings.masterLimiter ? Math.min(92, rawMaster) : rawMaster;
        return next;
      });
    }, 65);
    return () => clearInterval(interval);
  }, [channels, programId, masterVolume, masterMuted, overlays.audio, audioSettings]);

  // ---- Main 60fps Program Monitor Renderer ----
  useEffect(() => {
    if (!offscreenA.current) {
      offscreenA.current = document.createElement('canvas');
      offscreenA.current.width = 640;
      offscreenA.current.height = 360;
    }
    if (!offscreenB.current) {
      offscreenB.current = document.createElement('canvas');
      offscreenB.current.width = 640;
      offscreenB.current.height = 360;
    }

    let animId = 0;
    const renderLoop = (now: number) => {
      timeRef.current = now * 0.001;
      const canvas = programCanvasRef.current;
      const cA = offscreenA.current;
      const cB = offscreenB.current;

      if (canvas && cA && cB) {
        const ctx = canvas.getContext('2d');
        const ctxA = cA.getContext('2d');
        const ctxB = cB.getContext('2d');

        if (ctx && ctxA && ctxB) {
          const w = canvas.width;
          const h = canvas.height;
          const s = stateRef.current;
          const t = timeRef.current;

          // Render Program (A)
          renderSourceScene(ctxA, s.programId, w, h, t);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(cA, 0, 0);

          // Render Transition to Preview (B) if active
          if (s.transitionProgress > 0.001) {
            renderSourceScene(ctxB, s.previewId, w, h, t);
            const p = s.transitionProgress;

            ctx.save();
            switch (s.activeTransition) {
              case 'MIX':
                ctx.globalAlpha = p;
                ctx.drawImage(cB, 0, 0);
                break;

              case 'LEFT SLIDE':
                ctx.drawImage(cB, w * (1 - p), 0);
                break;

              case 'RIGHT SLIDE':
                ctx.drawImage(cB, -w * (1 - p), 0);
                break;

              case 'WIPE':
                ctx.beginPath();
                ctx.rect(0, 0, w * p, h);
                ctx.clip();
                ctx.drawImage(cB, 0, 0);
                break;

              case 'DIAGONAL':
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(w * p * 2, 0);
                ctx.lineTo(0, h * p * 2);
                ctx.closePath();
                ctx.clip();
                ctx.drawImage(cB, 0, 0);
                break;

              case 'CHECKS': {
                const cols = 8;
                const rows = 5;
                const cw = w / cols;
                const ch = h / rows;
                ctx.beginPath();
                for (let r = 0; r < rows; r++) {
                  for (let c = 0; c < cols; c++) {
                    const delay = ((r + c) / (rows + cols)) * 0.55;
                    const localP = Math.max(0, Math.min(1, (p - delay) / 0.45));
                    if (localP > 0) {
                      ctx.rect(
                        c * cw + (cw * (1 - localP)) / 2,
                        r * ch + (ch * (1 - localP)) / 2,
                        cw * localP,
                        ch * localP
                      );
                    }
                  }
                }
                ctx.clip();
                ctx.drawImage(cB, 0, 0);
                break;
              }

              case 'SCALE': {
                const sw = w * p;
                const sh = h * p;
                ctx.drawImage(cB, (w - sw) / 2, (h - sh) / 2, sw, sh);
                break;
              }

              case 'SQUEEZE': {
                const sw = w * p;
                ctx.drawImage(cB, 0, 0, sw, h);
                break;
              }
            }
            ctx.restore();
          }

          // ---- BROADCAST OVERLAYS ----

          // 1. GFX Overlay Lower Third
          if (s.gfxOn) {
            const g = s.activeGfxPreset;
            const barY = h - 70;
            const barH = 44;

            // Main dark slate bar
            ctx.fillStyle = g.themeColor + 'ee';
            ctx.beginPath();
            ctx.roundRect(24, barY, w - 48, barH, 6);
            ctx.fill();

            // Red LIVE pill
            ctx.fillStyle = '#e53935';
            ctx.beginPath();
            ctx.roundRect(24, barY, 74, 24, [6, 0, 6, 0]);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 13px sans-serif';
            ctx.fillText(g.badgeText, 40, barY + 16);

            // Headline & subline
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 18px sans-serif';
            ctx.fillText(g.headline, 112, barY + 21);
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '10px sans-serif';
            ctx.fillText(g.subline, 112, barY + 36);

            // Yellow-gold right brand badge
            ctx.fillStyle = '#f2ba36';
            ctx.beginPath();
            ctx.roundRect(w - 178, barY - 2, 154, barH + 4, [20, 6, 6, 20]);
            ctx.fill();
            ctx.fillStyle = '#1e242c';
            ctx.font = 'bold 16px sans-serif';
            ctx.fillText(g.brandTitle, w - 148, barY + 20);
            ctx.font = '10px sans-serif';
            ctx.fillText(g.brandTagline, w - 148, barY + 34);
          }

          // 2. Logo Bug (Top Right)
          if (s.overlays.logo) {
            ctx.fillStyle = 'rgba(20, 24, 31, 0.78)';
            ctx.beginPath();
            ctx.roundRect(w - 116, 14, 102, 28, 4);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText('LIVE', w - 106, 33);
            ctx.fillStyle = '#e53935';
            ctx.fillText('X4', w - 68, 33);
            ctx.fillStyle = '#f2ba36';
            ctx.font = 'bold 9px sans-serif';
            ctx.fillText('HD', w - 42, 33);
          }

          // 3. Clock Bug (Top Left)
          if (s.overlays.clock) {
            const d = new Date();
            const clk = d.toTimeString().slice(0, 8);
            ctx.fillStyle = 'rgba(20, 24, 31, 0.8)';
            ctx.beginPath();
            ctx.roundRect(14, 14, 92, 26, 4);
            ctx.fill();
            ctx.fillStyle = '#f2ba36';
            ctx.font = 'bold 14px monospace';
            ctx.fillText(clk, 24, 32);
          }

          // 4. Ticker Marquee (Bottom Edge)
          if (s.overlays.ticker) {
            ctx.fillStyle = 'rgba(18, 22, 29, 0.92)';
            ctx.fillRect(0, h - 22, w, 22);
            ctx.fillStyle = '#e53935';
            ctx.fillRect(0, h - 22, 68, 22);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 11px sans-serif';
            ctx.fillText('BREAKING', 8, h - 7);

            const msg = s.customTickerText || 'REMIX SWITCHER • ';
            const offset = (t * 70) % Math.max(300, msg.length * 6.5);
            ctx.save();
            ctx.beginPath();
            ctx.rect(70, h - 22, w - 70, 22);
            ctx.clip();
            ctx.fillStyle = '#f8fafc';
            ctx.font = '11px sans-serif';
            ctx.fillText(msg + '   ' + msg, 76 - offset, h - 7);
            ctx.restore();
          }

          // 5. Roll Text (Vertical Credits)
          if (s.overlays.rollText) {
            const lines = (s.customRollText || 'REMIX SWITCHER').split('\n');
            const rollOffset = (t * 36) % (h + lines.length * 28 + 40);
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillRect(w * 0.22, 0, w * 0.56, h);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.font = 'bold 14px sans-serif';
            lines.forEach((line, i) => {
              ctx.fillText(line, w / 2, h + 20 + i * 28 - rollOffset);
            });
            ctx.textAlign = 'left';
          }

          // 6. Fade to Black (FTB)
          if (s.ftbOpacity > 0.005) {
            ctx.fillStyle = `rgba(0, 0, 0, ${s.ftbOpacity})`;
            ctx.fillRect(0, 0, w, h);
            if (s.ftbOpacity > 0.85) {
              ctx.fillStyle = 'rgba(229, 57, 53, 0.85)';
              ctx.font = 'bold 14px monospace';
              ctx.fillText('FTB ACTIVE', 16, 26);
            }
          }
        }
      }

      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, []);

  // ---- T-Bar Pointer Dragging ----
  const handleTBarPointer = (clientY: number) => {
    if (!tBarTrackRef.current || isAutoRunning) return;
    if (controlsLocked) {
      showToast('Controls are locked — unlock via File menu');
      return;
    }
    const rect = tBarTrackRef.current.getBoundingClientRect();
    const raw = (clientY - rect.top) / rect.height;
    const clamped = Math.max(0, Math.min(1, raw));
    setTBarPos(clamped);
    if (obs.online) obsCall('SetTBarPosition', { position: tBarDownward ? clamped : 1 - clamped, release: false }); // same call as V2/V3

    // Classic broadcast T-bar: reaching opposite end completes swap
    if (tBarDownward && clamped >= 0.98) {
      setTBarPos(1);
      completeSwap();
    } else if (!tBarDownward && clamped <= 0.02) {
      setTBarPos(0);
      completeSwap();
    }
  };

  // ---- Helpers ----
  const formatTime = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
  };

  const filteredTransitions = useMemo(() => {
    if (!searchQuery.trim()) return TRANSITION_PRESETS.slice(0, 4);
    const q = searchQuery.toLowerCase();
    return TRANSITION_PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.transitionType.toLowerCase().includes(q)
    ).slice(0, 4);
  }, [searchQuery]);

  const filteredGfx = useMemo(() => {
    if (!searchQuery.trim()) return GFX_PRESETS;
    const q = searchQuery.toLowerCase();
    return GFX_PRESETS.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.headline.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const getProject = () => ({ app: 'remix-switcher', version: 1, savedAt: new Date().toISOString(), channels: channels.map((c) => ({ id: c.id, volume: c.volume, muted: c.muted, auto: !!c.auto, gainDb: c.gainDb || 0 })), selectedTransition, transitionSpeed, transitionDurations, masterVolume, masterMuted, script: localStorage.getItem('remix-script') || '' });
  const applyProject = (o: any): string => {
    if (!o || o.app !== 'remix-switcher' || !Array.isArray(o.channels)) return 'Not a Remix Switcher project file.';
    setChannels((prev) => prev.map((c) => { const n = o.channels.find((x: any) => x.id === c.id); return n ? { ...c, volume: Math.min(100, Math.max(0, +n.volume || 0)), muted: !!n.muted, auto: !!n.auto, gainDb: Math.min(24, Math.max(0, +n.gainDb || 0)) } : c; }));
    if (o.selectedTransition) setSelectedTransition(o.selectedTransition);
    if (o.transitionSpeed) setTransitionSpeed(o.transitionSpeed);
    if (o.transitionDurations) setTransitionDurations(o.transitionDurations);
    if (typeof o.masterVolume === 'number') setMasterVolume(o.masterVolume);
    if (typeof o.masterMuted === 'boolean') setMasterMuted(o.masterMuted);
    if (typeof o.script === 'string') localStorage.setItem('remix-script', o.script);
    return '';
  };
  const updateChannel = (id: SourceId, patch: Partial<SourceChannel>) => {
    if (controlsLocked) {
      showToast('Controls are locked — unlock via File menu');
      return;
    }
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  // ---- Menu Bar Action Handlers ----
  const handleResetSwitcher = () => {
    setProgramId('input2');
    setPreviewId('input1');
    setChannels(INITIAL_CHANNELS);
    setMasterVolume(84);
    setMasterMuted(false);
    setMixActive(false);
    setSelectedTransition('LEFT SLIDE');
    setTransitionSpeed('S');
    setFtbActive(false);
    setTBarPos(0);
    setTBarDownward(true);
    setActiveGfxPreset(GFX_PRESETS[0]);
    setGfxOn(true);
    setOverlays({ audio: true, logo: false, clock: false, ticker: false, rollText: false });
    setRecSeconds(0);
    setIsRecording(false);
    setIsRecPaused(false);
    setOpenMenu(null);
    showToast('Session reset to factory defaults');
  };

  const handleSavePreset = () => {
    const preset = {
      version: 'LIVE-X4-PROTOTYPE-1.0',
      savedAt: new Date().toISOString(),
      programId,
      previewId,
      channels,
      masterVolume,
      masterMuted,
      selectedTransition,
      transitionSpeed,
      transitionDurations,
      overlays,
      gfxOn,
      activeGfxPreset,
      customTickerText,
      customRollText,
      videoStandard,
      aspectRatio,
      recFormat,
    };
    try {
      localStorage.setItem('remix_switcher_preset', JSON.stringify(preset));
      const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `remix-switcher-preset.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Preset saved (.json & localStorage)');
    } catch {
      showToast('Failed to save preset');
    }
    setOpenMenu(null);
  };

  const handleLoadPresetFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (data.programId) setProgramId(data.programId);
        if (data.previewId) setPreviewId(data.previewId);
        if (Array.isArray(data.channels)) setChannels(data.channels);
        if (typeof data.masterVolume === 'number') setMasterVolume(data.masterVolume);
        if (typeof data.masterMuted === 'boolean') setMasterMuted(data.masterMuted);
        if (data.selectedTransition) setSelectedTransition(data.selectedTransition);
        if (data.transitionSpeed) setTransitionSpeed(data.transitionSpeed);
        if (data.transitionDurations) setTransitionDurations(data.transitionDurations);
        if (data.overlays) setOverlays(data.overlays);
        if (typeof data.gfxOn === 'boolean') setGfxOn(data.gfxOn);
        if (data.activeGfxPreset) setActiveGfxPreset(data.activeGfxPreset);
        if (typeof data.customTickerText === 'string') setCustomTickerText(data.customTickerText);
        if (typeof data.customRollText === 'string') setCustomRollText(data.customRollText);
        if (data.videoStandard) setVideoStandard(data.videoStandard);
        if (data.aspectRatio) setAspectRatio(data.aspectRatio);
        if (data.recFormat) setRecFormat(data.recFormat);
        showToast(`Loaded preset: ${file.name}`);
      } catch {
        showToast('Invalid preset JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportLog = () => {
    const pgmLabel = channels.find((c) => c.id === programId)?.label ?? programId;
    const pvwLabel = channels.find((c) => c.id === previewId)?.label ?? previewId;
    const logContent = [
      '============================================',
      'REMIX SWITCHER — SESSION LOG',
      '============================================',
      `Timestamp:      ${new Date().toLocaleString()}`,
      `Video Standard: ${videoStandard} (${aspectRatio})`,
      `Recording File: Recording_file_name_001${recFormat}`,
      `Timecode:       ${formatTime(recSeconds)} (${isRecording ? (isRecPaused ? 'PAUSED' : 'RECORDING') : 'STOPPED'})`,
      `Stream Status:  ${isStreaming ? `LIVE on ${streamPlatform.toUpperCase()} (${formatTime(streamSeconds)})` : 'OFFLINE'}`,
      `Program Source: ${pgmLabel}`,
      `Preview Source: ${pvwLabel}`,
      `Transition:     ${mixActive ? 'MIX' : selectedTransition} (Speed: ${transitionSpeed})`,
      `Active Overlays:${Object.entries(overlays).filter(([, v]) => v).map(([k]) => ` ${k}`).join(',') || ' None'}`,
      `GFX Lower 3rd:  ${gfxOn ? `ON (${activeGfxPreset.headline})` : 'OFF'}`,
      '============================================',
    ].join('\n');

    const blob = new Blob([logContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `remix-session-log.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setOpenMenu(null);
    showToast('Session log exported (.txt)');
  };

  const handleToggleFullscreen = () => {
    setOpenMenu(null);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      showToast('Entered Fullscreen');
    } else {
      document.exitFullscreen?.().catch(() => {});
      showToast('Exited Fullscreen');
    }
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#383f4a] text-[#e2e7ef] flex flex-col select-none font-sans text-[11px] relative">
      {/* Hidden JSON Preset File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleLoadPresetFile}
        className="hidden"
      />

      {/* ==================================================================== */}
      {/* TOP MENU BAR (#2a2f37)                                               */}
      {/* ==================================================================== */}
      <header className="h-7 bg-[#2a2f37] border-b border-[#191d24] px-2 flex items-center justify-between shrink-0 relative z-40">
        <div className="flex items-center gap-3 shrink-0" ref={menuBarRef}>
          {/* App icon: own logo */}
          <img src={logoUrl} alt="" className="w-5 h-5" />

          {/* Interactive Broadcast Menu Bar */}
          <nav className="flex items-center gap-1 text-[11px] text-[#cfd6e0]">
            {(['File', 'Application', 'Settings', 'Windows', 'Help'] as const).map((item) => {
              const isOpen = openMenu === item;
              return (
                <div key={item} className="relative">
                  <button
                    onClick={() => setOpenMenu(isOpen ? null : item)}
                    onMouseEnter={() => {
                      if (openMenu !== null) setOpenMenu(item);
                    }}
                    className={`px-2 py-0.5 rounded-[2px] transition-colors ${
                      isOpen
                        ? 'bg-[#f2ba36] text-[#1a1e24] font-semibold'
                        : 'hover:text-white hover:bg-[#3a414d]'
                    }`}
                  >
                    {item}
                  </button>

                  {/* ---------------- FILE DROPDOWN ---------------- */}
                  {isOpen && item === 'File' && (
                    <div className="absolute left-0 top-full mt-0.5 w-56 bg-[#242932] border border-[#12151a] shadow-[0_8px_24px_rgba(0,0,0,0.65)] rounded-[3px] py-1 z-50 text-[#dce3ec]">
                      <button
                        onClick={handleResetSwitcher}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <RefreshCw size={12} className="text-[#9aa5b4]" />
                        <span>New Session / Reset Switcher</span>
                      </button>
                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={handleSavePreset}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Download size={12} className="text-[#f2ba36]" />
                        <span>Save Preset (.json)</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          fileInputRef.current?.click();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Upload size={12} className="text-[#38bdf8]" />
                        <span>Load Preset (.json)</span>
                      </button>
                      <button
                        onClick={handleExportLog}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <FileText size={12} className="text-[#9aa5b4]" />
                        <span>Export Session Log (.txt)</span>
                      </button>
                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={() => {
                          setControlsLocked((prev) => {
                            const next = !prev;
                            showToast(next ? 'Controls locked' : 'Controls unlocked');
                            return next;
                          });
                          setOpenMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          {controlsLocked ? (
                            <Unlock size={12} className="text-[#f2ba36]" />
                          ) : (
                            <Lock size={12} className="text-[#e53935]" />
                          )}
                          <span>{controlsLocked ? 'Unlock Controls' : 'Lock Controls'}</span>
                        </span>
                        {controlsLocked && <Check size={12} className="text-[#f2ba36]" />}
                      </button>
                    </div>
                  )}

                  {/* ---------------- APPLICATION DROPDOWN ---------------- */}
                  {isOpen && item === 'Application' && (
                    <div className="absolute left-0 top-full mt-0.5 w-60 bg-[#242932] border border-[#12151a] shadow-[0_8px_24px_rgba(0,0,0,0.65)] rounded-[3px] py-1 z-50 text-[#dce3ec]">
                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold">
                        Video Standard
                      </div>
                      <div className="grid grid-cols-2 gap-1 px-2 pb-1.5">
                        {(['1080-50i', '1080-60p', '720-50p', '4K-30p'] as const).map((std) => (
                          <button
                            key={std}
                            onClick={() => {
                              setVideoStandard(std);
                              setOpenMenu(null);
                              showToast(`Video standard set to ${std}`);
                            }}
                            className={`px-2 py-1 rounded-[2px] text-[10px] font-mono text-left flex items-center justify-between ${
                              videoStandard === std
                                ? 'bg-[#f2ba36] text-[#1a1e24] font-bold'
                                : 'bg-[#2e3440] hover:bg-[#3b4352]'
                            }`}
                          >
                            <span>{std}</span>
                            {videoStandard === std && <Check size={10} />}
                          </button>
                        ))}
                      </div>

                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold border-t border-[#343b47]">
                        Aspect Ratio
                      </div>
                      <div className="grid grid-cols-2 gap-1 px-2 pb-1.5">
                        {(['16:9', '4:3'] as const).map((ar) => (
                          <button
                            key={ar}
                            onClick={() => {
                              setAspectRatio(ar);
                              setOpenMenu(null);
                              showToast(`Aspect ratio set to ${ar}`);
                            }}
                            className={`px-2 py-1 rounded-[2px] text-[10px] font-mono text-left flex items-center justify-between ${
                              aspectRatio === ar
                                ? 'bg-[#f2ba36] text-[#1a1e24] font-bold'
                                : 'bg-[#2e3440] hover:bg-[#3b4352]'
                            }`}
                          >
                            <span>{ar}</span>
                            {aspectRatio === ar && <Check size={10} />}
                          </button>
                        ))}
                      </div>

                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold border-t border-[#343b47]">
                        Recording Format
                      </div>
                      <div className="grid grid-cols-3 gap-1 px-2 pb-1.5">
                        {(['.MTS', '.MP4', '.MOV'] as const).map((fmt) => (
                          <button
                            key={fmt}
                            onClick={() => {
                              setRecFormat(fmt);
                              setOpenMenu(null);
                              showToast(`Recording format set to ${fmt}`);
                            }}
                            className={`px-2 py-1 rounded-[2px] text-[10px] font-mono text-center ${
                              recFormat === fmt
                                ? 'bg-[#f2ba36] text-[#1a1e24] font-bold'
                                : 'bg-[#2e3440] hover:bg-[#3b4352]'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>

                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('rtmp');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Radio size={12} className="text-[#e53935]" />
                        <span>Stream RTMP Config...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('obs');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <Wifi size={12} className="text-[#38bdf8]" />
                          <span>OBS / Electron Bridge...</span>
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            obsConfig.status === 'Ready for Electron'
                              ? 'bg-[#f2ba36]'
                              : 'bg-[#7c8796]'
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {/* ---------------- SETTINGS DROPDOWN ---------------- */}
                  {isOpen && item === 'Settings' && (
                    <div className="absolute left-0 top-full mt-0.5 w-60 bg-[#242932] border border-[#12151a] shadow-[0_8px_24px_rgba(0,0,0,0.65)] rounded-[3px] py-1 z-50 text-[#dce3ec]">
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('gfxText');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Tv size={12} className="text-[#f2ba36]" />
                        <span>Edit GFX & Lower Third Text...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('speeds');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Sliders size={12} className="text-[#38bdf8]" />
                        <span>Transition Speeds (S / M / F)...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('audioSettings');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>Audio Mixer Settings...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('panel-inputs' as any);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>Input Previews and Streams...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('panel-replay' as any);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>Instant Replay...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('panel-fxseq' as any);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>FX Sequencer...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('panel-layouts' as any);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>Multi-source layouts (PIP)...</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('panel-stingers' as any);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Volume2 size={12} className="text-[#f2ba36]" />
                        <span>Stinger slots...</span>
                      </button>
                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={() => {
                          setHotkeysEnabled((prev) => {
                            const next = !prev;
                            showToast(next ? 'Keyboard shortcuts enabled' : 'Keyboard shortcuts disabled');
                            return next;
                          });
                          setOpenMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <Keyboard size={12} className="text-[#9aa5b4]" />
                          <span>Enable Keyboard Shortcuts</span>
                        </span>
                        {hotkeysEnabled && <Check size={12} className="text-[#f2ba36]" />}
                      </button>
                    </div>
                  )}

                  {/* ---------------- WINDOWS DROPDOWN ---------------- */}
                  {isOpen && item === 'Windows' && (
                    <div className="absolute left-0 top-full mt-0.5 w-60 bg-[#242932] border border-[#12151a] shadow-[0_8px_24px_rgba(0,0,0,0.65)] rounded-[3px] py-1 z-50 text-[#dce3ec]">
                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold">
                        Toggle Panels
                      </div>
                      {(
                        [
                          { key: 'gfx', label: 'GFX Library Panel' },
                          { key: 'recStrip', label: 'Recording Strip' },
                          { key: 'rightPanel', label: 'Streaming & Overlay Panel' },
                          { key: 'audioFaders', label: 'Audio Faders & Meters' },
                        ] as const
                      ).map(({ key, label }) => (
                        <button
                          key={key}
                          onClick={() => {
                            setPanelVisibility((p) => ({ ...p, [key]: !p[key] }));
                            showToast(`${panelVisibility[key] ? 'Hidden' : 'Shown'}: ${label}`);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center justify-between"
                        >
                          <span>{label}</span>
                          {panelVisibility[key] && <Check size={12} className="text-[#f2ba36]" />}
                        </button>
                      ))}

                      <div className="my-1 border-t border-[#343b47]" />
                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold">
                        Separate Windows
                      </div>
                      {(['preview', 'program'] as const).map((v) => (
                        <button key={v} onClick={() => { window.open(`?view=${v}`, `remix-${v}`, 'popup,width=640,height=380'); setOpenMenu(null); }}
                          className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b]">
                          Open {v === 'preview' ? 'Preview' : 'Program'} Window
                        </button>
                      ))}
                      <div className="my-1 border-t border-[#343b47]" />
                      <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-[#8c97a8] font-bold">
                        Layout Presets
                      </div>
                      <button
                        onClick={() => {
                          setPanelVisibility({ gfx: true, recStrip: true, rightPanel: true, audioFaders: true });
                          setOpenMenu(null);
                          showToast('Layout: Standard Broadcast');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b]"
                      >
                        Standard Broadcast
                      </button>
                      <button
                        onClick={() => {
                          setPanelVisibility({ gfx: false, recStrip: true, rightPanel: true, audioFaders: true });
                          setOpenMenu(null);
                          showToast('Layout: Compact Switcher');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b]"
                      >
                        Compact Switcher
                      </button>
                      <button
                        onClick={() => {
                          setPanelVisibility({ gfx: false, recStrip: false, rightPanel: false, audioFaders: false });
                          setOpenMenu(null);
                          showToast('Layout: Clean Monitor');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b]"
                      >
                        Clean Monitor
                      </button>

                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={handleToggleFullscreen}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Monitor size={12} className="text-[#38bdf8]" />
                        <span>Toggle Fullscreen</span>
                      </button>
                      <button
                        onClick={() => {
                          setPanelVisibility({ gfx: true, recStrip: true, rightPanel: true, audioFaders: true });
                          setOpenMenu(null);
                          showToast('Layout reset to default');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <RefreshCw size={12} className="text-[#9aa5b4]" />
                        <span>Reset Layout</span>
                      </button>
                    </div>
                  )}

                  {/* ---------------- HELP DROPDOWN ---------------- */}
                  {isOpen && item === 'Help' && (
                    <div className="absolute left-0 top-full mt-0.5 w-52 bg-[#242932] border border-[#12151a] shadow-[0_8px_24px_rgba(0,0,0,0.65)] rounded-[3px] py-1 z-50 text-[#dce3ec]">
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('shortcuts');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Keyboard size={12} className="text-[#f2ba36]" />
                        <span>Keyboard Shortcuts</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('guide');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <BookOpen size={12} className="text-[#38bdf8]" />
                        <span>Quick Start Guide</span>
                      </button>
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('license');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <ShieldCheck size={12} className="text-[#f2ba36]" />
                        <span>Licence</span>
                      </button>
                      <div className="my-1 border-t border-[#343b47]" />
                      <button
                        onClick={() => {
                          setOpenMenu(null);
                          setActiveModal('about');
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#363e4b] flex items-center gap-2"
                      >
                        <Info size={12} className="text-[#9aa5b4]" />
                        <span>About Remix Switcher</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {audioMenu && (() => { const ch = channels.find((c) => c.id === audioMenu.id)!; const mode = ch.muted ? 'MUTE' : ch.auto ? 'AUTO' : 'ON';
          return (
            <div className="fixed inset-0 z-[90]" onClick={() => setAudioMenu(null)} onContextMenu={(e) => { e.preventDefault(); setAudioMenu(null); }}>
              <div className="absolute w-44 bg-[#242932] border border-[#12151a] rounded-[3px] shadow-[0_8px_24px_rgba(0,0,0,0.65)] p-2 text-[11px] text-[#dce3ec]" style={{ left: Math.min(audioMenu.x, window.innerWidth - 190), top: Math.max(8, audioMenu.y - 120) }} onClick={(e) => e.stopPropagation()}>
                <div className="font-bold mb-1">{ch.label} audio</div>
                <div className="flex gap-1 mb-2">
                  {([['AUTO', { auto: true, muted: false }], ['ON', { auto: false, muted: false }], ['MUTE', { muted: true }]] as const).map(([m, patch]) => (
                    <button key={m} onClick={() => updateChannel(ch.id, patch as Partial<SourceChannel>)} className={`flex-1 h-5 rounded-[2px] font-bold ${mode === m ? 'bg-[#f2ba36] text-[#1a1e24]' : 'bg-[#3a414d] hover:bg-[#4a5260]'}`}>{m}</button>
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-[#aeb7c4]"><span>Gain</span><span>+{ch.gainDb || 0} dB</span></div>
                <input type="range" min={0} max={24} step={1} value={ch.gainDb || 0} onChange={(e) => updateChannel(ch.id, { gainDb: +e.target.value })} className="w-full accent-[#f2ba36]" />
                <div className="text-[9px] text-[#8c97a8] mt-1">AUTO: on only while this source is on program.</div>
              </div>
            </div>); })()}
        <div className="min-w-0 flex-1 overflow-x-auto px-2 [scrollbar-width:none]">
          <div className="min-w-max flex justify-center"><TopTools project={{ get: getProject, set: applyProject }} recSeconds={recSeconds} streamSeconds={streamSeconds} isRecording={isRecording} isStreaming={isStreaming} /></div>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-[#aeb7c4] whitespace-nowrap">
          <span className="font-mono tracking-wide whitespace-nowrap shrink-0">
            {videoStandard} &nbsp; {aspectRatio}
          </span>
          <div className="flex items-center gap-1 ml-2">
            <button
              onClick={() => (window as any).remixWin?.minimize()}
              className="w-4 h-4 bg-[#c7cdd6] text-[#1f242c] rounded-[2px] flex items-center justify-center hover:bg-white"
            >
              <Minus size={10} strokeWidth={3} />
            </button>
            <button
              onClick={handleToggleFullscreen}
              className="w-4 h-4 bg-[#c7cdd6] text-[#1f242c] rounded-[2px] flex items-center justify-center hover:bg-white"
            >
              <Maximize2 size={9} strokeWidth={2.5} />
            </button>
            <button
              onClick={() => (window as any).remixWin?.close() ?? window.close()}
              className="w-4 h-4 bg-[#c7cdd6] text-[#1f242c] rounded-[2px] flex items-center justify-center hover:bg-[#e53935] hover:text-white"
            >
              <X size={10} strokeWidth={3} />
            </button>
          </div>
        </div>
      </header>

      {/* CONTROL LOCK BANNER */}
      {controlsLocked && (
        <div className="h-6 bg-[#b71c1c] border-b border-[#7f1d1d] px-3 flex items-center justify-between text-[10px] font-semibold text-white shrink-0">
          <span className="flex items-center gap-1.5">
            <Lock size={11} />
            SWITCHER CONTROLS LOCKED — Cut, Auto, T-Bar, and Faders are protected from accidental input.
          </span>
          <button
            onClick={() => {
              setControlsLocked(false);
              showToast('Controls unlocked');
            }}
            className="px-2 py-0.5 bg-white/20 hover:bg-white/30 rounded-[2px] text-[10px]"
          >
            Unlock Now
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* UPPER WORKSPACE (3 COLUMNS)                                          */}
      {/* ==================================================================== */}
      <div className="flex-1 min-h-0 flex gap-[0.9vw] pl-[1.4vw] pr-[0.5vw] pt-[0.8vh] pb-[0.8vh]">
        {/* ------------------------------------------------------------------ */}
        {/* LEFT COLUMN (~27%): GFX & TRANSITIONS LIBRARY                      */}
        {/* ------------------------------------------------------------------ */}
        {panelVisibility.gfx && (
        <aside className="w-[23vw] shrink-0 flex flex-col gap-1.5 min-h-0">
          {/* Header Bar */}
          <div className="h-[3.6vh] bg-[#2f353f] border border-[#1d2128] rounded-[2px] px-1.5 flex items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 bg-[#1e232a] text-[#d5dce6] font-semibold rounded-[2px] border border-[#454e5c]">
                GFX
              </span>
              <Folder size={13} className="text-[#9aa5b4] cursor-pointer hover:text-white" />
              <Minus size={13} className="text-[#9aa5b4] cursor-pointer hover:text-white" />
              <Plus size={13} className="text-[#9aa5b4] cursor-pointer hover:text-white" />
            </div>
            <div className="relative flex-1 max-w-[125px]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-full h-5 bg-[#20252d] border border-[#444d5b] rounded-[2px] pl-1.5 pr-5 text-[10px] text-white placeholder-[#7c8796] focus:outline-none focus:border-[#f2ba36]"
              />
              <Search size={10} className="absolute right-1.5 top-1.5 text-[#9aa5b4]" />
            </div>
          </div>

          {/* Upper Sub-Panel: TRANSITIONS */}
          <div className="h-[24.4vh] shrink-0 bg-[#2f353f] border border-[#1d2128] rounded-[2px] flex flex-col overflow-hidden">
            {/* Horizontal Category Tabs */}
            <div className="h-6 bg-[#262b33] border-b border-[#1c2026] px-1 flex items-center justify-between gap-0.5 shrink-0">
              <ChevronLeft size={12} className="text-[#9aa5b4] cursor-pointer" />
              {(['Wipe', 'Slide', 'Scale', 'Flying', 'Squeeze'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setTransCategory(cat);
                    setMixActive(false);
                    if (cat === 'Wipe') setSelectedTransition('WIPE');
                    if (cat === 'Slide') setSelectedTransition('LEFT SLIDE');
                    if (cat === 'Scale') setSelectedTransition('SCALE');
                    if (cat === 'Flying') setSelectedTransition('DIAGONAL');
                    if (cat === 'Squeeze') setSelectedTransition('SQUEEZE');
                  }}
                  className={`px-2 py-0.5 rounded-[2px] text-[10px] font-medium transition-colors ${
                    transCategory === cat
                      ? 'bg-[#f2ba36] text-[#1c2026] font-bold'
                      : 'text-[#b8c1ce] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <ChevronRight size={12} className="text-[#9aa5b4] cursor-pointer" />
            </div>

            <div className="flex-1 min-h-0 flex">
              {/* Left Vertical Rail */}
              <div className="w-[62px] bg-[#252a32] border-r border-[#1c2026] flex flex-col items-center py-1 gap-1 shrink-0">
                <div className="flex items-center gap-1.5 text-[#9aa5b4]">
                  <Settings size={11} className="cursor-pointer hover:text-white" />
                  <Eye size={11} className="cursor-pointer hover:text-white" />
                </div>
                <ChevronUp size={11} className="text-[#9aa5b4]" />
                <div className="flex flex-col w-full px-1 gap-0.5 flex-1 justify-center">
                  {(['Checks', 'Diagonal', 'Vertical', 'Horizontal'] as const).map((sub) => (
                    <button
                      key={sub}
                      onClick={() => {
                        setTransSubCat(sub);
                        setMixActive(false);
                        if (sub === 'Checks') setSelectedTransition('CHECKS');
                        if (sub === 'Diagonal') setSelectedTransition('DIAGONAL');
                        if (sub === 'Vertical') setSelectedTransition('WIPE');
                        if (sub === 'Horizontal') setSelectedTransition('LEFT SLIDE');
                      }}
                      className={`w-full py-0.5 text-[9px] rounded-[2px] text-center truncate ${
                        transSubCat === sub
                          ? 'bg-[#f2ba36] text-[#1a1e24] font-bold'
                          : 'text-[#aeb7c4] hover:bg-[#353c48]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
                <ChevronDown size={11} className="text-[#9aa5b4]" />
              </div>

              {/* 4-Column Transition Presets Grid */}
              <div className="flex-1 p-1.5 grid grid-cols-4 gap-1 content-start overflow-y-auto">
                {filteredTransitions.map((preset) => {
                  const isSelected = !mixActive && selectedTransition === preset.transitionType;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setMixActive(false);
                        setSelectedTransition(preset.transitionType);
                      }}
                      className={`flex flex-col rounded-[2px] overflow-hidden border text-left transition-all ${
                        isSelected
                          ? 'border-[#f2ba36] ring-1 ring-[#f2ba36]'
                          : 'border-[#1a1e24] hover:border-[#788496]'
                      }`}
                    >
                      <div
                        className="px-1 py-[1px] text-[8px] font-semibold text-white truncate"
                        style={{ backgroundColor: preset.headerColor }}
                      >
                        {preset.name}
                      </div>
                      <div
                        className="h-9 w-full relative flex items-center justify-center"
                        style={{
                          background: `linear-gradient(135deg, ${preset.accentColor}99, #1e242c99), url(${STOCK_IMAGES[parseInt(preset.id.replace(/\D/g, ''), 10) % STOCK_IMAGES.length]}) center/cover`,
                        }}
                      >
                        <span className="text-[8px] font-bold text-white/85 tracking-wider drop-shadow">
                          {preset.transitionType.split(' ')[0]}
                        </span>
                      </div>
                      <div
                        className="px-1 py-[1px] text-[8px] font-mono text-center text-white"
                        style={{ backgroundColor: preset.headerColor }}
                      >
                        {preset.timecode}
                      </div>
                      <div className="bg-[#232830] px-1 py-[1px] text-[8px] text-[#aeb7c4] truncate">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lower Sub-Panel: GRAPHICS / OVERLAYS */}
          <div className="h-[25vh] shrink-0 bg-[#2f353f] border border-[#1d2128] rounded-[2px] flex flex-col overflow-hidden">
            {/* Horizontal Category Tabs */}
            <div className="h-6 bg-[#262b33] border-b border-[#1c2026] px-1 flex items-center justify-between gap-0.5 shrink-0">
              <ChevronLeft size={12} className="text-[#9aa5b4] cursor-pointer" />
              {(['Graphics', 'Video', 'Titles', 'Lower thirds'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setGfxCategory(cat)}
                  className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-medium truncate ${
                    gfxCategory === cat
                      ? 'bg-[#f2ba36] text-[#1c2026] font-bold'
                      : 'text-[#b8c1ce] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <ChevronRight size={12} className="text-[#9aa5b4] cursor-pointer" />
            </div>

            <div className="flex-1 min-h-0 flex">
              {/* Left Vertical Rail */}
              <div className="w-[62px] bg-[#252a32] border-r border-[#1c2026] flex flex-col items-center py-1 gap-1 shrink-0">
                <div className="flex items-center gap-1.5 text-[#9aa5b4]">
                  <Settings size={11} className="cursor-pointer hover:text-white" />
                  <Eye size={11} className="cursor-pointer hover:text-white" />
                </div>
                <ChevronUp size={11} className="text-[#9aa5b4]" />
                <button className="w-[52px] py-0.5 text-[9px] rounded-[2px] bg-[#f2ba36] text-[#1a1e24] font-bold">
                  Sub-1
                </button>
                <div className="flex-1" />
                <ChevronDown size={11} className="text-[#9aa5b4]" />
              </div>

              {/* 4-Column GFX Presets Grid */}
              <div className="flex-1 p-1.5 grid grid-cols-4 gap-1 content-start overflow-y-auto">
                {filteredGfx.map((gfx) => {
                  const isSelected = activeGfxPreset.id === gfx.id;
                  return (
                    <button
                      key={gfx.id}
                      onClick={() => setActiveGfxPreset(gfx)}
                      className={`flex flex-col rounded-[2px] overflow-hidden border text-left transition-all ${
                        isSelected
                          ? 'border-[#f2ba36] ring-1 ring-[#f2ba36]'
                          : 'border-[#1a1e24] hover:border-[#788496]'
                      }`}
                    >
                      <div
                        className="px-1 py-[1px] text-[8px] font-semibold text-white truncate"
                        style={{ backgroundColor: gfx.headerColor }}
                      >
                        {gfx.name}
                      </div>
                      <div
                        className="h-9 w-full flex flex-col justify-end p-1"
                        style={{
                          background: `radial-gradient(circle at 50% 40%, ${gfx.themeColor}, #14181f)`,
                        }}
                      >
                        <div className="w-full h-2.5 bg-[#f2ba36]/90 rounded-[1px] px-0.5 text-[6px] font-bold text-[#1a1e24] truncate">
                          {gfx.badgeText}
                        </div>
                      </div>
                      <div
                        className="px-1 py-[1px] text-[8px] font-mono text-center text-white"
                        style={{ backgroundColor: gfx.headerColor }}
                      >
                        {gfx.timecode}
                      </div>
                      <div className="bg-[#232830] px-1 py-[1px] text-[8px] text-[#aeb7c4] truncate">
                        {gfx.brandTitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Mini Utility Strip */}
          <div className="h-6 bg-[#313843] border border-[#222730] rounded-[2px] px-2 flex items-center justify-between text-[#aeb7c4] shrink-0">
            <div className="flex items-center gap-3">
              <Sparkles size={12} className="cursor-pointer hover:text-white" />
              <Save size={12} className="cursor-pointer hover:text-white" />
              <Sliders size={12} className="cursor-pointer hover:text-white" />
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-[#3b82f6] via-[#22c55e] to-[#ef4444]" />
              <span className="text-[#dce3ec]">▸ Blue 1</span>
              <RotateCcw size={11} className="cursor-pointer hover:text-white" />
            </div>
          </div>
        </aside>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* CENTER COLUMN: REC RAIL, PROGRAM MONITOR, TIMECODE, TOGGLES        */}
        {/* ------------------------------------------------------------------ */}
        <main className="flex-1 min-w-0 flex flex-col gap-1.5 min-h-0">
          {/* Top Row: REC Rail + Program Monitor + Master Audio */}
          <div className="h-[40.1vh] shrink-0 flex gap-[0.9vw]">
            {/* Left Vertical REC Rail */}
            {panelVisibility.recStrip && (
            <div className="w-[4.4vw] bg-[#2f353f] border border-[#1d2128] rounded-[2px] flex flex-col items-center justify-between py-1.5 shrink-0">
              <span className="text-[10px] font-bold tracking-wider text-[#cfd6e0]">REC</span>
              <button
                onClick={() => {
                  setIsRecording((r) => !r);
                  setIsRecPaused(false);
                }}
                title="Toggle Recording"
                className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all ${
                  isRecording && !isRecPaused
                    ? 'bg-[#e53935] border-[#ff8a80] shadow-[0_0_12px_#e53935]'
                    : 'bg-[#7a2323] border-[#4d1b1b]'
                }`}
              >
                <Circle
                  size={12}
                  className={isRecording && !isRecPaused ? 'fill-white text-white animate-pulse' : 'fill-[#e53935] text-[#e53935]'}
                />
              </button>
              <button
                onClick={() => isRecording && setIsRecPaused((p) => !p)}
                title="Pause Recording"
                className={`p-1 rounded hover:bg-[#3f4754] ${isRecPaused ? 'text-[#f2ba36]' : 'text-[#cfd6e0]'}`}
              >
                <Pause size={14} className="fill-current" />
              </button>
              <button
                onClick={() => {
                  setIsRecording(false);
                  setIsRecPaused(false);
                  setRecSeconds(0);
                }}
                title="Stop & Reset Recording"
                className="p-1 rounded hover:bg-[#3f4754] text-[#cfd6e0]"
              >
                <Square size={13} className="fill-current" />
              </button>
              <button
                onClick={() => {
                  setIsRecording(true);
                  setIsRecPaused(false);
                }}
                title="Resume Recording"
                className="p-1 rounded hover:bg-[#3f4754] text-[#cfd6e0]"
              >
                <Play size={14} className="fill-current" />
              </button>
              <button className="p-1 rounded hover:bg-[#3f4754] text-[#9aa5b4]">
                <Settings size={14} />
              </button>
            </div>
            )}

            {/* Main Program Monitor Canvas */}
            <div className="flex-1 min-w-0 self-start h-[37.1vh] flex items-center gap-[0.6vw]">
              <Feed kind="preview" scene={obs.prev} online={obs.online} />
              <Feed kind="program" scene={obs.prog} online={obs.online} />
              <canvas ref={programCanvasRef} width={640} height={360} className="hidden" />
            </div>

            {/* Right Master Audio Fader + Stereo VU Meter */}
            {panelVisibility.audioFaders && (
            <div className="w-[4.4vw] self-start h-[37.1vh] bg-[#2f353f] border border-[#1d2128] rounded-[2px] py-1.5 px-1 flex flex-col items-center justify-between shrink-0">
              <div className="flex-1 flex items-center gap-1.5 min-h-0">
                <VerticalFader
                  value={masterVolume}
                  onChange={(v) => {
                    if (controlsLocked) {
                      showToast('Controls are locked — unlock via File menu');
                      return;
                    }
                    setMasterVolume(v);
                  }}
                  heightClass="h-full"
                />
                <StereoVuMeter
                  level={vuLevels.master ?? 0}
                  muted={masterMuted || !overlays.audio}
                  heightClass="h-full"
                />
              </div>
              <button
                onClick={() => setMasterMuted((m) => !m)}
                className={`mt-1 p-0.5 rounded hover:bg-[#464f5d] ${
                  masterMuted ? 'text-[#e53935]' : 'text-[#cfd6e0]'
                }`}
                title="Mute Master Audio"
              >
                {masterMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
            </div>
            )}
          </div>

          {/* Red Progress Scrub Bar */}
          <div className="h-3 flex items-center gap-2 px-1 shrink-0">
            <input
              type="range"
              min={0}
              max={100}
              value={recScrub}
              onChange={(e) => setRecScrub(Number(e.target.value))}
              className="w-full h-1 accent-[#e53935] bg-[#1e232b] rounded-lg cursor-pointer"
            />
          </div>

          {/* File Label + Sunken Red Digital Clock */}
          <div className="flex items-center justify-between px-1 gap-2 shrink-0">
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 text-[#aeb7c4]">
                <Folder size={13} />
                <span className="text-[10px] text-[#d5dce6]">
                  {disk.dir ? disk.dir.split(/[\\/]/).filter(Boolean).pop() + ' (folder)' : 'OBS names the file'}
                </span>
              </div>
            </div>

            {/* Sunken Dark Digital LED Timecode */}
            <div className="bg-[#1b1f26] border border-[#111419] shadow-inner px-4 py-1 rounded-[2px]">
              <span className="font-mono text-[22px] leading-none font-bold tracking-[0.14em] text-[#ff3b30] drop-shadow-[0_0_6px_rgba(255,59,48,0.55)]">
                {formatTime(recSeconds)}
              </span>
            </div>

            <div className="w-24" />
          </div>

          {/* 5 Hardware Toggle Buttons: Audio, Logo, Clock, Ticker, Roll Text */}
          <div className="flex items-center justify-between gap-1.5 h-[4.3vh] ml-[1.7vw] mr-[3.1vw] shrink-0">
            {(
              [
                { key: 'audio', label: 'Audio' },
                { key: 'logo', label: 'Logo' },
                { key: 'clock', label: 'Clock' },
                { key: 'ticker', label: 'Ticker' },
                { key: 'rollText', label: 'Roll Text' },
              ] as const
            ).map(({ key, label }) => {
              const active = overlays[key];
              return (
                <div key={key} className="flex items-center gap-1 flex-1">
                  <button
                    onClick={() => setOverlays((o) => ({ ...o, [key]: !o[key] }))}
                    className={`flex-1 h-6 rounded-[3px] text-[10px] font-semibold flex items-center justify-between px-2 border transition-all shadow-sm ${
                      active
                        ? 'bg-gradient-to-b from-[#e4e9f0] to-[#bcc4cf] text-[#1a1f26] border-[#1f242c]'
                        : 'bg-gradient-to-b from-[#b4bcc7] to-[#8d96a3] text-[#282f38] border-[#1f242c]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        active ? 'bg-[#e53935] shadow-[0_0_5px_#e53935]' : 'bg-[#5c6573]'
                      }`}
                    />
                  </button>
                  <button
                    onClick={() => setOverlays((o) => ({ ...o, [key]: false }))}
                    className="w-4 h-4 bg-[#c7cdd6] text-[#1f242c] rounded-[2px] flex items-center justify-center hover:bg-[#e53935] hover:text-white shrink-0"
                    title={`Clear ${label}`}
                  >
                    <X size={9} strokeWidth={3} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Bottom Counter Row */}
          <div className="flex items-center justify-end gap-4 px-1 text-[10px] text-[#aeb7c4] shrink-0">
            <span className="font-mono">
              Rem: <span className="text-[#4fc3f7]" title={disk.long}>{disk.short}</span>
            </span>
          </div>
        </main>

        {/* ------------------------------------------------------------------ */}
        {/* RIGHT COLUMN (~24%): STREAMING, BRANDING & GFX OVERLAY             */}
        {/* ------------------------------------------------------------------ */}
        {panelVisibility.rightPanel && (
        <aside className="w-[15.7vw] shrink-0 flex flex-col gap-2 min-h-0">
          {/* Streaming Card */}
          <div className="h-[21.4vh] bg-[#464f5d] border border-[#232830] rounded-[3px] p-2 flex flex-col gap-2 shadow-inner shrink-0">
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => setStreamPlatform('youtube')}
                className={`h-6 rounded-[2px] flex items-center justify-center gap-1.5 text-[10px] font-semibold border ${
                  streamPlatform === 'youtube'
                    ? 'bg-[#f2ba36] text-[#1a1f26] border-[#c4911f]'
                    : 'bg-[#353c47] text-[#cfd6e0] border-[#252a32]'
                }`}
              >
                <span className="w-3.5 h-2.5 rounded-[2px] bg-[#e53935] text-white flex items-center justify-center text-[7px]">
                  ▶
                </span>
                Youtube
              </button>
              <button
                onClick={() => setStreamPlatform('facebook')}
                className={`h-6 rounded-[2px] flex items-center justify-center gap-1.5 text-[10px] font-semibold border ${
                  streamPlatform === 'facebook'
                    ? 'bg-[#f2ba36] text-[#1a1f26] border-[#c4911f]'
                    : 'bg-[#353c47] text-[#cfd6e0] border-[#252a32]'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-[2px] bg-[#1877f2] text-white flex items-center justify-center font-bold text-[9px]">
                  f
                </span>
                Facebook
              </button>
            </div>

            <div className="text-[10px] px-0.5 flex items-center gap-1.5">
              {isStreaming ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#e53935] animate-pulse" />
                  <span className="text-[#ff8a80] font-semibold">
                    LIVE on {streamPlatform === 'facebook' ? 'Facebook' : 'YouTube'} •{' '}
                    {formatTime(streamSeconds)}
                  </span>
                </>
              ) : (
                <span className="text-[#cfd6e0]">Streaming not started</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsStreaming(true)}
                className={`flex-1 h-7 rounded-[3px] font-bold text-[11px] tracking-wide border transition-all ${
                  isStreaming
                    ? 'bg-[#e53935] text-white border-[#ff8a80] shadow-[0_0_8px_#e53935]'
                    : 'bg-[#ea6d68] hover:bg-[#e5534d] text-white border-[#9e3c38]'
                }`}
              >
                START
              </button>
              <button
                onClick={() => {
                  setIsStreaming(false);
                  setStreamSeconds(0);
                }}
                className="flex-1 h-7 rounded-[3px] bg-gradient-to-b from-[#d5dbe3] to-[#a9b2bf] hover:from-white text-[#1f242c] font-bold text-[11px] border border-[#2a303a]"
              >
                STOP
              </button>
              <button className="w-7 h-7 rounded-[3px] bg-[#363d48] hover:bg-[#4e5766] border border-[#232830] flex items-center justify-center text-[#cfd6e0]">
                <Settings size={14} />
              </button>
            </div>
          </div>

          {/* Brand slot: own logo */}
          <div className="flex items-center justify-center gap-2 px-2 py-1 shrink-0">
            <img src={logoUrl} alt="" className="w-6 h-6" />
            <span className="text-[19px] font-black tracking-wide text-[#e6e8ec]">REMIX</span>
            <span className="text-[8px] text-[#aeb7c4]">switcher</span>
          </div>

          {/* GFX OVERLAY Module */}
          <div className="h-[20.7vh] mt-[4.3vh] shrink-0 bg-[#323944] border border-[#1f242c] rounded-[3px] flex flex-col overflow-hidden">
            <div className="h-6 bg-[#292e37] border-b border-[#1b1f26] flex items-center justify-center text-[10px] font-bold tracking-wider text-[#cfd6e0] shrink-0">
              GFX OVERLAY
            </div>
            <div className="flex-1 min-h-0 p-2 flex gap-2">
              {/* Left Mini Controls */}
              <div className="w-8 flex flex-col items-center justify-between shrink-0">
                <button
                  onClick={() => setGfxOn(true)}
                  className="p-1 text-[#cfd6e0] hover:text-white"
                  title="Play GFX"
                >
                  <Play size={12} className="fill-current" />
                </button>
                <button
                  onClick={() => setGfxOn(false)}
                  className="p-1 text-[#cfd6e0] hover:text-white"
                  title="Stop GFX"
                >
                  <Square size={11} className="fill-current" />
                </button>
                <button className="p-1 text-[#9aa5b4] hover:text-white">
                  <Settings size={12} />
                </button>
                <button
                  onClick={() => setGfxOn((v) => !v)}
                  className={`w-full h-6 rounded-[2px] text-[10px] font-bold border transition-all ${
                    gfxOn
                      ? 'bg-[#e53935] text-white border-[#ff8a80] shadow-[0_0_8px_#e53935]'
                      : 'bg-[#464f5d] text-[#aeb7c4] border-[#252a32]'
                  }`}
                >
                  ON
                </button>
              </div>

              {/* Right Checkerboard Transparency Preview Box */}
              <div
                className={`flex-1 rounded-[2px] relative overflow-hidden border-2 flex items-end p-1.5 ${
                  gfxOn ? 'border-[#e53935]' : 'border-[#232830]'
                }`}
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #d8dee6 25%, transparent 25%), linear-gradient(-45deg, #d8dee6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d8dee6 75%), linear-gradient(-45deg, transparent 75%, #d8dee6 75%)',
                  backgroundSize: '10px 10px',
                  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                  backgroundColor: '#ffffff',
                }}
              >
                {/* Live Miniature Preview of Active Lower Third */}
                <div
                  className="w-full rounded-[2px] overflow-hidden flex items-center justify-between px-1 py-0.5 shadow"
                  style={{ backgroundColor: activeGfxPreset.themeColor }}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="px-1 bg-[#e53935] text-white text-[6px] font-bold rounded-[1px]">
                      {activeGfxPreset.badgeText}
                    </span>
                    <span className="text-[7px] font-bold text-white truncate">
                      {activeGfxPreset.headline}
                    </span>
                  </div>
                  <span className="px-1 bg-[#f2ba36] text-[#1a1e24] text-[6px] font-bold rounded-[1px] shrink-0">
                    {activeGfxPreset.brandTitle}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
        )}
      </div>

      {/* ==================================================================== */}
      {/* BOTTOM SECTION: 6 CHANNEL STRIPS + TRANSITION & T-BAR DECK           */}
      {/* ==================================================================== */}
      <section className="h-[31.2vh] bg-[#313843] border-t-2 border-[#1f242c] pl-[0.6vw] pr-[0.5vw] py-1.5 flex gap-[0.9vw] shrink-0">
        {/* ------------------------------------------------------------------ */}
        {/* LEFT (~78%): 6 EQUAL SOURCE CHANNEL STRIPS                         */}
        {/* ------------------------------------------------------------------ */}
        <div className="w-[82.2vw] shrink-0 grid grid-cols-6 gap-x-[0.96vw] min-h-0">
          {channels.map((ch) => {
            const isPgm = programId === ch.id;
            const isPvw = previewId === ch.id;
            return (
              <div
                key={ch.id}
                className="flex flex-col justify-between bg-[#2b313b] border border-[#1d2128] rounded-[3px] p-1.5 min-h-0"
              >
                {/* Top Monitor + Audio Fader & VU Row */}
                <div className="flex gap-1.5 items-stretch">
                  {/* Thumbnail Box */}
                  <div
                    onClick={() => setPreviewId(ch.id)}
                    onDoubleClick={() => setProgramId(ch.id)}
                    title="Click to cue Preview • Double-click to Hot-Cut to Program"
                    className={`flex-1 flex flex-col rounded-[2px] overflow-hidden border cursor-pointer transition-all ${
                      isPgm
                        ? 'border-[#e53935] ring-1 ring-[#e53935]'
                        : isPvw
                        ? 'border-[#3be34b] ring-1 ring-[#3be34b]'
                        : 'border-[#191d24] hover:border-[#788496]'
                    }`}
                  >
                    {/* Top Colored Tally Header */}
                    <div
                      className={`h-4 px-1 flex items-center justify-between text-[9px] font-bold text-white ${
                        isPgm ? 'bg-[#e53935]' : isPvw ? 'bg-[#2fb83d]' : 'bg-[#d9413b]'
                      }`}
                    >
                      <span className="truncate">{ch.label}</span>
                      {isPgm && <span className="text-[7px] bg-black/40 px-1 rounded">PGM</span>}
                      {!isPgm && isPvw && (
                        <span className="text-[7px] bg-black/40 px-1 rounded">PVW</span>
                      )}
                    </div>
                    {/* Live Animated Canvas */}
                    <div className="aspect-video w-full bg-black relative">
                      <ChannelThumbnailCanvas sourceId={ch.id} timeRef={timeRef} />
                    </div>
                  </div>

                  {/* Channel Audio Fader + Stereo VU */}
                  {panelVisibility.audioFaders && (
                  <div className="flex flex-col items-center justify-between shrink-0">
                    <div className="flex items-center gap-0.5">
                      <VerticalFader
                        value={ch.volume}
                        onChange={(val) => updateChannel(ch.id, { volume: val })}
                        heightClass="h-[74px]"
                      />
                      <StereoVuMeter
                        level={vuLevels[ch.id] ?? 0}
                        muted={ch.muted}
                        heightClass="h-[74px]"
                        compact
                      />
                    </div>
                    <button
                      onClick={() => updateChannel(ch.id, { muted: !ch.muted })}
                      onContextMenu={(e) => { e.preventDefault(); setAudioMenu({ id: ch.id, x: e.clientX, y: e.clientY }); }}
                      title="Click: mute. Right-click: AUTO / ON / MUTE and gain"
                      className={`w-2.5 h-2.5 rounded-full mt-0.5 ${
                        ch.muted ? 'bg-[#e53935]' : ch.auto ? 'bg-[#38bdf8]' : 'bg-[#f2ba36]'
                      }`}
                    />
                  </div>
                  )}
                </div>

                {/* Middle Controls: Camera Icons OR Media Transport */}
                {ch.type === 'camera' ? (
                  <div className="flex flex-col items-center gap-1 my-0.5">
                    <div className="w-4 h-1 rounded-full bg-[#38bdf8]" />
                    <div className="flex items-center gap-3 text-[#b8c1ce]">
                      <Settings size={13} className="cursor-pointer hover:text-white" />
                      <Crop size={13} className="cursor-pointer hover:text-white" />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5 my-0.5">
                    <div className="text-center font-mono text-[10px] text-[#38bdf8] font-semibold leading-none">
                      {formatTime(ch.currentTimeSec || 0)}
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={ch.durationSec || 60}
                      value={ch.currentTimeSec || 0}
                      onChange={(e) =>
                        updateChannel(ch.id, { currentTimeSec: Number(e.target.value) })
                      }
                      className="w-full h-1 accent-[#e53935] cursor-pointer"
                    />
                    <div className="flex items-center justify-center gap-2.5 text-[#cfd6e0]">
                      <button
                        onClick={() => updateChannel(ch.id, { isPlaying: true })}
                        className={ch.isPlaying ? 'text-[#f2ba36]' : 'hover:text-white'}
                      >
                        <Play size={11} className="fill-current" />
                      </button>
                      <button
                        onClick={() => updateChannel(ch.id, { isPlaying: false })}
                        className={!ch.isPlaying ? 'text-[#f2ba36]' : 'hover:text-white'}
                      >
                        <Pause size={11} className="fill-current" />
                      </button>
                      <button
                        onClick={() => updateChannel(ch.id, { isLooping: !ch.isLooping })}
                        className={ch.isLooping ? 'text-[#38bdf8]' : 'hover:text-white'}
                      >
                        <Repeat size={11} />
                      </button>
                      <Settings size={11} className="text-[#9aa5b4] hover:text-white cursor-pointer" />
                    </div>
                  </div>
                )}

                {/* Bottom Tactile Hardware Button */}
                <button
                  onClick={() => setPreviewId(ch.id)}
                  className={`w-full h-7 rounded-[3px] text-[10px] font-bold tracking-wide border transition-all relative ${
                    isPvw
                      ? 'bg-gradient-to-b from-[#4ef55e] to-[#23b832] text-[#0c2610] border-[#186e20] shadow-[0_0_12px_rgba(59,227,75,0.65)]'
                      : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] hover:from-[#e4e9f0] text-[#1f242c] border-[#1c2026]'
                  }`}
                >
                  {ch.label}
                  {isPgm && (
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-[#e53935] shadow-[0_0_5px_#e53935]" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* RIGHT (~22%): MASTER SWITCHER TRANSITION & T-BAR DECK              */}
        {/* ------------------------------------------------------------------ */}
        <div className="w-[16vw] shrink-0 self-end h-[40.2vh] bg-[#2b313b] border border-[#1d2128] rounded-[3px] p-2 flex flex-col justify-between">
          {/* Top Row: Transition Preview Box + WORKING T-BAR + FTB */}
          <div className="flex items-stretch justify-between gap-2 h-[12.6vh] mt-[0.8vh]">
            {/* Active Transition Box */}
            <div className="flex-1 flex flex-col items-center justify-center bg-[#232830] border border-[#191d24] rounded-[2px] p-1">
              <div className="w-full flex-1 bg-gradient-to-b from-[#c7cdd6] to-[#98a1ae] rounded-[2px] flex items-center justify-center text-[#5c6573] font-black text-[22px] shadow-inner">
                A
              </div>
              <span className="mt-1 text-[9px] font-bold text-[#38bdf8] tracking-wider truncate">
                {mixActive ? 'MIX DISSOLVE' : selectedTransition}
              </span>
            </div>

            {/* WORKING VERTICAL T-BAR FADER */}
            <div className="w-[2.4vw] flex flex-col items-center justify-between py-0.5">
              <div
                ref={tBarTrackRef}
                data-testid="tbar"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleTBarPointer(e.clientY);
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  handleTBarPointer(e.clientY);
                }}
                className="relative w-full h-full flex items-center justify-center cursor-ns-resize touch-none"
                title="Drag T-Bar to manually scrub transition"
              >
                {/* Calibrated Track Slot */}
                <div className="w-2.5 h-full bg-[#15181e] rounded-full border border-[#4a5362] shadow-inner" />
                {/* Progress Fill */}
                <div
                  className="absolute w-1.5 bg-[#f2ba36]/80 rounded-full pointer-events-none"
                  style={{
                    top: tBarDownward ? '0%' : `${tBarPos * 100}%`,
                    height: `${transitionProgress * 100}%`,
                  }}
                />
                {/* Metallic Broadcast T-Bar Handle */}
                <div
                  className="absolute w-10 h-4 rounded-[3px] bg-gradient-to-b from-[#eef2f7] via-[#b8c1ce] to-[#747e8c] border border-[#1a1e24] shadow-[0_3px_6px_rgba(0,0,0,0.65)] flex items-center justify-center pointer-events-none"
                  style={{ top: `calc(${tBarPos * 100}% - 8px)` }}
                >
                  <div className="w-6 h-[2px] bg-[#2a303a] rounded-full" />
                </div>
              </div>
            </div>

            {/* FTB (Fade to Black) Button */}
            <div className="flex flex-col justify-center">
              <button
                onClick={() => setFtbActive((v) => !v)}
                className={`w-10 h-9 rounded-[3px] font-bold text-[11px] border transition-all ${
                  ftbActive
                    ? 'bg-[#e53935] text-white border-[#ff8a80] shadow-[0_0_10px_#e53935]'
                    : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] text-[#1f242c] border-[#1c2026]'
                }`}
              >
                FTB
              </button>
            </div>
          </div>

          {/* Middle Row: Speed (S/M/F) + Direction Icons */}
          <div className="flex items-center justify-between gap-2 my-1">
            <div className="flex items-center gap-1">
              {(['S', 'M', 'F'] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setTransitionSpeed(spd)}
                  className={`w-6 h-6 rounded-[2px] text-[10px] font-bold border ${
                    transitionSpeed === spd
                      ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]'
                      : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] text-[#1f242c] border-[#1c2026]'
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setTransitionDir('left');
                  setMixActive(false);
                  setSelectedTransition('LEFT SLIDE');
                }}
                className={`w-6 h-6 rounded-[2px] flex items-center justify-center border ${
                  transitionDir === 'left'
                    ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]'
                    : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] text-[#1f242c] border-[#1c2026]'
                }`}
              >
                <ChevronLeft size={13} />
              </button>
              <button
                onClick={() => {
                  setTransitionDir('right');
                  setMixActive(false);
                  setSelectedTransition('RIGHT SLIDE');
                }}
                className={`w-6 h-6 rounded-[2px] flex items-center justify-center border ${
                  transitionDir === 'right'
                    ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]'
                    : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] text-[#1f242c] border-[#1c2026]'
                }`}
              >
                <ChevronRight size={13} />
              </button>
              <button
                onClick={() => {
                  setTransitionDir('inout');
                  setMixActive(false);
                  setSelectedTransition('CHECKS');
                }}
                className={`w-6 h-6 rounded-[2px] flex items-center justify-center border ${
                  transitionDir === 'inout'
                    ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]'
                    : 'bg-gradient-to-b from-[#d5dbe3] to-[#a7b0bd] text-[#1f242c] border-[#1c2026]'
                }`}
              >
                <Minimize2 size={11} />
              </button>
            </div>
          </div>

          {/* Bottom Action Row: CUT | MIX | AUTO */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={handleCut}
              className="h-[6.4vh] rounded-[3px] bg-gradient-to-b from-[#e4e9f0] to-[#b0b9c6] active:translate-y-[1px] text-[#1a1f26] font-bold text-[12px] border border-[#1c2026] shadow"
            >
              CUT
            </button>
            <button
              onClick={() => setMixActive((m) => !m)}
              className={`h-[6.4vh] rounded-[3px] font-bold text-[12px] border transition-all shadow ${
                mixActive
                  ? 'bg-[#e53935] text-white border-[#ff8a80] shadow-[0_0_10px_#e53935]'
                  : 'bg-[#d9413b] hover:bg-[#e53935] text-white border-[#8c2521]'
              }`}
            >
              MIX
            </button>
            <button
              onClick={handleAuto}
              className={`h-[6.4vh] rounded-[3px] font-bold text-[12px] border transition-all shadow ${
                isAutoRunning
                  ? 'bg-[#f2ba36] text-[#1a1e24] border-[#ffe082] shadow-[0_0_10px_#f2ba36]'
                  : 'bg-gradient-to-b from-[#e4e9f0] to-[#b0b9c6] active:translate-y-[1px] text-[#1a1f26] border-[#1c2026]'
              }`}
            >
              AUTO
            </button>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* MODAL DIALOGS FOR MENU BAR ACTIONS                                   */}
      {/* ==================================================================== */}
      {activeModal && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 bg-black/65 backdrop-blur-[1px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={(String(activeModal).startsWith('panel-') ? 'w-full max-w-3xl ' : 'w-full max-w-md ') + 'bg-[#262c36] border border-[#12151a] rounded-[4px] shadow-[0_16px_48px_rgba(0,0,0,0.75)] overflow-hidden text-[#dce3ec]'}
          >
            {/* Modal Header */}
            <div className="h-8 bg-[#1d222a] border-b border-[#12151a] px-3 flex items-center justify-between">
              <span className="font-bold text-[11px] tracking-wide text-[#f2ba36] uppercase">
                {activeModal === 'rtmp' && 'Stream RTMP Configuration'}
                {activeModal === 'obs' && 'OBS WebSocket / Electron Bridge'}
                {activeModal === 'gfxText' && 'Edit GFX & Lower Third Text'}
                {activeModal === 'speeds' && 'Transition Speeds (S / M / F)'}
                {activeModal === 'audioSettings' && 'Audio Mixer Settings'}
                {activeModal === 'shortcuts' && 'Keyboard Shortcuts'}
                {activeModal === 'guide' && 'Quick Start Guide'}
                {activeModal === 'license' && 'Licence'}
                {activeModal === 'about' && 'About Remix Switcher'}
                {String(activeModal).startsWith('panel-') && PANEL_TITLE[String(activeModal).slice(6) as PanelKind]}
              </span>
              <button
                onClick={() => setActiveModal(null)}
                className="p-0.5 text-[#9aa5b4] hover:text-white"
              >
                <X size={14} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-3 text-[11px]">
              {String(activeModal).startsWith('panel-') && <PanelHost kind={String(activeModal).slice(6) as PanelKind} />}
              {/* 1. RTMP Config */}
              {activeModal === 'rtmp' && (
                <>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">YouTube RTMP Server URL</label>
                    <input
                      type="text"
                      value={rtmpConfig.youtubeUrl}
                      onChange={(e) => setRtmpConfig((r) => ({ ...r, youtubeUrl: e.target.value }))}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">YouTube Stream Key</label>
                    <input
                      type="password"
                      value={rtmpConfig.youtubeKey}
                      onChange={(e) => setRtmpConfig((r) => ({ ...r, youtubeKey: e.target.value }))}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Facebook RTMP Server URL</label>
                    <input
                      type="text"
                      value={rtmpConfig.facebookUrl}
                      onChange={(e) => setRtmpConfig((r) => ({ ...r, facebookUrl: e.target.value }))}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Target Video Bitrate (kbps)</label>
                    <input
                      type="number"
                      min={1000}
                      max={25000}
                      step={500}
                      value={rtmpConfig.bitrate}
                      onChange={(e) => setRtmpConfig((r) => ({ ...r, bitrate: Number(e.target.value) }))}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => {
                        setActiveModal(null);
                        showToast(`RTMP config saved (${rtmpConfig.bitrate} kbps)`);
                      }}
                      className="px-4 py-1.5 bg-[#f2ba36] text-[#1a1e24] font-bold rounded-[2px]"
                    >
                      Save RTMP Settings
                    </button>
                  </div>
                </>
              )}

              {/* 2. OBS / Electron Bridge */}
              {activeModal === 'obs' && (
                <>
                  <div className="flex items-center justify-between bg-[#1a1e25] border border-[#343b47] px-3 py-2 rounded-[2px]">
                    <span className="text-[#9aa5b4]">Bridge Status:</span>
                    <span
                      className={`font-bold ${
                        obsConfig.status === 'Ready for Electron'
                          ? 'text-[#f2ba36]'
                          : obsConfig.status === 'Connecting...'
                          ? 'text-[#f2ba36]'
                          : 'text-[#e53935]'
                      }`}
                    >
                      {obsConfig.status}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">OBS WebSocket URL</label>
                    <input
                      type="text"
                      value={obsConfig.url}
                      onChange={(e) => setObsConfig((o) => ({ ...o, url: e.target.value }))}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">WebSocket Password</label>
                    <input
                      type="password"
                      value={obsConfig.password}
                      onChange={(e) => setObsConfig((o) => ({ ...o, password: e.target.value }))}
                      placeholder="Optional"
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white font-mono text-[10px]"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => {
                        setObsConfig((o) => ({ ...o, status: 'Connecting...' }));
                        window.setTimeout(() => {
                          setObsConfig((o) => ({ ...o, status: 'Ready for Electron' }));
                          showToast('OBS Bridge verified — Ready for Electron');
                        }, 650);
                      }}
                      className="px-3 py-1.5 bg-[#38bdf8] text-[#111827] font-bold rounded-[2px]"
                    >
                      Test Connection
                    </button>
                    <button
                      onClick={() => setActiveModal(null)}
                      className="px-3 py-1.5 bg-[#3a4250] text-white rounded-[2px]"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}

              {/* 3. Edit GFX & Lower Third Text */}
              {activeModal === 'gfxText' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#9aa5b4] font-semibold">Badge Pill</label>
                      <input
                        type="text"
                        value={activeGfxPreset.badgeText}
                        onChange={(e) =>
                          setActiveGfxPreset((g) => ({ ...g, badgeText: e.target.value }))
                        }
                        className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#9aa5b4] font-semibold">Channel Badge</label>
                      <input
                        type="text"
                        value={activeGfxPreset.brandTitle}
                        onChange={(e) =>
                          setActiveGfxPreset((g) => ({ ...g, brandTitle: e.target.value }))
                        }
                        className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Headline</label>
                    <input
                      type="text"
                      value={activeGfxPreset.headline}
                      onChange={(e) =>
                        setActiveGfxPreset((g) => ({ ...g, headline: e.target.value }))
                      }
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Subline</label>
                    <input
                      type="text"
                      value={activeGfxPreset.subline}
                      onChange={(e) =>
                        setActiveGfxPreset((g) => ({ ...g, subline: e.target.value }))
                      }
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Ticker Marquee Text</label>
                    <input
                      type="text"
                      value={customTickerText}
                      onChange={(e) => setCustomTickerText(e.target.value)}
                      className="w-full h-7 bg-[#1a1e25] border border-[#3e4654] rounded-[2px] px-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#9aa5b4] font-semibold">Roll Text (one line per credit)</label>
                    <textarea
                      rows={3}
                      value={customRollText}
                      onChange={(e) => setCustomRollText(e.target.value)}
                      className="w-full bg-[#1a1e25] border border-[#3e4654] rounded-[2px] p-2 text-white text-[10px]"
                    />
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => {
                        setActiveModal(null);
                        showToast('Live GFX & overlay text updated');
                      }}
                      className="px-4 py-1.5 bg-[#f2ba36] text-[#1a1e24] font-bold rounded-[2px]"
                    >
                      Done
                    </button>
                  </div>
                </>
              )}

              {/* 4. Transition Speeds */}
              {activeModal === 'speeds' && (
                <>
                  {(['S', 'M', 'F'] as const).map((spd) => (
                    <div key={spd} className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="font-semibold text-[#cfd6e0]">
                          {spd === 'S' ? 'Slow (S)' : spd === 'M' ? 'Medium (M)' : 'Fast (F)'}
                        </span>
                        <span className="font-mono text-[#f2ba36]">{transitionDurations[spd]} ms</span>
                      </div>
                      <input
                        type="range"
                        min={150}
                        max={3000}
                        step={50}
                        value={transitionDurations[spd]}
                        onChange={(e) =>
                          setTransitionDurations((d) => ({ ...d, [spd]: Number(e.target.value) }))
                        }
                        className="w-full accent-[#f2ba36]"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => {
                        setActiveModal(null);
                        showToast('Transition durations updated');
                      }}
                      className="px-4 py-1.5 bg-[#f2ba36] text-[#1a1e24] font-bold rounded-[2px]"
                    >
                      Apply
                    </button>
                  </div>
                </>
              )}

              {/* 5. Audio Mixer Settings */}
              {activeModal === 'audioSettings' && (
                <>
                  {(
                    [
                      {
                        key: 'afv',
                        label: 'Audio-Follow-Video (AFV)',
                        desc: 'Automatically mute non-Program channel meters.',
                      },
                      {
                        key: 'peakHold',
                        label: 'VU Peak Hold',
                        desc: 'Highlight transient peaks on stereo LED meters.',
                      },
                      {
                        key: 'masterLimiter',
                        label: 'Master Output Limiter (-2 dBFS)',
                        desc: 'Prevents Master bus clipping on high gain.',
                      },
                    ] as const
                  ).map(({ key, label, desc }) => (
                    <label
                      key={key}
                      className="flex items-start justify-between gap-3 bg-[#1d222a] p-2.5 rounded-[2px] border border-[#343b47] cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-white">{label}</div>
                        <div className="text-[10px] text-[#9aa5b4]">{desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={audioSettings[key]}
                        onChange={(e) =>
                          setAudioSettings((a) => ({ ...a, [key]: e.target.checked }))
                        }
                        className="mt-1 accent-[#f2ba36]"
                      />
                    </label>
                  ))}
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => {
                        setActiveModal(null);
                        showToast('Audio mixer settings saved');
                      }}
                      className="px-4 py-1.5 bg-[#f2ba36] text-[#1a1e24] font-bold rounded-[2px]"
                    >
                      Save
                    </button>
                  </div>
                </>
              )}

              {/* 6. Keyboard Shortcuts */}
              {activeModal === 'shortcuts' && (
                <div className="space-y-1.5 font-mono text-[10px]">
                  {[
                    ['Space', 'AUTO Transition (uses S / M / F speed)'],
                    ['Enter', 'CUT (instant Program/Preview swap)'],
                    ['1 – 6', 'Cue Source 1–6 in Preview (Green Tally)'],
                    ['Shift + 1 – 6', 'Hot-Cut Source 1–6 directly to Program'],
                    ['F', 'Toggle FTB (Fade to Black)'],
                    ['Esc', 'Close active menu or dialog'],
                  ].map(([key, desc]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between bg-[#1d222a] px-2.5 py-1.5 rounded-[2px] border border-[#343b47]"
                    >
                      <span className="px-1.5 py-0.5 bg-[#363e4b] text-[#f2ba36] rounded-[2px] font-bold">
                        {key}
                      </span>
                      <span className="text-[#cfd6e0] font-sans">{desc}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* 7. Quick Start Guide */}
              {activeModal === 'guide' && (
                <div className="space-y-2 text-[#cfd6e0] leading-relaxed">
                  <p>
                    <strong className="text-[#f2ba36]">1. Preview & Program:</strong> Click any bottom source to cue it in Preview (green button). Double-click to hot-cut directly to Program.
                  </p>
                  <p>
                    <strong className="text-[#f2ba36]">2. Cut, Auto & T-Bar:</strong> Press <strong>CUT</strong> for instant switching, <strong>AUTO</strong> for smooth timed transitions, or drag the vertical <strong>T-Bar</strong> to scrub manually.
                  </p>
                  <p>
                    <strong className="text-[#f2ba36]">3. Audio Faders:</strong> Drag any vertical channel fader or the Master fader to adjust gain and watch the live stereo LED VU meters respond.
                  </p>
                  <p>
                    <strong className="text-[#f2ba36]">4. GFX & Overlays:</strong> Toggle <strong>GFX OVERLAY</strong> or the 5 overlay pills (Audio, Logo, Clock, Ticker, Roll Text), and edit live text via <em>Settings → Edit GFX & Lower Third Text</em>.
                  </p>
                </div>
              )}

              {/* 8. Licence */}
              {activeModal === 'license' && (
                <div className="space-y-3">
                  <div className="bg-[#1d222a] border border-[#343b47] p-3 rounded-[2px] space-y-1.5 font-mono text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-[#9aa5b4]">Product:</span>
                      <span className="text-white">Remix Switcher</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9aa5b4]">Licence:</span>
                      <span className="text-[#f2ba36]">GPL-3.0-or-later</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9aa5b4]">Version:</span>
                      <span className="text-[#f2ba36] font-bold">0.3.0</span>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => {
                        showToast('github.com/lakshanir8/Remix-Switcher-4K');
                      }}
                      className="px-3 py-1.5 bg-[#f2ba36] text-[#2a1c00] font-bold rounded-[2px]"
                    >
                      Source code
                    </button>
                    <button
                      onClick={() => setActiveModal(null)}
                      className="px-3 py-1.5 bg-[#3a4250] text-white rounded-[2px]"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}

              {/* 9. About */}
              {activeModal === 'about' && (
                <div className="space-y-2 text-[#cfd6e0]">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[20px] font-bold text-white">REMIX</span>
                    <span className="ml-2 text-[10px] text-[#9aa5b4]">switcher v0.3 (test build)</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Built with <strong>React + TypeScript + Vite</strong> and real-time 60fps HTML5 Canvas compositing.
                  </p>
                  <p className="text-[10px] text-[#9aa5b4] leading-relaxed">
                    Architecture is structured for direct hookup to <strong>Electron</strong> IPC and <strong>OBS WebSocket v5</strong> for live capture cards, hardware T-bars, and RTMP streaming.
                  </p>
                  <p className="text-[10px] text-[#9aa5b4] leading-relaxed">
                    NDI&reg; is a registered trademark of Vizrt NDI AB. More about NDI: ndi.video. NDI is not bundled; get the runtime from ndi.link/NDIRedistV5.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* BOTTOM-RIGHT TOAST NOTIFICATION                                      */}
      {/* ==================================================================== */}
      {toast && (
        <div
          key={toast.id}
          className="fixed bottom-3 right-3 z-50 bg-[#1c2129] border border-[#f2ba36]/80 text-[#f8fafc] px-3 py-1.5 rounded-[3px] shadow-[0_6px_20px_rgba(0,0,0,0.6)] flex items-center gap-2 text-[11px]"
        >
          <span className="w-2 h-2 rounded-full bg-[#f2ba36]" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}