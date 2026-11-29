export type WeaponType = 'SCORCH' | 'VAPORIZE' | 'LASER';

export interface DetectedObject {
  id: string;
  label: string;
  box_2d: [number, number, number, number];
  estimated_value_usd: number;
  roast: string;
  destroyed?: boolean;
  destroyedBy?: WeaponType;
  destroyedAt?: number;
}

export interface Particle {
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  size: number;
  grow?: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  life?: number;
  maxLife?: number;
  kind: 'fire' | 'fire_plume' | 'ember' | 'smoke' | 'spark' | 'pixel' | 'laser_wisp';
  rotation?: number;
  vRot?: number;
}

export interface ActiveEffect {
  id: string;
  weapon: WeaponType;
  startTime: number;
  duration: number;
  tapX: number;
  tapY: number;
  rect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  damageCommitted: boolean;
}
