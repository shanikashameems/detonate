import { DetectedObject } from '../types';

export interface DemoScenePayload {
  dataUrl: string;
  objects: DetectedObject[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function createDemoScene(): DemoScenePayload {
  const W = 1600;
  const H = 1066;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#EFEAE0');
  bgGrad.addColorStop(0.55, '#E7E1D5');
  bgGrad.addColorStop(1, '#DDD6C7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.04;
  for (let i = 0; i < 4200; i++) {
    const gx = Math.random() * W;
    const gy = Math.random() * H;
    ctx.fillStyle = i % 2 === 0 ? '#0B0B0C' : '#FFFFFF';
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();

  const matX = 110;
  const matY = 85;
  const matW = 1380;
  const matH = 896;

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.09)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#F6F3EC';
  drawRoundedRect(ctx, matX, matY, matW, matH, 28);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#DDD7CA';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, matX, matY, matW, matH, 28);
  ctx.stroke();

  // 1. WORK LAPTOP (xmin 150, xmax 525, ymin 160, ymax 665) -> x:240..840, y:171..709
  ctx.save();
  const lx = 264;
  const ly = 186;
  const lw = 552;
  const lh = 505;

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.22)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 22;
  const bodyGrad = ctx.createLinearGradient(lx, ly, lx + lw, ly + lh);
  bodyGrad.addColorStop(0, '#E2E4E8');
  bodyGrad.addColorStop(0.5, '#CFD3D9');
  bodyGrad.addColorStop(1, '#B8BDC6');
  ctx.fillStyle = bodyGrad;
  drawRoundedRect(ctx, lx, ly + 178, lw, 326, 20);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#A4AAB4';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, lx, ly + 178, lw, 326, 20);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.16)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#18191C';
  drawRoundedRect(ctx, lx + 12, ly, lw - 24, 198, 16);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#FAF9F6';
  drawRoundedRect(ctx, lx + 26, ly + 14, lw - 52, 170, 8);
  ctx.fill();

  ctx.fillStyle = '#0B0B0C';
  ctx.fillRect(lx + 42, ly + 30, 140, 12);
  ctx.fillStyle = '#FF4500';
  ctx.fillRect(lx + 410, ly + 28, 86, 16);
  ctx.fillStyle = '#E4DFD5';
  for (let row = 0; row < 4; row++) {
    ctx.fillRect(lx + 42, ly + 60 + row * 28, lw - 84, 14);
  }
  ctx.fillStyle = '#0066FF';
  ctx.fillRect(lx + 42, ly + 60, 112, 14);
  ctx.fillRect(lx + 42, ly + 116, 175, 14);

  ctx.fillStyle = '#1B1C20';
  drawRoundedRect(ctx, lx + 34, ly + 216, lw - 68, 152, 10);
  ctx.fill();

  ctx.fillStyle = '#2B2D33';
  const keyCols = 12;
  const keyRows = 5;
  const kPad = 8;
  const kbX = lx + 46;
  const kbY = ly + 226;
  const kbW = lw - 92;
  const kbH = 132;
  const cellW = (kbW - kPad * (keyCols - 1)) / keyCols;
  const cellH = (kbH - kPad * (keyRows - 1)) / keyRows;

  for (let r = 0; r < keyRows; r++) {
    for (let c = 0; c < keyCols; c++) {
      if (r === 4 && c >= 4 && c <= 7) {
        if (c === 4) {
          drawRoundedRect(ctx, kbX + c * (cellW + kPad), kbY + r * (cellH + kPad), cellW * 4 + kPad * 3, cellH, 4);
          ctx.fill();
        }
        continue;
      }
      drawRoundedRect(ctx, kbX + c * (cellW + kPad), kbY + r * (cellH + kPad), cellW, cellH, 4);
      ctx.fill();
    }
  }

  const tpGrad = ctx.createLinearGradient(lx + 170, ly + 382, lx + 170, ly + 486);
  tpGrad.addColorStop(0, '#C6CBD2');
  tpGrad.addColorStop(1, '#BAC0C8');
  ctx.fillStyle = tpGrad;
  drawRoundedRect(ctx, lx + 166, ly + 382, lw - 332, 104, 10);
  ctx.fill();
  ctx.strokeStyle = '#9EA4AE';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, lx + 166, ly + 382, lw - 332, 104, 10);
  ctx.stroke();
  ctx.restore();

  // 2. DESIGN TABLET + STYLUS (xmin 590, xmax 870, ymin 115, ymax 470) -> x:944..1392, y:123..501
  ctx.save();
  ctx.translate(1156, 308);
  ctx.rotate(0.06);

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.2)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#202226';
  drawRoundedRect(ctx, -172, -148, 344, 260, 22);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#0F1013';
  drawRoundedRect(ctx, -162, -138, 324, 240, 16);
  ctx.fill();

  const screenGrad = ctx.createLinearGradient(-148, -124, 148, 88);
  screenGrad.addColorStop(0, '#FBF9F5');
  screenGrad.addColorStop(1, '#EFEAE0');
  ctx.fillStyle = screenGrad;
  drawRoundedRect(ctx, -148, -124, 296, 212, 10);
  ctx.fill();

  ctx.strokeStyle = '#0066FF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-110, 30);
  ctx.bezierCurveTo(-50, -75, 45, 55, 110, -55);
  ctx.stroke();

  ctx.fillStyle = '#0B0B0C';
  ctx.fillRect(-118, -98, 120, 12);
  ctx.fillStyle = '#D5CFC3';
  ctx.fillRect(-118, -76, 175, 8);

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.25)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = '#F7F5F0';
  drawRoundedRect(ctx, -138, 134, 276, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#A1A6AE';
  ctx.fillRect(114, 134, 12, 18);
  ctx.restore();

  ctx.restore();

  // 3. OVER-EAR HEADPHONES (xmin 90, xmax 310, ymin 695, ymax 940) -> x:144..496, y:741..1002
  ctx.save();
  ctx.translate(320, 868);
  ctx.rotate(-0.18);

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.24)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 14;

  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 14, 108, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  ctx.strokeStyle = '#3F3F46';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 14, 108, Math.PI * 1.22, Math.PI * 1.78);
  ctx.stroke();

  ctx.fillStyle = '#111113';
  drawRoundedRect(ctx, -138, 6, 62, 102, 28);
  ctx.fill();
  drawRoundedRect(ctx, 76, 6, 62, 102, 28);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#27272A';
  drawRoundedRect(ctx, -128, 16, 42, 82, 20);
  ctx.fill();
  drawRoundedRect(ctx, 86, 16, 42, 82, 20);
  ctx.fill();

  ctx.fillStyle = '#52525B';
  ctx.beginPath();
  ctx.arc(-114, 57, 6, 0, Math.PI * 2);
  ctx.arc(114, 57, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. CERAMIC COFFEE MUG (xmin 415, xmax 565, ymin 715, ymax 935) -> x:664..904, y:762..997
  ctx.save();
  const mx = 772;
  const my = 878;

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.22)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;
  ctx.strokeStyle = '#E5DFD3';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(mx + 86, my + 4, 34, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.stroke();

  ctx.fillStyle = '#FBF9F4';
  ctx.beginPath();
  ctx.arc(mx, my, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#DED8CA';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(mx, my, 90, 0, Math.PI * 2);
  ctx.stroke();

  const coffeeGrad = ctx.createRadialGradient(mx - 12, my - 12, 10, mx, my, 74);
  coffeeGrad.addColorStop(0, '#5A341C');
  coffeeGrad.addColorStop(0.75, '#341B0D');
  coffeeGrad.addColorStop(1, '#1E0E06');
  ctx.fillStyle = coffeeGrad;
  ctx.beginPath();
  ctx.arc(mx, my, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(218, 178, 134, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(mx - 10, my - 8, 42, 0.3, 2.2);
  ctx.stroke();
  ctx.restore();

  // 5. SLACK-FLOODED PHONE (xmin 610, xmax 735, ymin 540, ymax 825) -> x:976..1176, y:576..880
  ctx.save();
  ctx.translate(1076, 728);
  ctx.rotate(-0.07);

  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.24)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#0F1012';
  drawRoundedRect(ctx, -68, -132, 136, 264, 24);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#18181B';
  drawRoundedRect(ctx, -60, -124, 120, 248, 18);
  ctx.fill();

  ctx.fillStyle = '#0066FF';
  drawRoundedRect(ctx, -50, -96, 100, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#FF4500';
  drawRoundedRect(ctx, -50, -48, 100, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#27272A';
  drawRoundedRect(ctx, -50, 0, 100, 38, 8);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-38, -84, 58, 6);
  ctx.fillRect(-38, -72, 74, 5);
  ctx.fillRect(-38, -36, 66, 6);
  ctx.fillRect(-38, -24, 48, 5);

  ctx.fillStyle = '#09090B';
  drawRoundedRect(ctx, -20, -116, 40, 10, 5);
  ctx.fill();
  ctx.restore();

  // 6. TANGLED CHARGER CABLE (xmin 775, xmax 945, ymin 585, ymax 890) -> x:1240..1512, y:624..949
  ctx.save();
  ctx.shadowColor = 'rgba(11, 11, 12, 0.16)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;

  ctx.strokeStyle = '#3F3F46';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(1288, 668);
  ctx.bezierCurveTo(1480, 620, 1460, 790, 1310, 748);
  ctx.bezierCurveTo(1235, 725, 1265, 860, 1425, 845);
  ctx.bezierCurveTo(1505, 835, 1445, 928, 1335, 902);
  ctx.stroke();

  ctx.strokeStyle = '#71717A';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 1266, 650, 52, 52, 12);
  ctx.fill();
  ctx.strokeStyle = '#D4D4D8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#D4D4D8';
  drawRoundedRect(ctx, 1308, 892, 34, 18, 5);
  ctx.fill();
  ctx.restore();

  const objects: DetectedObject[] = [
    {
      id: 'demo_laptop',
      label: 'WORK LAPTOP',
      box_2d: [160, 150, 665, 525],
      estimated_value_usd: 2199,
      roast: 'Fourteen Slack tabs and a passive-aggressive Q4 deck have left the chat.',
      destroyed: false,
    },
    {
      id: 'demo_tablet',
      label: 'DESIGN TABLET',
      box_2d: [115, 590, 470, 870],
      estimated_value_usd: 1099,
      roast: 'No more unsolicited feedback on kerning adjustments at 11 PM.',
      destroyed: false,
    },
    {
      id: 'demo_headphones',
      label: 'NOISE-CANCELLING HEADPHONES',
      box_2d: [695, 90, 940, 310],
      estimated_value_usd: 399,
      roast: 'Finally silencing that mandatory all-hands sync permanently.',
      destroyed: false,
    },
    {
      id: 'demo_mug',
      label: 'LUKEWARM COFFEE MUG',
      box_2d: [715, 415, 935, 565],
      estimated_value_usd: 32,
      roast: 'Third reheated cup of the morning, neutralized with extreme prejudice.',
      destroyed: false,
    },
    {
      id: 'demo_phone',
      label: 'PINGING SMARTPHONE',
      box_2d: [540, 610, 825, 735],
      estimated_value_usd: 1199,
      roast: 'Zero unread badges remaining when the screen is literal vapor.',
      destroyed: false,
    },
    {
      id: 'demo_cable',
      label: 'TANGLED CHARGER CABLE',
      box_2d: [585, 775, 890, 945],
      estimated_value_usd: 49,
      roast: 'Solved the USB-C knot problem with a definitive thermal solution.',
      destroyed: false,
    },
  ];

  return {
    dataUrl: canvas.toDataURL('image/png'),
    objects,
  };
}
