function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let cachedLogoPromise = null;

export async function captureShowroomSnapshot({
  renderer,
  scene,
  camera,
  carName = 'Porsche Panamera',
  carSlug = 'panamera',
  paintName = 'Matte Black',
  plateState = 'LAGOS',
  plateText = 'MAHD-01'
}) {
  if (!cachedLogoPromise) {
    cachedLogoPromise = loadImage('/mahd-logo.jpg');
  }
  const logoImg = await cachedLogoPromise;

  // Render synchronously right before copying so WebGL buffer is guaranteed fresh
  renderer.render(scene, camera);

  const srcCanvas = renderer.domElement;
  const maxW = 1920;
  const scale = srcCanvas.width > maxW ? maxW / srcCanvas.width : 1;
  const w = Math.max(640, Math.round(srcCanvas.width * scale));
  const h = Math.max(360, Math.round(srcCanvas.height * scale));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');

  // 1. Clean 3D Showroom Frame (zero browser UI/buttons)
  ctx.drawImage(srcCanvas, 0, 0, w, h);

  // 2. Subtle top & bottom editorial studio vignettes
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.14);
  topGrad.addColorStop(0, 'rgba(6, 7, 10, 0.58)');
  topGrad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.14);

  const botGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  botGrad.addColorStop(0, 'rgba(6, 7, 10, 0)');
  botGrad.addColorStop(1, 'rgba(6, 7, 10, 0.88)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  const padX = Math.round(w * 0.036);
  const padY = Math.round(h * 0.042);

  // 3. Top-left minimal stamp
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `700 ${Math.max(11, Math.round(w * 0.011))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText('GARAGE 3D BY MAHD', padX, padY);

  // 4. Bottom-left build spec card (Car + Paint + Nigerian Plate)
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.max(22, Math.round(w * 0.028))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(carName.toUpperCase(), padX, h - padY - Math.round(w * 0.023));

  // Tiny Nigerian flag bars next to spec line
  const flagH = Math.max(10, Math.round(w * 0.011));
  const flagW = Math.round(flagH * 1.65);
  const specY = h - padY;
  const flagTop = specY - flagH - 2;
  ctx.fillStyle = '#008751';
  ctx.fillRect(padX, flagTop, flagW / 3, flagH);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(padX + flagW / 3, flagTop, flagW / 3, flagH);
  ctx.fillStyle = '#008751';
  ctx.fillRect(padX + (2 * flagW) / 3, flagTop, flagW / 3, flagH);

  ctx.fillStyle = 'rgba(244, 244, 245, 0.8)';
  ctx.font = `500 ${Math.max(12, Math.round(w * 0.0125))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  const cleanPlate = (plateText || 'MAHD-01').trim();
  ctx.fillText(
    `${plateState} • ${cleanPlate}   |   ${paintName}`,
    padX + flagW + 10,
    specY
  );

  // 5. Bottom-right cropped maHd logo + developer credit
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.font = `600 ${Math.max(9, Math.round(w * 0.0085))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText('DEVELOPED BY OSHUN OLUWAROTIMI CHINEDU', w - padX, h - padY);

  if (logoImg && logoImg.naturalWidth > 0) {
    const srcW = logoImg.naturalWidth;
    const srcH = Math.min(logoImg.naturalHeight, Math.round(srcW * (7.8 / 16)));
    const srcY = logoImg.naturalHeight - srcH;
    const drawW = Math.max(92, Math.round(w * 0.105));
    const drawH = Math.round(drawW * (srcH / srcW));
    const drawX = w - padX - drawW;
    const drawY = h - padY - Math.round(w * 0.015) - drawH;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(logoImg, 0, srcY, srcW, srcH, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  // 6. Trigger clean PNG download
  const slug = cleanPlate.replace(/[^A-Z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'CUSTOM';
  const filename = `garage3d-${carSlug}-${slug}.png`;

  const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Snapshot export failed');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { filename };
}
